const express = require('express');
const router = express.Router();
const productController = require('../controllers/product');
const reviewController = require('../controllers/review');


const { authenticate } = require('../middleware/auth');

// Public routes (rotas estáticas antes de "/:id")
router.get('/', productController.getAllProducts);
router.get('/categories', productController.getCategories);
router.get('/my-products', authenticate, productController.getStoreProducts);
router.get('/:productId/reviews', reviewController.getProductReviews);
router.get('/:id', productController.getProductById);

// Protected routes
router.post('/', authenticate, productController.createProduct);
router.post('/:id/duplicate', authenticate, productController.duplicateProduct);
router.put('/:id', authenticate, productController.updateProduct);
router.delete('/:id', authenticate, productController.deleteProduct);
router.post('/:productId/reviews', authenticate, reviewController.createReview);

module.exports = router;
