const router = require('express').Router();
const order = require('../controllers/order');
const admin = require('../controllers/admin');

router.get('/carriers', admin.publicCarriers);
router.get('/partners', admin.publicPartners);
router.post('/partners/apply', require('../controllers/csrf'), require('../middleware/auth').rateLimit({ windowMs: 60 * 60 * 1000, max: 5 }), admin.applyPartner);
router.post('/quote', order.quote);
router.get('/track/:code', order.track);

module.exports = router;
