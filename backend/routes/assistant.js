const router = require('express').Router();
const c = require('../controllers/assistant');
const { authenticate, optionalAuth, requireRole, rateLimit } = require('../middleware/auth');

const wrap = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

// Cliente (visitante ou com sessão)
router.get('/status', wrap(c.status));
router.get('/store/:id/info', wrap(c.storeInfo));
router.get('/latest', optionalAuth, wrap(c.latest));
router.post('/messages', optionalAuth, rateLimit({ windowMs: 60 * 1000, max: 12, message: 'Está a escrever muito depressa. Aguarde um momento.' }), wrap(c.send));
router.get('/conversations/:id', optionalAuth, wrap(c.get));
router.post('/conversations/:id/handoff', optionalAuth, rateLimit({ windowMs: 60 * 60 * 1000, max: 10 }), wrap(c.handoff));

// Atendentes
router.get('/inbox', authenticate, wrap(c.inbox));
router.get('/inbox/:id', authenticate, wrap(c.agentGet));
router.post('/inbox/:id/reply', authenticate, wrap(c.agentReply));
router.post('/inbox/:id/close', authenticate, wrap(c.agentClose));
router.post('/inbox/:id/bot', authenticate, wrap(c.agentToBot));

// Pacote IA da loja
router.get('/plan', authenticate, wrap(c.plan));
router.put('/plan', authenticate, wrap(c.updatePlan));
router.post('/plan/subscribe', authenticate, wrap(c.subscribe));

// Admin
router.get('/admin/usage', authenticate, requireRole('admin'), wrap(c.adminUsage));
router.post('/admin/stores/:id/plan', authenticate, requireRole('admin'), wrap(c.adminSetPlan));

module.exports = router;
