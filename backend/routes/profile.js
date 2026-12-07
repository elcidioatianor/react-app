const router = require('express').Router()
const { authenticate } = require('../middleware/auth')

router.get('/', authenticate, (req, res) => res.json({ user: req.user.toSafeJSON() }))

module.exports = router
