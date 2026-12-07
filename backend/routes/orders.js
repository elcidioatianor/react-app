const express = require('express');
const router = express.Router();
const orderController = require('../controllers/order');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.post('/', orderController.createOrder);
router.get('/my', orderController.getMyOrders);
router.get('/store', orderController.getStoreOrders);
router.get('/:id', orderController.getOrder);
router.patch('/:id/status', orderController.updateOrderStatus);
router.post('/:id/events', orderController.addEvent);
router.get('/:id/couriers', orderController.getCouriers);
router.patch('/:id/courier', orderController.assignCourier);
router.post('/:id/cancel', orderController.cancelByBuyer);
router.post('/:id/confirm-receipt', orderController.confirmReceipt);

module.exports = router;
