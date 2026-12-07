const router = require('express').Router();
const c = require('../controllers/admin');
const { authenticate, requireRole } = require('../middleware/auth');

router.use(authenticate, requireRole('admin'));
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

module.exports = router;
