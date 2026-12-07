const router = require('express').Router();
const { authenticate } = require('../middleware/auth');
const { uploadImages } = require('../controllers/upload');

router.post('/:folder', authenticate, uploadImages);

module.exports = router;
