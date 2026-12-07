/**
 * Seed de catálogo de demonstração da DUBANING.
 * Cria lojas em várias províncias, produtos em todas as categorias canónicas,
 * avaliações e algumas vendas para alimentar "mais vendidos" e reputação.
 *
 * Idempotente: pode correr várias vezes (usa findOrCreate).
 * Uso: node seed_catalog.js   (depois de o servidor ter sincronizado as tabelas)
 * Todos os utilizadores de demo usam a senha: Dubaning@2025
 */
require('dotenv').config();
const bcrypt = require('bcryptjs');
const { sequelize, User, Store, Product, Review, Order, OrderItem } = require('./database/models');

const img = id => `https://images.unsplash.com/photo-${id}?w=600&h=600&fit=crop&q=80`;

const STORES = [
    {
        owner: { name: 'Hélder Macuácua', phone: '841000001' },
        store: { name: 'Digital Maputo', category: 'Eletrónica', type: 'pme', city: 'Maputo', province: 'Maputo Cidade', verified: true,
            description: 'Eletrónica e gadgets com garantia. Loja física na Av. 24 de Julho, Maputo.', logoUrl: img('1496181133206-80ce9b88a853') },
        products: [
            ['Smart TV 55" 4K UHD com Wi-Fi', 'Eletrónica', 38000, 4500, 7, ['1593359677879-a4bb92f829d1'], ['55"', '65"'], 'Smart TV Ultra HD 4K, HDR, 3x HDMI, 2x USB, Wi-Fi e Bluetooth. Garantia de 12 meses na loja.'],
            ['Portátil 15.6" Core i5 8GB/512GB SSD', 'Eletrónica', 52000, 6000, 5, ['1496181133206-80ce9b88a853'], ['8GB/512GB', '16GB/512GB'], 'Ideal para trabalho e estudo. Teclado em português, Windows 11 instalado.'],
            ['Auscultadores Bluetooth com Cancelamento de Ruído', 'Eletrónica', 4800, 900, 25, ['1505740420928-5e560c06d30e', '1583394838336-acd977736f90'], ['Preto', 'Branco'], 'Até 30h de bateria, microfone para chamadas e estojo de transporte.'],
            ['Coluna Bluetooth à Prova de Água', 'Eletrónica', 3500, 500, 30, ['1608043152269-423dbba4e7e1'], [], 'Som potente para a praia ou o quintal. Resistente à água IPX7, 12h de bateria.'],
            ['Auriculares Sem Fios com Estojo de Carga', 'Eletrónica', 2900, 600, 40, ['1585565804112-f201f68c48b4'], [], 'Ligação rápida, estojo com carga extra de 20h.'],
        ],
    },
    {
        owner: { name: 'Albertina Nhantumbo', phone: '851000002' },
        store: { name: 'Mundo Celular MZ', category: 'Telemóveis & Acessórios', type: 'pme', city: 'Matola', province: 'Maputo Província', verified: true,
            description: 'Telemóveis novos e seminovos, acessórios e reparações na Matola.', logoUrl: img('1511707171634-5f897ff02aa9') },
        products: [
            ['Smartphone 6.5" 128GB Dual SIM', 'Telemóveis & Acessórios', 12500, 1500, 20, ['1511707171634-5f897ff02aa9'], ['Preto', 'Azul'], 'Dual SIM para Vodacom, Movitel e Tmcel. Bateria de 5000mAh.'],
            ['Smartphone 5G 256GB Câmara Tripla', 'Telemóveis & Acessórios', 42000, 5000, 6, ['1610945415295-d9bbf067e59c'], ['256GB', '512GB'], 'Ecrã AMOLED 120Hz, câmara de 108MP, carregamento rápido.'],
            ['Telemóvel Seminovo 128GB (Bateria 88%)', 'Telemóveis & Acessórios', 32000, 3000, 4, ['1592899677977-9c10ca588bbd'], [], 'Seminovo em excelente estado, testado, com 3 meses de garantia.'],
            ['Relógio Inteligente com Monitor Cardíaco', 'Telemóveis & Acessórios', 3200, 700, 35, ['1546868871-7041f2a55e12', '1523275335684-37898b6baf30'], ['Preto', 'Prateado'], 'Notificações de WhatsApp, passos, sono e ritmo cardíaco.'],
        ],
    },
    {
        owner: { name: 'Neusa Cossa', phone: '861000003' },
        store: { name: 'Capulana Chic', category: 'Moda Feminina', type: 'individual', city: 'Maputo', province: 'Maputo Cidade', verified: true,
            description: 'Moda feminina moçambicana: capulanas, vestidos e acessórios feitos à mão.', logoUrl: img('1515886657613-9f3515b0c78f') },
        products: [
            ['Vestido em Capulana Feito à Mão', 'Capulanas & Artesanato', 2800, 300, 15, ['1515886657613-9f3515b0c78f'], ['S', 'M', 'L', 'XL'], 'Vestido costurado em Maputo com capulana 100% algodão. Peça única.'],
            ['Capulanas Sortidas (Pacote de 2)', 'Capulanas & Artesanato', 1200, 0, 50, ['1601924994987-69e26d50dc26'], ['Padrão A', 'Padrão B', 'Padrão C'], 'Duas capulanas de 2 metros cada, cores vivas, tecido de qualidade.'],
            ['Mala de Mão em Pele Castanha', 'Moda Feminina', 3500, 500, 10, ['1600857062241-98e5dba7f214'], [], 'Mala elegante para o dia a dia, alça ajustável.'],
            ['Mala Vermelha Clássica', 'Moda Feminina', 4200, 800, 8, ['1584917865442-de89df76afd3'], [], 'Acabamento premium com fecho metálico.'],
            ['Kit de Maquilhagem Completo', 'Beleza & Saúde', 2500, 400, 25, ['1596462502278-27bfdc403348'], [], 'Pincéis, base, batom e pó compacto. Ideal para todos os tons de pele.'],
            ['Óculos de Sol Unissexo UV400', 'Moda Feminina', 950, 150, 60, ['1572635196237-14b3f281503f'], ['Preto'], 'Proteção UV400 para o sol de Moçambique.'],
        ],
    },
    {
        owner: { name: 'Edson Mabunda', phone: '871000004' },
        store: { name: 'Estilo Beira', category: 'Moda Masculina', type: 'individual', city: 'Beira', province: 'Sofala', verified: false,
            description: 'Roupa e calçado masculino na Beira, com envio para todo o país.', logoUrl: img('1617137968427-85924c800a22') },
        products: [
            ['Fato Clássico Azul Marinho', 'Moda Masculina', 8500, 1000, 6, ['1617137968427-85924c800a22'], ['48', '50', '52', '54'], 'Fato de duas peças, corte slim. Ideal para casamentos e cerimónias.'],
            ['T-shirt Algodão Premium', 'Moda Masculina', 650, 100, 100, ['1618354691373-d851c5c3a990', '1521572163474-6864f9cf17ab'], ['S', 'M', 'L', 'XL'], '100% algodão, fresca para o calor.'],
            ['Camisa Social Azul Claro', 'Moda Masculina', 1400, 0, 30, ['1558171813-4c088753af8f'], ['M', 'L', 'XL'], 'Camisa de manga comprida, fácil de passar.'],
            ['Ténis Desportivos Vermelhos', 'Moda Masculina', 3200, 500, 18, ['1542291026-7eec264c27ff'], ['40', '41', '42', '43', '44'], 'Leves e confortáveis para o dia a dia.'],
            ['Sapatos de Pele Verde-Garrafa', 'Moda Masculina', 4500, 0, 5, ['1560343090-f0409e92791a'], ['41', '42', '43'], 'Sapato artesanal de pele genuína.'],
            ['Mochila Urbana em Pele', 'Moda Masculina', 2700, 400, 12, ['1622560480605-d83c853bc5c3'], [], 'Compartimento para portátil até 15".'],
        ],
    },
    {
        owner: { name: 'Celestino Muianga', phone: '821000005' },
        store: { name: 'AgroMoz Chókwè', category: 'Agricultura & Alimentos', type: 'pme', city: 'Chókwè', province: 'Gaza', verified: true,
            description: 'Produtos frescos direto do produtor no vale do Limpopo. Entregas em Maputo e Gaza.', logoUrl: img('1542838132-92c53300491e') },
        products: [
            ['Cabaz de Legumes Frescos (5kg)', 'Agricultura & Alimentos', 850, 100, 40, ['1542838132-92c53300491e'], [], 'Tomate, cebola, couve, pimento e cenoura colhidos no próprio dia.'],
            ['Arroz de Chókwè (25kg)', 'Agricultura & Alimentos', 1650, 150, 80, ['1586201375761-83865001e31c'], ['10kg', '25kg'], 'Arroz nacional de grão longo, produzido no regadio de Chókwè.'],
            ['Cesto de Fruta Tropical', 'Agricultura & Alimentos', 700, 0, 30, ['1610832958506-aa56368176cf'], [], 'Papaia, manga, laranja, abacate e banana da época.'],
            ['Banana de Boane (Cacho)', 'Agricultura & Alimentos', 250, 0, 60, ['1574226516831-e1dff420e562'], [], 'Cacho de banana madura, cerca de 3kg.'],
            ['Leite Fresco (Garrafão 5L)', 'Agricultura & Alimentos', 450, 50, 25, ['1550583724-b2692b85b150'], [], 'Leite de produção local, pasteurizado.'],
        ],
    },
    {
        owner: { name: 'Fátima Abdul', phone: '841000006' },
        store: { name: 'Casa Bela Nampula', category: 'Casa & Cozinha', type: 'pme', city: 'Nampula', province: 'Nampula', verified: true,
            description: 'Mobília, decoração e artigos de cozinha no norte de Moçambique.', logoUrl: img('1555041469-a586c61ea9bc') },
        products: [
            ['Sofá de 3 Lugares Cinzento', 'Casa & Cozinha', 28000, 3000, 3, ['1555041469-a586c61ea9bc', '1513694203232-719a280e022f'], ['Cinzento', 'Bege'], 'Sofá confortável com tecido resistente. Entrega e montagem em Nampula.'],
            ['Cadeira Estofada com Pés em Madeira', 'Casa & Cozinha', 4500, 500, 12, ['1598300042247-d088f8ab3a91'], [], 'Ideal para sala de jantar ou escritório.'],
            ['Conjunto de Vasos Decorativos', 'Casa & Cozinha', 1800, 300, 20, ['1565193566173-7a0ee3dbe261'], [], 'Três vasos em cerâmica, tons neutros.'],
            ['Utensílios de Cozinha Completo', 'Casa & Cozinha', 3800, 600, 15, ['1556909114-f6e7ad7d3136'], [], 'Panelas, frigideira e utensílios para a cozinha moçambicana.'],
            ['Saco Ecológico Reutilizável', 'Capulanas & Artesanato', 250, 0, 200, ['1544816155-12df9643f363'], [], 'Saco de compras resistente, alternativa ao plástico.'],
        ],
    },
    {
        owner: { name: 'Rui Chissano', phone: '851000007' },
        store: { name: 'Ferragens Tete', category: 'Ferramentas & Construção', type: 'pme', city: 'Tete', province: 'Tete', verified: false,
            description: 'Ferramentas e material de construção em Tete. Preços para revenda.', logoUrl: img('1504148455328-c376907d081c') },
        products: [
            ['Berbequim Sem Fios 18V com 2 Baterias', 'Ferramentas & Construção', 6500, 800, 10, ['1572981779307-38b8cabb2407'], [], 'Berbequim/aparafusadora com mala, carregador e 2 baterias.'],
            ['Berbequim Profissional de Percussão', 'Ferramentas & Construção', 8900, 0, 6, ['1504148455328-c376907d081c'], [], 'Para betão, madeira e metal.'],
            ['Conjunto de Ferramentas Manuais (40 peças)', 'Ferramentas & Construção', 2400, 400, 20, ['1530124566582-a618bc2615dc', '1581092160562-40aa08e78837'], [], 'Alicates, chaves de fendas e chaves inglesas numa caixa resistente.'],
            ['Acessórios Auto — Kit de Emergência', 'Automóveis & Peças', 1900, 200, 15, ['1486262715619-67b85e0b08d3'], [], 'Triângulo, colete refletor, cabos de bateria e extintor. Obrigatório em Moçambique.'],
        ],
    },
    {
        owner: { name: 'Joana Sitoe', phone: '861000008' },
        store: { name: 'Bebé Feliz Xai-Xai', category: 'Bebés & Crianças', type: 'individual', city: 'Xai-Xai', province: 'Gaza', verified: false,
            description: 'Brinquedos, roupa e artigos para bebé.', logoUrl: img('1515488042361-ee00e0ddd4e4') },
        products: [
            ['Kit de Brinquedos Educativos', 'Bebés & Crianças', 1500, 250, 20, ['1515488042361-ee00e0ddd4e4'], [], 'Brinquedos seguros para crianças dos 1 aos 4 anos.'],
            ['Brinquedos Sortidos (Caixa Surpresa)', 'Bebés & Crianças', 900, 0, 30, ['1558060370-d644479cb6f7'], [], 'Caixa com 10 brinquedos variados.'],
            ['Tapete de Yoga Antiderrapante', 'Desporto & Lazer', 1200, 200, 25, ['1544367567-0f2fcb009e0b'], ['Roxo', 'Preto'], 'Para yoga, pilates e treino em casa.'],
            ['Bola de Futebol Oficial Tamanho 5', 'Desporto & Lazer', 1100, 0, 40, ['1579952363873-27f3bade9f55'], [], 'Bola costurada, ideal para relvado e terra batida.'],
            ['Kit de Treino em Casa', 'Desporto & Lazer', 3500, 500, 10, ['1517836357463-d25dfeac3438'], [], 'Halteres ajustáveis, corda e elásticos.'],
            ['Creme Hidratante Natural com Óleo de Coco', 'Beleza & Saúde', 450, 50, 60, ['1571781926291-c477ebfd024b', '1556228453-efd6c1ff04f6'], [], 'Óleo de coco de Inhambane, para pele e cabelo.'],
        ],
    },
];

const BUYERS = [
    { name: 'Carlos Tembe', phone: '841000101' },
    { name: 'Marta Machava', phone: '851000102' },
    { name: 'Ivo Langa', phone: '871000103' },
    { name: 'Sónia Mondlane', phone: '821000104' },
];

const COMMENTS = [
    'Produto exatamente como na foto. Entrega rápida em Maputo!',
    'Bom preço e o vendedor respondeu logo no chat.',
    'Qualidade razoável pelo preço. Recomendo.',
    'Chegou em 24h pelo motoboy, muito satisfeito.',
    'Paguei por M-Pesa sem problemas. Voltarei a comprar.',
    'Embalagem cuidada, vendedor de confiança.',
    'Demorou um pouco mais do que esperava, mas o produto é bom.',
];

// Gerador determinístico para que o seed dê sempre o mesmo resultado
let seedState = 42;
const rand = () => ((seedState = (seedState * 1103515245 + 12345) % 2147483648) / 2147483648);

async function main() {
    await sequelize.authenticate();
    await sequelize.sync({ alter: true });
    const password = await bcrypt.hash('Dubaning@2025', 10);

    const buyers = [];
    for (const b of BUYERS) {
        const [u] = await User.findOrCreate({ where: { phone: b.phone }, defaults: { ...b, password, role: 'client' } });
        buyers.push(u);
    }

    let productCount = 0;
    for (const s of STORES) {
        const [owner] = await User.findOrCreate({ where: { phone: s.owner.phone }, defaults: { ...s.owner, password, role: 'seller' } });
        const [store] = await Store.findOrCreate({ where: { ownerId: owner.id }, defaults: { ...s.store, ownerId: owner.id } });

        for (const [name, category, price, discount, stock, images, variations, description] of s.products) {
            const [product, created] = await Product.findOrCreate({
                where: { name, storeId: store.id },
                defaults: { name, category, price, discount, stock, images: images.map(img), variations, description, isActive: true, storeId: store.id },
            });
            productCount++;
            if (!created) {
                // Manter as imagens do seed atualizadas em produtos já existentes
                await product.update({ images: images.map(img) });
                continue;
            }

            // Avaliações (0–4) e vendas entregues
            const nReviews = Math.floor(rand() * 5);
            for (let i = 0; i < nReviews; i++) {
                const buyer = buyers[i % buyers.length];
                const rating = rand() < 0.75 ? 5 - Math.floor(rand() * 2) : 3;
                await Review.findOrCreate({
                    where: { userId: buyer.id, productId: product.id },
                    defaults: { rating, comment: COMMENTS[Math.floor(rand() * COMMENTS.length)], storeId: store.id },
                });
            }
            const nSales = Math.floor(rand() * 4);
            for (let i = 0; i < nSales; i++) {
                const buyer = buyers[Math.floor(rand() * buyers.length)];
                const qty = 1 + Math.floor(rand() * 3);
                const unit = price - discount;
                const order = await Order.create({
                    total: unit * qty + 150, paymentMethod: ['mpesa', 'emola', 'mkesh', 'cash'][i % 4], paymentStatus: 'pago',
                    deliveryMethod: 'motoboy', customerName: buyer.name, customerPhone: buyer.phone,
                    customerAddress: 'Bairro Central, Maputo', buyerId: buyer.id, storeId: store.id, status: 'entregue',
                });
                await OrderItem.create({ orderId: order.id, productId: product.id, productName: name, quantity: qty, price: unit });
            }
        }
    }

    console.log(`Seed concluído: ${STORES.length} lojas, ${productCount} produtos, ${buyers.length} compradores.`);
    await sequelize.close();
}

main().catch(err => {
    console.error('Erro no seed:', err);
    process.exit(1);
});
