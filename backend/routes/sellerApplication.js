const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const c = require('../controllers/sellerApplication');

router.use(authenticate);
router.get('/', c.mine);
router.put('/', c.save);
router.post('/submit', c.submit);
router.post('/documents/:key', c.uploadDocument);
router.get('/documents/:key', c.myDocument);
router.delete('/documents/:key', c.removeDocument);

module.exports = router;
