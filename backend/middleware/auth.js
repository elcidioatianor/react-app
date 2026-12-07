const passport = require('passport');
const { EACCESS_EXPIRED } = require('../controllers/errors');

/**
 * Autenticação JWT. Em caso de falha responde 401 com o código E800 para que o
 * cliente saiba que deve renovar a sessão (POST /auth/refresh) e repetir o pedido.
 */
function authenticate(req, res, next) {
    passport.authenticate('jwt', { session: false }, (err, user) => {
        if (err) return next(err);
        if (!user) return res.status(401).json({ code: EACCESS_EXPIRED, message: 'Sessão expirada.' });
        req.user = user;
        next();
    })(req, res, next);
}

// Igual a authenticate mas não bloqueia visitantes (req.user fica undefined)
function optionalAuth(req, res, next) {
    if (!req.headers.authorization) return next();
    passport.authenticate('jwt', { session: false }, (err, user) => {
        if (user) req.user = user;
        next();
    })(req, res, next);
}

function requireRole(...roles) {
    return (req, res, next) => {
        if (!req.user) return res.status(401).json({ code: EACCESS_EXPIRED, message: 'Não autenticado.' });
        if (!roles.includes(req.user.role)) return res.status(403).json({ message: 'Acesso negado.' });
        next();
    };
}

// Limitador simples em memória (por IP + rota). Suficiente para uma instância única.
function rateLimit({ windowMs = 15 * 60 * 1000, max = 10, message = 'Demasiadas tentativas. Tente novamente mais tarde.' } = {}) {
    const hits = new Map();
    if (process.env.NODE_ENV !== 'production') max *= 10; // em dev todos os pedidos chegam do mesmo IP (proxy Vite)
    return (req, res, next) => {
        const key = `${req.ip}:${req.baseUrl}${req.path}`;
        const now = Date.now();
        const entry = hits.get(key);
        if (!entry || entry.reset < now) {
            hits.set(key, { count: 1, reset: now + windowMs });
            return next();
        }
        entry.count += 1;
        if (entry.count > max) {
            res.set('Retry-After', Math.ceil((entry.reset - now) / 1000));
            return res.status(429).json({ message });
        }
        next();
    };
}

module.exports = { authenticate, optionalAuth, requireRole, rateLimit };
