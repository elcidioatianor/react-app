const { sequelize, User, Store, Product } = require('./database/models');
const bcrypt = require('bcryptjs');

async function seed() {
    try {
        await sequelize.authenticate();
        console.log('Conectado à base de dados para semear dados.');

        // 1. Criar utilizador de teste (vendedor/cliente)
        const hashedPassword = await bcrypt.hash('Dubaning@2025', 10);
        const [user] = await User.findOrCreate({
            where: { phone: '841122334' },
            defaults: {
                name: 'Otávio Teste',
                email: 'otavio@example.com',
                password: hashedPassword,
                role: 'seller' // tornar vendedor para gerir a loja
            }
        });

        // Garantir que a role é seller
        await user.update({ role: 'seller' });
        console.log('Utilizador de teste verificado/atualizado para seller.');

        // 2. Criar loja de teste
        const [store] = await Store.findOrCreate({
            where: { ownerId: user.id },
            defaults: {
                name: 'TechMoz',
                category: 'Eletrónica',
                type: 'pme',
                description: 'A melhor loja de eletrónicos e gadgets de Maputo.',
                logoUrl: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?w=100',
                city: 'Maputo',
                province: 'Maputo Cidade',
                verified: true
            }
        });
        console.log('Loja de teste verificada/criada:', store.name);

        // 3. Criar produtos de teste
        const productsData = [
            {
                name: 'iPhone 13 Pro 128GB',
                description: 'iPhone 13 Pro seminovo, saúde da bateria 88%, acompanha carregador rápido e capa de proteção.',
                price: 45000,
                discount: 5000,
                stock: 12,
                category: 'Eletrónica',
                images: ['https://images.unsplash.com/photo-1632661674596-df8be070a5c5?w=500'],
                variations: ['Grafite', 'Azul Sierra'],
                isActive: true,
                storeId: store.id
            },
            {
                name: 'Smart TV LG 55" 4K',
                description: 'Smart TV LG 55 polegadas Ultra HD 4K, ThinQ AI, HDR, 3x HDMI, 2x USB, Wi-Fi integrado.',
                price: 38000,
                discount: 3000,
                stock: 5,
                category: 'Eletrónica',
                images: ['https://images.unsplash.com/photo-1593305841991-05c297ba4575?w=500'],
                variations: ['Padrão'],
                isActive: true,
                storeId: store.id
            },
            {
                name: 'Auscultadores JBL Tune 510BT',
                description: 'Auscultadores sem fios JBL com som Pure Bass, até 40 horas de bateria, ligação multiponto e carregador USB-C.',
                price: 4500,
                discount: 500,
                stock: 30,
                category: 'Eletrónica',
                images: ['https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=500'],
                variations: ['Preto', 'Branco', 'Azul'],
                isActive: true,
                storeId: store.id
            },
            {
                name: 'Laptop HP 15-dw Intel Core i5',
                description: 'Laptop HP com processador Core i5 de 11ª Geração, 8GB de RAM, 256GB SSD, ecrã de 15.6 polegadas com Windows 11.',
                price: 29000,
                discount: 2000,
                stock: 8,
                category: 'Eletrónica',
                images: ['https://images.unsplash.com/photo-1517694712202-14dd9538aa97?w=500'],
                variations: ['Prateado'],
                isActive: true,
                storeId: store.id
            },
            {
                name: 'Xiaomi Redmi Note 12 128GB',
                description: 'Smartphone Xiaomi Redmi Note 12 com ecrã AMOLED de 120Hz, tripla câmara de 50MP e bateria de 5000mAh.',
                price: 12000,
                discount: 1000,
                stock: 20,
                category: 'Eletrónica',
                images: ['https://images.unsplash.com/photo-1598327105666-5b89351aff97?w=500'],
                variations: ['Azul', 'Cinza'],
                isActive: true,
                storeId: store.id
            }
        ];

        for (const prod of productsData) {
            const [product, created] = await Product.findOrCreate({
                where: { name: prod.name, storeId: prod.storeId },
                defaults: prod
            });

            if (created) {
                console.log(`Produto criado: ${product.name}`);
            } else {
                // Atualizar dados do produto existente
                await product.update(prod);
                console.log(`Produto atualizado: ${product.name}`);
            }
        }

        console.log('Semeadura de dados concluída com sucesso!');
    } catch (error) {
        console.error('Erro ao semear dados na base de dados:', error);
    } finally {
        await sequelize.close();
    }
}

seed();
