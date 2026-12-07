const { Review, User, Product, Store, Order, OrderItem } = require('../database/models');

exports.createReview = async (req, res) => {
    try {
        const { productId } = req.params;
        const { rating, comment } = req.body;
        const userId = req.user.id;

        if (!rating || rating < 1 || rating > 5) {
            return res.status(400).json({ message: 'A classificação deve ser entre 1 e 5 estrelas.' });
        }

        const product = await Product.findByPk(productId);
        if (!product) {
            return res.status(404).json({ message: 'Produto não encontrado.' });
        }

        // Check if review already exists from this user for this product
        const existingReview = await Review.findOne({
            where: { userId, productId }
        });

        if (existingReview) {
            return res.status(400).json({ message: 'Você já avaliou este produto.' });
        }

        // Só compradores com o pedido entregue podem avaliar (compra verificada)
        const purchased = await OrderItem.findOne({
            where: { productId },
            include: [{ model: Order, as: 'order', where: { buyerId: userId, status: 'entregue' }, attributes: [] }],
        });
        if (!purchased) {
            return res.status(403).json({ message: 'Só pode avaliar produtos que comprou e recebeu.' });
        }

        const review = await Review.create({
            rating,
            comment,
            userId,
            productId,
            storeId: product.storeId
        });

        const fullReview = await Review.findByPk(review.id, {
            include: [{ model: User, as: 'user', attributes: ['id', 'name'] }]
        });

        res.status(201).json(fullReview);
    } catch (error) {
        console.error('Erro ao criar avaliação:', error);
        res.status(500).json({ message: 'Erro ao registar avaliação.' });
    }
};

exports.getProductReviews = async (req, res) => {
    try {
        const { productId } = req.params;
        const reviews = await Review.findAll({
            where: { productId },
            include: [{ model: User, as: 'user', attributes: ['id', 'name'] }],
            order: [['createdAt', 'DESC']]
        });
        res.json(reviews);
    } catch (error) {
        console.error('Erro ao buscar avaliações do produto:', error);
        res.status(500).json({ message: 'Erro ao buscar avaliações.' });
    }
};

exports.getStoreReviews = async (req, res) => {
    try {
        const { storeId } = req.params;
        const reviews = await Review.findAll({
            where: { storeId },
            include: [
                { model: User, as: 'user', attributes: ['id', 'name'] },
                { model: Product, as: 'product', attributes: ['id', 'name'] }
            ],
            order: [['createdAt', 'DESC']]
        });
        res.json(reviews);
    } catch (error) {
        console.error('Erro ao buscar avaliações da loja:', error);
        res.status(500).json({ message: 'Erro ao buscar avaliações.' });
    }
};
