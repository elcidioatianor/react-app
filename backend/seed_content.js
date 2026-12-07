/**
 * Seed idempotente de conteúdos geridos pela administração: banners da página inicial e campanhas.
 *   node seed_content.js
 */
require('dotenv').config({ quiet: true });
const { Banner, Campaign, Carrier, sequelize } = require('./database/models');

const BANNERS = [
    { position: 1, kicker: 'Natal DUBANING', title: 'Presentes até 40% mais baratos', text: 'Eletrónica, moda e casa de lojas verificadas em todo o país.', ctaLabel: 'Ver campanha', link: '/campaign/natal-dubaning-2026', imageUrl: 'https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=1600&q=80' },
    { position: 2, kicker: 'Do campo para a sua mesa', title: 'Arroz de Chókwè, legumes e fruta fresca', text: 'Direto dos produtores de Gaza e Maputo.', ctaLabel: 'Comprar agro', link: '/search?category=agro-alimentos', imageUrl: 'https://images.unsplash.com/photo-1542838132-92c53300491e?w=1600&q=80' },
    { position: 3, kicker: 'Feito em Moçambique', title: 'Capulanas e artesanato com história', text: 'Apoie criadores locais em todo o país.', ctaLabel: 'Explorar', link: '/search?category=capulanas-artesanato', imageUrl: 'https://images.unsplash.com/photo-1601924994987-69e26d50dc26?w=1600&q=80' },
];

const CAMPAIGNS = [
    {
        name: 'Natal DUBANING', slug: 'natal-dubaning-2026', tagline: 'Presentes para toda a família, entregues em todo o Moçambique',
        description: 'Descontos de lojas verificadas em eletrónica, moda, casa e muito mais. Entrega por motoboy no mesmo dia em Maputo, Matola, Beira e Nampula.',
        color: '#7F1D1D', accent: '#F59E0B', startsAt: '2026-12-01T00:00:00Z', endsAt: '2026-12-31T21:59:59Z', minDiscountPct: 8, featured: true,
    },
    {
        name: 'Black November DUBANING', slug: 'black-november-2027', tagline: 'O maior evento de descontos de Moçambique',
        description: 'Um mês inteiro de ofertas com descontos mínimos de 15% em todas as categorias.',
        color: '#0F172A', accent: '#EA580C', startsAt: '2027-11-01T00:00:00Z', endsAt: '2027-11-30T21:59:59Z', minDiscountPct: 15, featured: true,
    },
];

(async () => {
    await sequelize.authenticate();
    for (const b of BANNERS) {
        const [row, created] = await Banner.findOrCreate({ where: { title: b.title }, defaults: b });
        if (!created) await row.update(b);
        console.log(`${created ? '+' : '='} banner: ${b.title}`);
    }
    for (const c of CAMPAIGNS) {
        const [row, created] = await Campaign.findOrCreate({ where: { slug: c.slug }, defaults: c });
        if (!created) await row.update(c);
        console.log(`${created ? '+' : '='} campanha: ${c.name}`);
    }
    // Dados empresariais de demonstração para as transportadoras existentes
    await Carrier.update({ status: 'active' }, { where: { status: null } });
    await Carrier.update({ legalName: 'DUBANING Logística, Lda', contactName: 'Equipa de Operações', contactEmail: 'logistica@dubaning.co.mz', contractStart: '2026-01-01' }, { where: { name: ['DUBANING Flash', 'DUBANING Nacional'] } });
    console.log('Concluído.');
    await sequelize.close();
})().catch((e) => { console.error(e); process.exit(1); });
