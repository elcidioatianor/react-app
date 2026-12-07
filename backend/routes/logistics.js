const router = require('express').Router();
const c = require('../controllers/logistics');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate, requireRole('carrier'));
router.get('/summary', c.summary);
router.get('/shipments', c.shipments);
router.patch('/shipments/:id/courier', c.assignCourier);
router.get('/couriers', c.couriers);
router.post('/couriers', c.createCourier);
router.patch('/couriers/:id', c.updateCourier);
router.put('/profile', c.updateProfile);

module.exports = router;
