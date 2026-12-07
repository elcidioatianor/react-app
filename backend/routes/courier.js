const router = require('express').Router();
const c = require('../controllers/courier');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate, requireRole('courier', 'admin'));
router.get('/summary', c.summary);
router.get('/orders', c.myDeliveries);
router.post('/orders/:id/pickup', c.pickup);
router.post('/orders/:id/location', c.updateLocation);
router.post('/orders/:id/fail', c.failAttempt);
router.post('/orders/:id/deliver', c.deliver);

module.exports = router;
