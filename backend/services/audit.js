const { AuditLog } = require('../database/models');

/** Regista uma acção sensível. Nunca falha o pedido principal. */
async function audit(req, action, entity, entityId, details, options = {}) {
    try {
        await AuditLog.create({
            actorId: req?.user?.id || null,
            actorRole: req?.user?.role || 'system',
            action, entity, entityId: entityId || null,
            details: details || null,
            ip: req?.ip || null,
        }, options);
    } catch (e) {
        console.error('[auditoria]', e.message);
    }
}

module.exports = { audit };

/**
 * Middleware: regista automaticamente pedidos de alteração (POST/PUT/PATCH/DELETE) bem-sucedidos.
 * Guarda a rota, o id e os NOMES dos campos alterados (não os valores, que podem ter dados pessoais).
 */
function auditMutations(prefix) {
    return (req, res, next) => {
        if (req.method === 'GET') return next();
        res.on('finish', () => {
            if (res.statusCode >= 400 || req._audited) return;
            const parts = req.path.split('/').filter(Boolean);
            const entity = parts[0] || prefix;
            const id = Number(parts[1]) || null;
            const action = `${prefix}.${req.method.toLowerCase()}.${parts.filter((p) => !/^\d+$/.test(p)).join('.') || 'root'}`.slice(0, 60);
            audit(req, action, entity.slice(0, 30), id, { fields: Object.keys(req.body || {}).slice(0, 30) });
        });
        next();
    };
}

module.exports.auditMutations = auditMutations;
