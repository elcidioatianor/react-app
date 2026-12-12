const router = require('express').Router();
const c = require('../controllers/quotes');
const { authenticate, rateLimit } = require('../middleware/auth');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.use(authenticate);
router.post('/', rateLimit({ windowMs: 60 * 60 * 1000, max: 20, message: 'Demasiados pedidos de cotação. Tente mais tarde.' }), wrap(c.create));
router.get('/', wrap(c.list));
router.get('/quotation/:quotationId/checkout', wrap(c.checkout));
router.get('/:id', wrap(c.get));
router.post('/:id/cancel', wrap(c.cancel));
router.post('/:id/revision', wrap(c.revision));
router.post('/:id/quotation', wrap(c.respond));
router.post('/:id/decline', wrap(c.decline));

module.exports = router;
