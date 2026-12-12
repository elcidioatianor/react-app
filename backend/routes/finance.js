const router = require('express').Router();
const c = require('../controllers/finance');
const { authenticate, requireRole, rateLimit } = require('../middleware/auth');

router.use(authenticate, requireRole('seller', 'carrier', 'admin', 'client'));
router.get('/wallet', c.wallet);
router.post('/accounts/code', rateLimit({ windowMs: 15 * 60 * 1000, max: 5 }), c.sendAccountCode);
router.post('/accounts', rateLimit({ windowMs: 15 * 60 * 1000, max: 10 }), c.addAccount);
router.delete('/accounts/:id', c.removeAccount);
router.post('/payouts', rateLimit({ windowMs: 60 * 60 * 1000, max: 10 }), c.requestPayout);
router.post('/early-release', rateLimit({ windowMs: 60 * 60 * 1000, max: 10 }), c.requestEarlyRelease);
router.post('/early-release/:id/cancel', c.cancelEarlyRelease);
router.get('/documents', c.documents);
router.get('/statement', c.statement);
router.get('/payouts/:id/receipt', c.payoutReceipt);
router.get('/cod', c.codSummary);
router.post('/cod/remittances', c.submitRemittance);

module.exports = router;
