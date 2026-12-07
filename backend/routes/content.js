const router = require('express').Router();
const c = require('../controllers/content');

router.get('/home', c.home);
router.get('/settings', c.settings);
router.get('/campaigns/:slug', c.campaign);
router.post('/banners/:id/click', c.bannerClick);

module.exports = router;
