const express = require("express")
const auth = require("../controllers/auth")
const csrfGuard = require('../controllers/csrf')
const { authenticate, rateLimit } = require('../middleware/auth')

const router = express.Router()

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 20, message: 'Demasiadas tentativas de login. Aguarde 15 minutos.' })
const resetLimiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 8, message: 'Demasiados pedidos de código. Aguarde 15 minutos.' })

router.post("/register", csrfGuard, loginLimiter, auth.register);
router.post("/login", csrfGuard, loginLimiter, auth.login);
router.post("/refresh", auth.refresh);
router.get("/providers", auth.providers);
router.post("/google", csrfGuard, loginLimiter, auth.googleLogin);
router.post("/google/complete", csrfGuard, loginLimiter, auth.googleComplete);
router.post("/forgot", csrfGuard, resetLimiter, auth.forgotPassword);
router.post("/reset", csrfGuard, resetLimiter, auth.resetPassword);
router.post("/logout", csrfGuard, authenticate, auth.logout);
router.post("/profile", csrfGuard, authenticate, auth.profile);
router.post("/phone/code", csrfGuard, resetLimiter, authenticate, auth.sendPhoneCode);
router.post("/phone/verify", csrfGuard, resetLimiter, authenticate, auth.verifyPhone);
router.put("/profile", csrfGuard, authenticate, auth.updateProfile);
router.put("/password", csrfGuard, authenticate, auth.changePassword);
router.get("/preferences", csrfGuard, authenticate, auth.getPreferences);
router.put("/preferences", csrfGuard, authenticate, auth.savePreferences);

module.exports = router
