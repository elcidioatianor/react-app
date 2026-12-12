const router = require('express').Router();
const c = require('../controllers/payments');
const { authenticate } = require('../middleware/auth');

router.get('/methods', c.methods);
// Notificações das operadoras/agregadores: sem sessão, validadas por assinatura HMAC
router.post('/webhook/:method', c.webhook);
router.get('/:id', authenticate, c.get);
router.post('/:id/retry', authenticate, c.retry);

module.exports = router;
