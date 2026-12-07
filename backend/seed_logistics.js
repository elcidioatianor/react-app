/**
 * Seed idempotente de logística e contas de operação.
 *   node seed_logistics.js
 * Cria transportadoras/pontos de recolha, estafetas, um administrador, coordenadas das lojas
 * e preenche o tracking dos pedidos antigos.
 * Senha de todas as contas de demonstração: Dubaning@2025
 */
require('dotenv').config({ quiet: true });
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const db = require('./database/models');
const { Carrier, User, Store, Order, OrderEvent, sequelize } = db;
const { cityCoords } = require('./config/catalog');
const { generateTrackingCode, generateDeliveryCode, addBusinessDays } = require('./services/shipping');
const { STATUS_LABELS } = require('./services/orderEvents');

const PASSWORD = 'Dubaning@2025';

const CARRIERS = [
    {
        name: 'DUBANING Flash', type: 'motoboy',
        description: 'Entrega de motorizada no mesmo dia ou no dia seguinte',
        phone: '840000300',
        provinces: ['Maputo Cidade', 'Maputo Província', 'Sofala', 'Nampula'],
        rates: { city: { fee: 150, minDays: 0, maxDays: 1 }, province: { fee: 250, minDays: 1, maxDays: 2 } },
        cashOnDelivery: true,
    },
    {
        name: 'DUBANING Nacional', type: 'transportadora',
        description: 'Transportadora parceira para todas as províncias',
        phone: '840000301',
        provinces: null,
        rates: { city: { fee: 200, minDays: 1, maxDays: 2 }, province: { fee: 300, minDays: 1, maxDays: 3 }, national: { fee: 550, minDays: 3, maxDays: 6 } },
        cashOnDelivery: false,
    },
    {
        name: 'Ponto DUBANING — Baixa de Maputo', type: 'pickup',
        description: 'Levante no ponto de recolha, sem custos de motoboy',
        address: 'Av. 25 de Setembro, Baixa', city: 'Maputo', province: 'Maputo Cidade', lat: -25.9705, lng: 32.5716,
        openingHours: 'Seg–Sáb, 08:00–18:00',
        rates: { city: { fee: 50, minDays: 1, maxDays: 2 }, province: { fee: 80, minDays: 1, maxDays: 2 }, national: { fee: 400, minDays: 3, maxDays: 6 } },
    },
    {
        name: 'Ponto DUBANING — Matola', type: 'pickup',
        description: 'Levante no ponto de recolha da Matola',
        address: 'Av. União Africana, Matola', city: 'Matola', province: 'Maputo Província', lat: -25.9655, lng: 32.4630,
        openingHours: 'Seg–Sáb, 08:00–17:30',
        rates: { city: { fee: 50, minDays: 1, maxDays: 2 }, province: { fee: 80, minDays: 1, maxDays: 2 }, national: { fee: 400, minDays: 3, maxDays: 6 } },
    },
    {
        name: 'Ponto DUBANING — Beira Centro', type: 'pickup',
        description: 'Levante no ponto de recolha da Beira',
        address: 'Baixa da Beira', city: 'Beira', province: 'Sofala', lat: -19.8370, lng: 34.8420,
        openingHours: 'Seg–Sáb, 08:00–17:30',
        rates: { city: { fee: 50, minDays: 1, maxDays: 2 }, province: { fee: 100, minDays: 1, maxDays: 3 }, national: { fee: 400, minDays: 3, maxDays: 6 } },
    },
    {
        name: 'Ponto DUBANING — Nampula', type: 'pickup',
        description: 'Levante no ponto de recolha de Nampula',
        address: 'Av. Eduardo Mondlane, Nampula', city: 'Nampula', province: 'Nampula', lat: -15.1180, lng: 39.2650,
        openingHours: 'Seg–Sáb, 08:00–17:30',
        rates: { city: { fee: 50, minDays: 1, maxDays: 2 }, province: { fee: 100, minDays: 1, maxDays: 3 }, national: { fee: 400, minDays: 4, maxDays: 7 } },
    },
];

async function upsertUser({ name, phone, role, carrierId }) {
    let user = await User.findOne({ where: { phone } });
    if (!user) {
        user = await User.create({ name, phone, role, carrierId, password: await bcrypt.hash(PASSWORD, 10) });
        console.log(`  + ${role}: ${name} (${phone})`);
    } else {
        await user.update({ role, carrierId: carrierId ?? user.carrierId });
    }
    return user;
}

(async () => {
    await sequelize.authenticate();

    console.log('Transportadoras e pontos de recolha');
    const carriers = {};
    for (const c of CARRIERS) {
        const [carrier, created] = await Carrier.findOrCreate({ where: { name: c.name }, defaults: c });
        if (!created) await carrier.update(c);
        carriers[c.name] = carrier;
        console.log(`  ${created ? '+' : '='} ${c.name}`);
    }

    console.log('Contas de operação');
    await upsertUser({ name: 'Administrador DUBANING', phone: '840000099', role: 'admin' });
    const flash = carriers['DUBANING Flash'];
    const nacional = carriers['DUBANING Nacional'];
    const couriers = [
        await upsertUser({ name: 'Carlos Mabunda', phone: '840000201', role: 'courier', carrierId: flash.id }),
        await upsertUser({ name: 'Amélia Nhantumbo', phone: '850000202', role: 'courier', carrierId: flash.id }),
        await upsertUser({ name: 'João Sitoe', phone: '860000203', role: 'courier', carrierId: nacional.id }),
    ];

    await upsertUser({ name: 'Gestor DUBANING Flash', phone: '840000301', role: 'carrier', carrierId: flash.id });

    console.log('Coordenadas das lojas');
    const stores = await Store.findAll();
    for (const s of stores) {
        if (s.lat && s.lng) continue;
        const base = cityCoords(s.city, s.province);
        if (!base) continue;
        // pequeno desvio para as lojas da mesma cidade não ficarem sobrepostas no mapa
        const jitter = () => (Math.random() - 0.5) * 0.02;
        await s.update({ lat: base[0] + jitter(), lng: base[1] + jitter() });
        console.log(`  ${s.name}: ${s.city}`);
    }

    console.log('Tracking dos pedidos existentes');
    const orders = await Order.findAll({ where: { trackingCode: null }, include: [{ model: Store, as: 'store' }] });
    const flow = ['novo', 'confirmado', 'preparacao', 'enviado', 'em_rota', 'entregue'];
    for (const o of orders) {
        const carrier = o.deliveryMethod === 'pickup' ? carriers['Ponto DUBANING — Baixa de Maputo'] : flash;
        const dest = cityCoords(o.store?.city, o.store?.province);
        await o.update({
            trackingCode: generateTrackingCode(),
            deliveryCode: generateDeliveryCode(),
            carrierId: carrier.id,
            deliveryMethod: carrier.type,
            subtotal: o.subtotal ?? o.total - (o.deliveryMethod === 'motoboy' ? 150 : 0),
            shippingFee: o.deliveryMethod === 'motoboy' ? 150 : 0,
            deliveryCity: o.deliveryCity || o.store?.city,
            deliveryProvince: o.deliveryProvince || o.store?.province,
            deliveryLat: dest?.[0], deliveryLng: dest?.[1],
            estimatedDelivery: addBusinessDays(o.createdAt, 3),
            deliveredAt: o.status === 'entregue' ? new Date(Math.min(Date.now(), new Date(o.createdAt).getTime() + 36 * 3600 * 1000)) : null,
            courierId: carrier.type === 'motoboy' && o.status !== 'novo' ? couriers[o.id % 2].id : null,
        });
        const hasEvents = await OrderEvent.count({ where: { orderId: o.id } });
        if (!hasEvents) {
            const steps = o.status === 'cancelado' ? ['novo', 'cancelado'] : flow.slice(0, flow.indexOf(o.status) + 1);
            let t = new Date(o.createdAt);
            for (const status of steps) {
                await OrderEvent.create({ orderId: o.id, status, title: STATUS_LABELS[status], location: o.store?.city, actorRole: 'system', createdAt: t, updatedAt: t });
                t = new Date(t.getTime() + 6 * 3600 * 1000);
            }
        }
    }
    console.log(`  ${orders.length} pedido(s) actualizados`);

    console.log(`\nConcluído. Senha das contas: ${PASSWORD}`);
    console.log('  Admin:    840000099');
    console.log('  Estafeta: 840000201 (DUBANING Flash)');
    console.log('  Gestor da transportadora: 840000301 (DUBANING Flash)');
    await sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });
