const router = require('express').Router();
const c = require('../controllers/admin');
const { authenticate, requireRole } = require('../middleware/auth');

const { auditMutations } = require('../services/audit');
const finance = require('../controllers/finance');
const pay = require('../controllers/payments');
const coupons = require('../controllers/coupons');
const reports = require('../controllers/reports');

router.use(authenticate, requireRole('admin'));
// As acções de dinheiro e de pedidos registam a sua própria auditoria detalhada
router.use((req, res, next) => (/^\/(finance|orders)\//.test(req.path) ? next() : auditMutations('admin')(req, res, next)));
router.get('/stats', c.stats);
router.get('/users', c.listUsers);
router.patch('/users/:id', c.updateUser);
router.post('/couriers', c.createCourier);
router.get('/stores', c.listStores);
router.patch('/stores/:id', c.updateStore);
router.get('/products', c.listProducts);
router.patch('/products/:id', c.updateProduct);
router.get('/orders', c.listOrders);
router.patch('/orders/:id/status', c.forceStatus);
router.get('/carriers', c.listCarriers);
router.post('/carriers', c.saveCarrier);
router.put('/carriers/:id', c.saveCarrier);
router.get('/carriers/:id', c.carrierDetail);
router.post('/carriers/:id/managers', c.createCarrierManager);


// Conteúdo e marketing
const content = require('../controllers/content');
router.get('/banners', content.listBanners);
router.post('/banners', content.saveBanner);
router.put('/banners/:id', content.saveBanner);
router.delete('/banners/:id', content.deleteBanner);
router.get('/campaigns', content.listCampaigns);
router.post('/campaigns', content.saveCampaign);
router.put('/campaigns/:id', content.saveCampaign);
router.delete('/campaigns/:id', content.deleteCampaign);
router.get('/settings', content.adminSettings);
router.put('/settings', content.saveSettings);

// Auditoria
router.get('/audit', c.auditLog);

// Finanças
router.get('/finance/summary', finance.adminSummary);
router.get('/finance/payouts', finance.adminPayouts);
router.post('/finance/payouts/:id/approve', finance.adminApprovePayout);
router.post('/finance/payouts/:id/reject', finance.adminRejectPayout);
router.post('/finance/payouts/:id/mark-paid', finance.adminMarkPaid);
router.post('/finance/payouts/:id/mark-failed', finance.adminMarkFailed);
router.get('/finance/remittances', finance.adminRemittances);
router.post('/finance/remittances/:id/confirm', finance.adminConfirmRemittance);
router.post('/finance/remittances/:id/reject', finance.adminRejectRemittance);
router.get('/finance/payments', pay.adminList);
router.post('/finance/payments/:id/confirm', pay.adminConfirm);
router.post('/finance/payments/:id/reject', pay.adminReject);
router.post('/finance/adjust', finance.adminAdjust);
const legalAdmin = require('../controllers/legal');
router.get('/legal', legalAdmin.adminList);
router.post('/legal/:slug/draft', legalAdmin.adminDraft);
router.get('/legal/doc/:id', legalAdmin.adminGet);
router.put('/legal/doc/:id', legalAdmin.adminUpdate);
router.delete('/legal/doc/:id', legalAdmin.adminDelete);
router.post('/legal/doc/:id/publish', legalAdmin.adminPublish);
router.get('/legal/doc/:id/acceptances', legalAdmin.adminAcceptances);
router.get('/legal/user/:userId', legalAdmin.adminForUser);
router.post('/finance/invoices/run', finance.adminRunInvoices);
router.get('/finance/releases', finance.adminReleases);
router.post('/finance/releases/:id/approve', finance.adminApproveRelease);
router.post('/finance/releases/:id/reject', finance.adminRejectRelease);
router.get('/finance/accounts', finance.adminAccounts);
router.put('/finance/accounts/:type/:id/policy', finance.adminSetHoldPolicy);
router.post('/finance/accounts/:type/:id/release-now', finance.adminReleaseNow);
router.get('/finance/ledger', finance.adminLedger);

// Cupões e denúncias
router.get('/coupons', coupons.adminList);
router.post('/coupons', coupons.adminSave);
router.put('/coupons/:id', coupons.adminSave);
// Candidaturas a vendedor (KYC)
const apps = require('../controllers/sellerApplication');
router.get('/seller-applications', apps.adminList);
router.get('/seller-applications/:id', apps.adminGet);
router.get('/seller-applications/:id/documents/:key', apps.adminDocument);
router.post('/seller-applications/:id/checks', apps.adminRecheck);
router.post('/seller-applications/:id/approve', apps.adminApprove);
router.post('/seller-applications/:id/request-changes', apps.adminRequestChanges);
router.post('/seller-applications/:id/reject', apps.adminReject);
router.get('/reports', reports.adminList);
router.post('/reports/:id/resolve', reports.adminResolve);

module.exports = router;
