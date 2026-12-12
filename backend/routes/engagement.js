// Cupões (comprador e vendedor) e denúncias
const router = require('express').Router();
const coupons = require('../controllers/coupons');
const reports = require('../controllers/reports');
const { authenticate, rateLimit } = require('../middleware/auth');

router.post('/coupons/validate', authenticate, rateLimit({ windowMs: 10 * 60 * 1000, max: 30 }), coupons.validate);
router.get('/coupons/store', authenticate, coupons.storeList);
router.post('/coupons/store', authenticate, coupons.storeSave);
router.put('/coupons/store/:id', authenticate, coupons.storeSave);
router.get('/reports/reasons', reports.reasons);
router.post('/reports', authenticate, rateLimit({ windowMs: 60 * 60 * 1000, max: 10 }), reports.create);

module.exports = router;
