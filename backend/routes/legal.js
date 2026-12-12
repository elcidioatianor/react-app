const router = require('express').Router();
const c = require('../controllers/legal');
const { authenticate, rateLimit } = require('../middleware/auth');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

router.get('/me/pending', authenticate, wrap(c.pending));
router.get('/me/acceptances', authenticate, wrap(c.mine));
router.post('/accept', authenticate, rateLimit({ windowMs: 15 * 60 * 1000, max: 30 }), wrap(c.accept));
router.get('/acceptances/:id/pdf', authenticate, wrap(c.pdf));
router.get('/', wrap(c.list));
router.get('/:slug', wrap(c.get));

module.exports = router;
