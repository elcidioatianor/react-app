/** Códigos de 6 dígitos por SMS (verificar telemóvel, confirmar conta de levantamento). */
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { Op } = require('sequelize');
const { VerificationCode } = require('../database/models');
const { sendSMS } = require('./notifier');

const TTL_MIN = 10;
const MAX_ATTEMPTS = 5;

const MESSAGES = {
    phone: (code) => `DUBANING: o seu código de verificação é ${code}. Válido ${TTL_MIN} min. Não partilhe este código.`,
    payout_account: (code) => `DUBANING: código ${code} para confirmar a nova conta de levantamentos. Se não foi você, contacte o apoio.`,
};

/** Envia um código. Devolve { sent, devCode? } (devCode só em desenvolvimento/testes com SMS simulado). */
async function sendCode(user, purpose, target) {
    const recent = await VerificationCode.count({ where: { userId: user.id, purpose, createdAt: { [Op.gt]: new Date(Date.now() - 60000) } } });
    if (recent) { const e = new Error('Aguarde um minuto antes de pedir outro código.'); e.status = 429; throw e; }
    const code = String(crypto.randomInt(0, 1000000)).padStart(6, '0');
    await VerificationCode.create({ userId: user.id, purpose, target: target || null, codeHash: await bcrypt.hash(code, 8), expiresAt: new Date(Date.now() + TTL_MIN * 60000) });
    const sent = await sendSMS(user.phone, MESSAGES[purpose](code));
    const showCode = sent.simulated && (process.env.NODE_ENV !== 'production' || process.env.APP_STAGE === 'staging');
    return { sent: sent.delivered, ...(showCode ? { devCode: code } : {}) };
}

/** Valida e consome um código. Lança erro com status 400 se inválido. */
async function checkCode(user, purpose, code, target) {
    const row = await VerificationCode.findOne({
        where: { userId: user.id, purpose, usedAt: null, expiresAt: { [Op.gt]: new Date() } },
        order: [['createdAt', 'DESC']],
    });
    const fail = (m) => { const e = new Error(m); e.status = 400; throw e; };
    if (!row) fail('Código expirado. Peça um novo.');
    if (row.attempts >= MAX_ATTEMPTS) fail('Demasiadas tentativas. Peça um novo código.');
    if (target && row.target && row.target !== target) fail('O código não corresponde a estes dados.');
    if (!(await bcrypt.compare(String(code || '').trim(), row.codeHash))) {
        row.attempts += 1;
        await row.save();
        fail('Código incorrecto.');
    }
    row.usedAt = new Date();
    await row.save();
    return true;
}

module.exports = { sendCode, checkCode };
