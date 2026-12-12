const { Op } = require('sequelize');
const { Order, OrderItem, OrderEvent, Product, Store, Carrier, User, Address, Payment, Quotation, QuoteRequest, sequelize } = require('../database/models');
const { sanitizeBilling } = require('../services/invoicing');
const { quoteForStore, generateTrackingCode, generateDeliveryCode, addBusinessDays } = require('../services/shipping');
const { recordEvent, notify, STATUS_LABELS } = require('../services/orderEvents');
const { cityCoords } = require('../config/catalog');
const { isValidMzPhone, normalizePhone } = require('../lib/phone');
const { getSettings, commissionFor } = require('../services/settings');
const payments = require('../services/payments');
const coupons = require('../services/coupons');
const ledger = require('../services/ledger');
const { onDelivered, afterCancelled } = require('../services/orderLifecycle');
const { round2 } = require('../services/earnings');
const { audit } = require('../services/audit');

const PAYMENT_METHODS = ['mpesa', 'emola', 'mkesh', 'bank', 'cash'];
// Prefixos de cada carteira móvel
const OPERATOR_PREFIXES = { mpesa: ['84', '85'], emola: ['86', '87'], mkesh: ['82', '83'] };
const ORDER_STATUSES = ['novo', 'confirmado', 'preparacao', 'enviado', 'em_rota', 'entregue', 'cancelado'];

// Transições permitidas ao vendedor
const SELLER_FLOW = {
    novo: ['confirmado', 'cancelado'],
    confirmado: ['preparacao', 'cancelado'],
    preparacao: ['enviado', 'cancelado'],
    enviado: ['em_rota', 'entregue'],
    em_rota: ['entregue'],
};
const BUYER_CANCELLABLE = ['novo', 'confirmado'];

const ITEM_INCLUDE = {
    model: OrderItem, as: 'items',
    include: [{ model: Product, as: 'product', attributes: ['id', 'name', 'images'] }],
};
const STORE_ATTRS = ['id', 'name', 'logoUrl', 'city', 'province', 'address', 'phone', 'lat', 'lng', 'ownerId', 'verified'];
const CARRIER_ATTRS = ['id', 'name', 'type', 'phone', 'address', 'city', 'province', 'lat', 'lng', 'openingHours'];

/** Lê o endereço de entrega do corpo (endereço guardado ou novo). */
async function resolveAddress(body, userId) {
    if (body.addressId) {
        const a = await Address.findOne({ where: { id: body.addressId, userId } });
        if (a) return a.toJSON();
    }
    const a = body.address || {};
    return {
        recipientName: a.recipientName || body.customerName,
        phone: a.phone || body.customerPhone,
        province: a.province,
        city: a.city,
        neighborhood: a.neighborhood,
        street: a.street || body.customerAddress,
        reference: a.reference,
        lat: a.lat, lng: a.lng,
    };
}

function formatAddress(a) {
    return [a.street, a.neighborhood, a.city, a.province].filter(Boolean).join(', ');
}

/**
 * POST /shipping/quote  { items: [{id}], province, city }
 * Devolve as opções de entrega agrupadas por loja.
 */
exports.quote = async (req, res) => {
    try {
        const { items, province, city } = req.body;
        if (!Array.isArray(items) || !items.length || !province) {
            return res.status(400).json({ message: 'Indique os produtos e a província de entrega.' });
        }
        const products = await Product.findAll({
            where: { id: items.map(i => Number(i.id)) },
            include: [{ model: Store, as: 'store', attributes: STORE_ATTRS }],
        });
        const carriers = await Carrier.findAll({ where: { isActive: true, status: 'active' } });
        const byStore = {};
        for (const p of products) {
            if (!p.store || byStore[p.storeId]) continue;
            byStore[p.storeId] = {
                storeId: p.storeId,
                storeName: p.store.name,
                origin: { city: p.store.city, province: p.store.province },
                options: await quoteForStore(p.store, { city, province }, carriers),
            };
        }
        res.json(Object.values(byStore));
    } catch (error) {
        console.error('Erro ao calcular portes:', error);
        res.status(500).json({ message: 'Erro ao calcular portes de envio.' });
    }
};

/**
 * POST /orders
 * Body: { items: [{ id, quantity, variation? }], paymentMethod, addressId? | address{...},
 *         shipping: { [storeId]: carrierId }, notes? }
 * Preços, portes e totais são SEMPRE calculados no servidor. Um carrinho com produtos de várias
 * lojas gera um pedido por loja (marketplace multi-vendedor).
 */
exports.createOrder = async (req, res) => {
    const { paymentMethod, shipping = {} } = req.body;
    let { items } = req.body;
    const quotationId = Number(req.body.quotationId) || null;
    if (quotationId) items = [{ id: 0 }]; // substituídos pelas linhas da cotação, dentro da transacção
    if (quotationId && req.body.couponCode) return res.status(400).json({ message: 'Os cupões não se aplicam a cotações (o preço já foi negociado).' });

    if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ message: 'O pedido deve conter pelo menos um item.' });
    }
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
        return res.status(400).json({ message: 'Método de pagamento inválido.' });
    }
    const settings = await getSettings();
    if (settings.requirePhoneVerification && !req.user.phoneVerifiedAt) {
        return res.status(403).json({ code: 'PHONE_UNVERIFIED', message: 'Confirme o seu número de telemóvel antes de comprar.' });
    }
    // Carteira móvel: número que vai aprovar o pagamento
    let paymentPhone = null;
    if (OPERATOR_PREFIXES[paymentMethod]) {
        paymentPhone = normalizePhone(req.body.paymentPhone || req.user.phone);
        if (!isValidMzPhone(paymentPhone) || !OPERATOR_PREFIXES[paymentMethod].includes(paymentPhone.slice(0, 2))) {
            return res.status(400).json({ message: `Indique um número ${payments.LABELS[paymentMethod]} válido (${OPERATOR_PREFIXES[paymentMethod].join(' ou ')}).` });
        }
    }
    if (paymentMethod !== 'cash') {
        const available = (await payments.availableMethods()).find((m) => m.method === paymentMethod)?.available;
        if (!available) return res.status(400).json({ message: `${payments.LABELS[paymentMethod]} ainda não está disponível. Escolha outro método.` });
    }
    const address = await resolveAddress(req.body, req.user.id);
    if (!address.recipientName || !isValidMzPhone(address.phone)) {
        return res.status(400).json({ message: 'Indique o nome e um telemóvel válido para a entrega.' });
    }

    const billing = sanitizeBilling(req.body.billing) || sanitizeBilling(req.user.billing);

    const t = await sequelize.transaction();
    try {
        // Cotação aceite: itens, preços e portes acordados com a loja
        let quote = null;
        const quotedPrice = {};
        if (quotationId) {
            quote = await Quotation.findByPk(quotationId, { include: [{ model: QuoteRequest, as: 'request' }], transaction: t, lock: t.LOCK.UPDATE });
            const today = new Date().toISOString().slice(0, 10);
            if (!quote || quote.request.buyerId !== req.user.id) { await t.rollback(); return res.status(404).json({ message: 'Cotação não encontrada.' }); }
            if (quote.status !== 'sent' || !['quoted'].includes(quote.request.status)) { await t.rollback(); return res.status(409).json({ message: 'Esta cotação já não está disponível.' }); }
            if (quote.validUntil < today) { await t.rollback(); return res.status(409).json({ message: 'A cotação expirou. Peça uma revisão à loja.' }); }
            items = quote.lines.map((l) => ({ id: l.productId, quantity: l.quantity, name: l.name }));
            for (const l of quote.lines) quotedPrice[l.productId] = round2(Number(l.unitPrice) * (1 - (Number(l.discountPct) || 0) / 100));
        }
        const ids = [...new Set(items.map(i => Number(i.id)))];
        const products = await Product.findAll({ where: { id: ids, isActive: true }, transaction: t, lock: t.LOCK.UPDATE });
        const byId = Object.fromEntries(products.map(p => [p.id, p]));

        // Validar itens e agrupar por loja
        const groups = {};
        for (const item of items) {
            const product = byId[Number(item.id)];
            const quantity = Math.max(1, parseInt(item.quantity, 10) || 1);
            if (!product) {
                await t.rollback();
                return res.status(400).json({ message: `Produto indisponível: ${item.name || item.id}` });
            }
            if (product.stock < quantity) {
                await t.rollback();
                return res.status(409).json({ message: `Stock insuficiente para "${product.name}" (disponível: ${product.stock}).` });
            }
            if (quote && product.storeId !== quote.storeId) {
                await t.rollback();
                return res.status(400).json({ message: 'Produto da cotação não pertence à loja.' });
            }
            product.stock -= quantity;
            const unitPrice = quote ? quotedPrice[product.id] : Math.max(0, product.price - (product.discount || 0));
            (groups[product.storeId] ||= []).push({
                productId: product.id,
                productName: product.name + (item.variation ? ` - ${item.variation}` : ''),
                quantity,
                price: unitPrice,
                category: product.category,
            });
        }

        // Cupão (opcional): desconto repartido pelas lojas
        let couponResult = null;
        if (req.body.couponCode) {
            try {
                const lines = Object.entries(groups).flatMap(([storeId, list]) => list.map((i) => ({ storeId, category: i.category, amount: i.price * i.quantity })));
                couponResult = await coupons.evaluate(req.body.couponCode, { userId: req.user.id, lines, transaction: t });
            } catch (e) {
                await t.rollback();
                return res.status(e.status || 400).json({ message: e.message });
            }
        }

        const stores = await Store.findAll({ where: { id: Object.keys(groups) }, transaction: t });
        const carriers = await Carrier.findAll({ where: { isActive: true, status: 'active' }, transaction: t });
        const orders = [];

        for (const store of stores) {
            const groupItems = groups[store.id];
            const carrierId = Number(shipping[store.id] ?? shipping[String(store.id)]);
            const carrier = carriers.find(c => c.id === carrierId);
            if (!carrier) {
                await t.rollback();
                return res.status(400).json({ message: `Escolha o método de entrega para a loja "${store.name}".` });
            }

            const isPickup = carrier.type === 'pickup';
            const dest = isPickup ? { city: carrier.city, province: carrier.province } : { city: address.city, province: address.province };
            if (!isPickup && (!address.province || !address.city || !address.street)) {
                await t.rollback();
                return res.status(400).json({ message: 'Indique a província, cidade e endereço de entrega.' });
            }
            const option = (await quoteForStore(store, isPickup ? { province: address.province || carrier.province, city: address.city } : dest, [carrier]))[0];
            if (!option) {
                await t.rollback();
                return res.status(400).json({ message: `"${carrier.name}" não entrega neste destino para a loja "${store.name}".` });
            }
            if (paymentMethod === 'cash' && !carrier.cashOnDelivery) {
                await t.rollback();
                return res.status(400).json({ message: `"${carrier.name}" não aceita pagamento na entrega.` });
            }
            // Transportadora com demasiado dinheiro por depositar deixa de aceitar pagamento na entrega
            if (paymentMethod === 'cash' && Number(settings.codLimit) > 0 && await ledger.codOutstanding(carrier.id, { transaction: t }) >= Number(settings.codLimit)) {
                await t.rollback();
                return res.status(400).json({ message: `"${carrier.name}" não aceita pagamento na entrega de momento. Escolha uma carteira móvel.` });
            }

            const shippingFee = quote && quote.shippingFee != null ? quote.shippingFee : option.fee;
            const subtotal = round2(groupItems.reduce((acc, i) => acc + i.price * i.quantity, 0));
            const discount = round2(couponResult?.byStore[store.id] || 0);
            const platformDiscount = couponResult?.platformFunded ? discount : 0;
            const storeDiscount = discount - platformDiscount;
            // Comissão fixada no momento da compra (por categoria), sobre o valor que o vendedor realmente vende
            const factor = subtotal > 0 ? (subtotal - storeDiscount) / subtotal : 0;
            const commissionAmount = round2(groupItems.reduce((a, i) => a + i.price * i.quantity * commissionFor(settings, i.category) / 100, 0) * factor);
            const coords = (address.lat && address.lng && !isPickup) ? [address.lat, address.lng] : (isPickup ? [carrier.lat, carrier.lng] : cityCoords(dest.city, dest.province));
            const order = await Order.create({
                subtotal,
                shippingFee,
                discount,
                platformDiscount,
                couponCode: discount > 0 ? couponResult.coupon.code : null,
                commissionAmount,
                commissionPct: subtotal - storeDiscount > 0 ? round2(commissionAmount / (subtotal - storeDiscount) * 100) : 0,
                total: round2(subtotal - discount + shippingFee),
                paymentMethod,
                deliveryMethod: carrier.type,
                carrierId: carrier.id,
                customerName: address.recipientName,
                customerPhone: normalizePhone(address.phone),
                customerAddress: isPickup ? `Levantamento: ${carrier.name} — ${carrier.address}` : formatAddress(address),
                deliveryProvince: dest.province,
                deliveryCity: dest.city,
                deliveryReference: isPickup ? null : address.reference,
                deliveryLat: coords?.[0] ?? null,
                deliveryLng: coords?.[1] ?? null,
                deliveryCode: generateDeliveryCode(),
                trackingCode: generateTrackingCode(),
                estimatedDelivery: addBusinessDays(new Date(), option.maxDays + 1), // +1 dia para preparação
                buyerId: req.user.id,
                storeId: store.id,
                status: 'novo',
                billing,
                quotationId: quote?.id || null,
            }, { transaction: t });
            await OrderItem.bulkCreate(groupItems.map(({ category, ...i }) => ({ ...i, orderId: order.id })), { transaction: t });
            await recordEvent(order, { status: 'novo', title: 'Pedido recebido', note: `Envio: ${carrier.name}`, location: `${store.city}`, actorRole: 'buyer' }, { transaction: t });
            await notify(store.ownerId, {
                type: 'order',
                title: `Novo pedido #${order.id}`,
                body: `${groupItems.length} produto(s) · ${order.total.toLocaleString('pt-PT')} MT · ${carrier.name}`,
                link: '/seller/orders',
            }, { transaction: t });
            orders.push(order);
        }

        await Promise.all(products.map(p => p.save({ transaction: t })));
        if (quote) {
            await quote.update({ status: 'accepted' }, { transaction: t });
            const events = [...(quote.request.events || []), { type: 'accepted', at: new Date(), by: req.user.id, note: `Pedido #${orders[0].id}` }];
            await quote.request.update({ status: 'accepted', orderId: orders[0].id, events }, { transaction: t });
        }
        if (couponResult) await couponResult.coupon.increment('usedCount', { by: 1, transaction: t });
        // Pagamento: o dinheiro fica retido na DUBANING até à entrega
        let payment = null;
        if (paymentMethod !== 'cash') {
            payment = await payments.createForOrders(orders, { buyerId: req.user.id, method: paymentMethod, msisdn: paymentPhone, transaction: t });
        }
        await t.commit();
        if (payment) payment = await payments.startCharge(payment);

        res.status(201).json({
            orders: orders.map(o => ({ id: o.id, total: o.total, trackingCode: o.trackingCode, storeId: o.storeId })),
            count: orders.length,
            grandTotal: round2(orders.reduce((acc, o) => acc + o.total, 0)),
            discount: couponResult?.total || 0,
            payment: payment && publicPayment(payment),
        });
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error('Erro ao criar pedido:', error);
        res.status(500).json({ message: 'Erro ao processar pedido.' });
    }
};

/** Dados de um pagamento que o comprador pode ver. */
function publicPayment(p) {
    return {
        id: p.id, reference: p.reference, amount: Number(p.amount), method: p.method, status: p.status,
        msisdn: p.msisdn, failureReason: p.failureReason, paidAt: p.paidAt, expiresAt: p.expiresAt,
        instructions: p.status === 'awaiting_transfer' ? p.raw : undefined,
        simulated: p.provider === 'simulated',
    };
}
exports.publicPayment = publicPayment;

// GET /orders/my?status=
exports.getMyOrders = async (req, res) => {
    try {
        const where = { buyerId: req.user.id };
        if (req.query.status === 'activos') where.status = { [Op.notIn]: ['entregue', 'cancelado'] };
        else if (ORDER_STATUSES.includes(req.query.status)) where.status = req.query.status;
        const orders = await Order.findAll({
            where,
            attributes: { exclude: ['deliveryCode'] },
            include: [ITEM_INCLUDE, { model: Store, as: 'store', attributes: ['id', 'name', 'logoUrl'] }, { model: Carrier, as: 'carrier', attributes: ['id', 'name', 'type'] }],
            order: [['created_at', 'DESC']],
        });
        res.json(orders);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erro ao buscar pedidos.' });
    }
};

/** Carrega um pedido e verifica se o utilizador tem acesso (comprador, vendedor, estafeta ou admin). */
async function loadOrderFor(req, id) {
    const order = await Order.findByPk(id, {
        include: [
            ITEM_INCLUDE,
            { model: Store, as: 'store', attributes: STORE_ATTRS },
            { model: Carrier, as: 'carrier', attributes: CARRIER_ATTRS },
            { model: User, as: 'courier', attributes: ['id', 'name', 'phone'] },
            { model: User, as: 'buyer', attributes: ['id', 'name'] },
            { model: OrderEvent, as: 'events' },
            { model: Payment, as: 'payment' },
        ],
        order: [[{ model: OrderEvent, as: 'events' }, 'createdAt', 'ASC'], [{ model: OrderEvent, as: 'events' }, 'id', 'ASC']],
    });
    if (!order) return { error: 404 };
    const u = req.user;
    const role =
        u.role === 'admin' ? 'admin' :
        order.buyerId === u.id ? 'buyer' :
        order.store?.ownerId === u.id ? 'seller' :
        order.courierId === u.id ? 'courier' :
        u.role === 'carrier' && u.carrierId && order.carrierId === u.carrierId ? 'carrier' : null;
    if (!role) return { error: 404 };
    return { order, role };
}

// GET /orders/:id
exports.getOrder = async (req, res) => {
    try {
        const { order, role, error } = await loadOrderFor(req, req.params.id);
        if (error) return res.status(404).json({ message: 'Pedido não encontrado.' });
        const json = order.toJSON();
        // O código de entrega só é visível para o comprador (é ele que o entrega ao estafeta)
        if (role !== 'buyer' && role !== 'admin') delete json.deliveryCode;
        // Pagamento: o comprador vê os detalhes (para pagar/tentar de novo); os outros só o estado do pedido
        json.payment = order.payment && (role === 'buyer' || role === 'admin') ? publicPayment(order.payment) : undefined;
        delete json.commissionAmount; delete json.commissionPct;
        if (role === 'seller' || role === 'admin') Object.assign(json, { commissionAmount: order.commissionAmount, commissionPct: order.commissionPct });
        res.json({ ...json, viewerRole: role, allowedTransitions: role === 'seller' ? (SELLER_FLOW[order.status] || []) : [] });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erro ao carregar o pedido.' });
    }
};

exports.getStoreOrders = async (req, res) => {
    try {
        const store = await Store.findOne({ where: { ownerId: req.user.id } });
        if (!store) return res.status(404).json({ message: 'Loja não encontrada' });

        const orders = await Order.findAll({
            where: { storeId: store.id },
            attributes: { exclude: ['deliveryCode'] },
            include: [ITEM_INCLUDE, { model: Carrier, as: 'carrier', attributes: ['id', 'name', 'type'] }, { model: User, as: 'courier', attributes: ['id', 'name', 'phone'] }],
            order: [['created_at', 'DESC']],
        });
        res.json(orders);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erro ao buscar pedidos da loja.' });
    }
};

async function restoreStock(order, transaction) {
    await Promise.all(order.items.map(i => Product.increment('stock', { by: i.quantity, where: { id: i.productId }, transaction })));
}

// PATCH /orders/:id/status { status, note?, location? } — vendedor (ou admin)
exports.updateOrderStatus = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const { status, note, location } = req.body;
        if (!ORDER_STATUSES.includes(status)) {
            await t.rollback();
            return res.status(400).json({ message: 'Estado inválido.' });
        }

        const order = await Order.findByPk(req.params.id, { include: [{ model: OrderItem, as: 'items' }, { model: Store, as: 'store' }], transaction: t, lock: t.LOCK.UPDATE });
        const isAdmin = req.user.role === 'admin';
        if (!order || (!isAdmin && order.store?.ownerId !== req.user.id)) {
            await t.rollback();
            return res.status(404).json({ message: 'Pedido não encontrado' });
        }
        if (!isAdmin && !(SELLER_FLOW[order.status] || []).includes(status)) {
            await t.rollback();
            return res.status(409).json({ message: `Não é possível passar de "${STATUS_LABELS[order.status]}" para "${STATUS_LABELS[status]}".` });
        }

        // Garantia: não se prepara um pedido pago por carteira/banco antes de o dinheiro entrar
        if (!isAdmin && status !== 'cancelado' && order.paymentMethod !== 'cash' && order.paymentStatus !== 'pago') {
            await t.rollback();
            return res.status(409).json({ message: 'Aguarde a confirmação do pagamento antes de avançar com o pedido.' });
        }

        const wasDelivered = order.status === 'entregue';
        const cancelling = status === 'cancelado' && order.status !== 'cancelado';
        if (cancelling) {
            if (!wasDelivered) await restoreStock(order, t);
            order.cancelReason = note || (isAdmin ? 'Cancelado pela DUBANING' : 'Cancelado pelo vendedor');
        }
        if (status === 'entregue' && !wasDelivered) {
            order.deliveredAt = new Date();
            order.status = status;
            await onDelivered(order, { transaction: t });
        }
        order.status = status;
        await order.save({ transaction: t });
        await recordEvent(order, { status, note, location: location || (status === 'enviado' ? order.store.city : undefined), actorRole: isAdmin ? 'admin' : 'seller' }, { transaction: t });
        await t.commit();
        if (cancelling) {
            if (isAdmin) await audit(req, 'order.cancel', 'order', order.id, { wasDelivered, note });
            afterCancelled(order, { wasDelivered, actorId: req.user.id, reason: order.cancelReason });
        }
        res.json(order);
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error('Erro ao atualizar estado do pedido:', error);
        res.status(500).json({ message: 'Erro ao atualizar status.' });
    }
};

// POST /orders/:id/events { title, note, location } — actualização manual de tracking pelo vendedor
exports.addEvent = async (req, res) => {
    try {
        const { order, role, error } = await loadOrderFor(req, req.params.id);
        if (error || !['seller', 'admin', 'courier'].includes(role)) return res.status(404).json({ message: 'Pedido não encontrado.' });
        const { title, note, location, lat, lng } = req.body;
        if (!title || String(title).trim().length < 3) return res.status(400).json({ message: 'Indique a actualização.' });
        const event = await recordEvent(order, { title: String(title).trim(), note, location, lat, lng, actorRole: role });
        await notify(order.buyerId, { type: 'shipping', title: `Pedido #${order.id}: ${event.title}`, body: note, link: `/account/orders/${order.id}` });
        res.status(201).json(event);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erro ao registar actualização.' });
    }
};

// GET /orders/:id/couriers — estafetas da transportadora escolhida
exports.getCouriers = async (req, res) => {
    try {
        const { order, role, error } = await loadOrderFor(req, req.params.id);
        if (error || !['seller', 'admin'].includes(role)) return res.status(404).json({ message: 'Pedido não encontrado.' });
        const couriers = await User.findAll({
            where: { role: 'courier', isSuspended: false, ...(order.carrierId ? { carrierId: order.carrierId } : {}) },
            attributes: ['id', 'name', 'phone'],
        });
        res.json(couriers);
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erro ao listar estafetas.' });
    }
};

// PATCH /orders/:id/courier { courierId }
exports.assignCourier = async (req, res) => {
    try {
        const { order, role, error } = await loadOrderFor(req, req.params.id);
        if (error || !['seller', 'admin'].includes(role)) return res.status(404).json({ message: 'Pedido não encontrado.' });
        if (['entregue', 'cancelado'].includes(order.status)) return res.status(409).json({ message: 'Pedido já encerrado.' });
        const courier = await User.findOne({ where: { id: req.body.courierId, role: 'courier', isSuspended: false } });
        if (!courier) return res.status(400).json({ message: 'Estafeta inválido.' });

        order.courierId = courier.id;
        await order.save();
        await recordEvent(order, { title: `Estafeta atribuído: ${courier.name.split(' ')[0]}`, actorRole: role });
        await notify(courier.id, { type: 'shipping', title: `Nova entrega #${order.id}`, body: `${order.store.name} → ${order.deliveryCity}`, link: '/courier' });
        res.json({ id: order.id, courier: { id: courier.id, name: courier.name, phone: courier.phone } });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erro ao atribuir estafeta.' });
    }
};

// POST /orders/:id/cancel { reason } — comprador, antes do envio
exports.cancelByBuyer = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const order = await Order.findOne({ where: { id: req.params.id, buyerId: req.user.id }, include: [{ model: OrderItem, as: 'items' }], transaction: t, lock: t.LOCK.UPDATE });
        if (!order) {
            await t.rollback();
            return res.status(404).json({ message: 'Pedido não encontrado.' });
        }
        if (!BUYER_CANCELLABLE.includes(order.status)) {
            await t.rollback();
            return res.status(409).json({ message: 'Este pedido já está em preparação ou foi enviado. Contacte o vendedor.' });
        }
        await restoreStock(order, t);
        order.status = 'cancelado';
        order.cancelReason = req.body.reason || 'Cancelado pelo cliente';
        await order.save({ transaction: t });
        await recordEvent(order, { status: 'cancelado', note: order.cancelReason, actorRole: 'buyer' }, { transaction: t });
        await t.commit();
        afterCancelled(order, { reason: order.cancelReason });
        res.json(order);
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error(error);
        res.status(500).json({ message: 'Erro ao cancelar o pedido.' });
    }
};

// POST /orders/:id/confirm-receipt — comprador confirma que recebeu
exports.confirmReceipt = async (req, res) => {
    const t = await sequelize.transaction();
    try {
        const order = await Order.findOne({ where: { id: req.params.id, buyerId: req.user.id }, transaction: t, lock: t.LOCK.UPDATE });
        if (!order) { await t.rollback(); return res.status(404).json({ message: 'Pedido não encontrado.' }); }
        if (!['enviado', 'em_rota'].includes(order.status)) {
            await t.rollback();
            return res.status(409).json({ message: 'Só pode confirmar a recepção de pedidos enviados.' });
        }
        order.status = 'entregue';
        order.deliveredAt = new Date();
        await onDelivered(order, { transaction: t });
        await order.save({ transaction: t });
        await recordEvent(order, { status: 'entregue', title: 'Recepção confirmada pelo cliente', actorRole: 'buyer' }, { transaction: t });
        await t.commit();
        const store = await Store.findByPk(order.storeId);
        await notify(store?.ownerId, { type: 'order', title: `Pedido #${order.id} entregue`, body: 'O cliente confirmou a recepção.', link: '/seller/orders' });
        res.json(order);
    } catch (error) {
        await t.rollback().catch(() => {});
        console.error(error);
        res.status(500).json({ message: 'Erro ao confirmar recepção.' });
    }
};

/**
 * GET /tracking/:code — rastreio público (sem dados pessoais).
 */
exports.track = async (req, res) => {
    try {
        const code = String(req.params.code || '').trim().toUpperCase();
        const order = await Order.findOne({
            where: { trackingCode: code },
            include: [
                { model: Store, as: 'store', attributes: ['id', 'name', 'city', 'province', 'lat', 'lng'] },
                { model: Carrier, as: 'carrier', attributes: ['id', 'name', 'type', 'phone'] },
                { model: OrderEvent, as: 'events', attributes: ['status', 'title', 'note', 'location', 'lat', 'lng', 'createdAt'] },
                { model: OrderItem, as: 'items', attributes: ['quantity'] },
            ],
            order: [[{ model: OrderEvent, as: 'events' }, 'createdAt', 'ASC'], [{ model: OrderEvent, as: 'events' }, 'id', 'ASC']],
        });
        if (!order) return res.status(404).json({ message: 'Código de rastreio não encontrado.' });

        const origin = order.store.lat ? [order.store.lat, order.store.lng] : cityCoords(order.store.city, order.store.province);
        const dest = cityCoords(order.deliveryCity, order.deliveryProvince); // só o centro da cidade (privacidade)
        const lastPos = [...order.events].reverse().find(e => e.lat && e.lng);
        res.json({
            trackingCode: order.trackingCode,
            status: order.status,
            createdAt: order.createdAt,
            estimatedDelivery: order.estimatedDelivery,
            deliveredAt: order.deliveredAt,
            itemCount: order.items.reduce((a, i) => a + i.quantity, 0),
            carrier: order.carrier,
            store: { id: order.store.id, name: order.store.name, city: order.store.city, province: order.store.province },
            destination: { city: order.deliveryCity, province: order.deliveryProvince },
            route: {
                origin,
                destination: dest,
                current: lastPos ? [lastPos.lat, lastPos.lng] : null,
            },
            events: order.events,
        });
    } catch (error) {
        console.error(error);
        res.status(500).json({ message: 'Erro ao consultar o rastreio.' });
    }
};

exports.SELLER_FLOW = SELLER_FLOW;
