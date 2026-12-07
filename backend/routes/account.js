const router = require('express').Router();
const c = require('../controllers/account');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);
router.get('/summary', c.summary);
router.get('/addresses', c.listAddresses);
router.post('/addresses', c.createAddress);
router.put('/addresses/:id', c.updateAddress);
router.delete('/addresses/:id', c.deleteAddress);
router.get('/notifications', c.listNotifications);
router.get('/notifications/unread-count', c.unreadCount);
router.post('/notifications/read', c.markRead);
router.get('/cart', c.getCart);
router.put('/cart', c.saveCart);
router.get('/wishlist', c.listWishlist);
router.get('/wishlist/ids', c.wishlistIds);
router.post('/wishlist/:productId', c.toggleWishlist);

module.exports = router;
