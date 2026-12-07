const express = require('express');
const router = express.Router();
const storeController = require('../controllers/store');
const reviewController = require('../controllers/review');


const { authenticate } = require('../middleware/auth');

// Vendedor autenticado
router.post('/', authenticate, storeController.createStore);
router.get('/my-store', authenticate, storeController.getMyStore);
router.put('/', authenticate, storeController.updateStore);
router.get('/dashboard-stats', authenticate, storeController.getDashboardStats);
router.get('/wallet', authenticate, storeController.getStoreWallet);

// Público
router.get('/', storeController.getPublicStores);
router.get('/:storeId/reviews', reviewController.getStoreReviews);
router.get('/:id', storeController.getPublicStore);

module.exports = router;
