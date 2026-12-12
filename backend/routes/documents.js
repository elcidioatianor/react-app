const router = require('express').Router();
const c = require('../controllers/documents');
const { authenticate, rateLimit } = require('../middleware/auth');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Público: verificação por QR
router.get('/verify/:code', rateLimit({ windowMs: 60 * 1000, max: 30 }), wrap(c.verify));

router.use(authenticate);
router.get('/', wrap(c.list));
router.get('/export.csv', wrap(c.exportCsv));
router.get('/billing', wrap(c.getBilling));
router.put('/billing', wrap(c.saveBilling));
router.get('/order/:orderId', wrap(c.forOrder));
router.post('/order/:orderId/proforma', wrap(c.proforma));
router.get('/:id/pdf', wrap(c.pdf));
router.get('/:id', wrap(c.get));

module.exports = router;
