/**
 * Alertas SMS de movimentos de dinheiro e de segurança (estilo bancário).
 *
 * - Texto curto, sem acentos (alfabeto GSM: 160 caracteres por SMS em vez de 70).
 * - Categorias: security (sempre enviado), money (pode ser desligado pelo utilizador e,
 *   globalmente, em Admin → Definições → smsMoneyAlerts), orders.
 * - Nunca lança excepção nem atrasa a resposta: corre depois do commit, em segundo plano.
 * - O envio real segue as regras de services/notifier.js (fora de produção, só a allowlist recebe SMS reais).
 */
const { User, Store } = require('../database/models');
const { sendSMS } = require('./notifier');
const { getSettings } = require('./settings');

const DEFAULT_PREFS = { smsMoney: true, smsOrders: true, smsMarketing: false };
const prefsOf = (u) => ({ ...DEFAULT_PREFS, ...(u?.notificationPrefs || {}) });

const ascii = (s) => String(s).replace(/[•·∙]/g, '*').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[ºª]/g, '.').replace(/[–—]/g, '-').replace(/[^\x20-\x7E\n]/g, '');
const mt = (n) => {
    const [i, d] = Math.abs(Number(n) || 0).toFixed(2).split('.');
    return `${Number(n) < 0 ? '-' : ''}${i.replace(/\B(?=(\d{3})+(?!\d))/g, '.')},${d} MT`;
};
const day = (d) => new Date(d).toLocaleDateString('pt-PT', { timeZone: 'Africa/Maputo', day: '2-digit', month: '2-digit' });
const now = () => new Date().toLocaleString('pt-PT', { timeZone: 'Africa/Maputo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Modelos: (v) => texto. A hora é acrescentada no fim, como nos alertas bancários. */
const TEMPLATES = {
    sale_credited: { cat: 'money', text: (v) => `Venda #${v.orderId} entregue: +${mt(v.net)} na sua carteira (liquido de comissao). Disponivel a ${day(v.availableAt)}.` },
    sale_cod_credited: { cat: 'money', text: (v) => `Venda #${v.orderId} entregue (pagamento na entrega): +${mt(v.net)}, liberta quando a transportadora depositar.` },
    shipping_credited: { cat: 'money', text: (v) => `Entrega #${v.orderId}: portes +${mt(v.amount)} na carteira. Disponivel a ${day(v.availableAt)}.` },
    payout_requested: { cat: 'security', text: (v) => `Pedido de levantamento ${v.reference} de ${mt(v.amount)} para ${v.destination}. Nao foi voce? Ligue ${v.support} ja.` },
    payout_paid: { cat: 'money', text: (v) => `Levantamento ${v.reference}: ${mt(v.amount)} enviado para ${v.destination}. Saldo disponivel: ${mt(v.available)}. Comprovativo na Carteira.` },
    payout_failed: { cat: 'money', text: (v) => `Levantamento ${v.reference} de ${mt(v.amount)} nao foi concluido. O valor voltou ao seu saldo.` },
    payout_rejected: { cat: 'money', text: (v) => `Levantamento ${v.reference} de ${mt(v.amount)} recusado. O valor voltou ao seu saldo. Veja o motivo na Carteira.` },
    payout_account_added: { cat: 'security', text: (v) => `Nova conta de recebimento ${v.destination} adicionada a sua carteira. Nao foi voce? Ligue ${v.support} ja.` },
    early_release_approved: { cat: 'money', text: (v) => `Antecipacao ${v.reference} aprovada: +${mt(v.net)} disponivel para levantar (taxa ${mt(v.fee)}).` },
    early_release_rejected: { cat: 'money', text: (v) => `Antecipacao ${v.reference} recusada. O saldo liberta na data prevista.` },
    balance_released: { cat: 'money', text: (v) => `A DUBANING libertou ${mt(v.amount)} do seu saldo. Ja pode levantar.` },
    remittance_confirmed: { cat: 'money', text: (v) => `Deposito ${v.reference} de ${mt(v.amount)} confirmado. Obrigado.` },
    payment_received: { cat: 'orders', text: (v) => `Pagamento de ${mt(v.amount)} recebido (ref. ${v.reference}). O valor fica protegido ate a entrega do pedido.` },
    refund_issued: { cat: 'money', text: (v) => `Reembolso do pedido #${v.orderId}: ${mt(v.amount)} devolvido para ${v.destination || 'o meio de pagamento usado'}.` },
    adjustment: { cat: 'money', text: (v) => `Ajuste na sua carteira: ${Number(v.amount) > 0 ? '+' : ''}${mt(v.amount)}. Motivo: ${v.note}.` },
    password_changed: { cat: 'security', text: (v) => `A senha da sua conta foi alterada. Nao foi voce? Ligue ${v.support} ja.` },
};

function compose(key, vars) {
    const t = TEMPLATES[key];
    let body = ascii(`DUBANING: ${t.text(vars)}`);
    const stamp = ` ${ascii(now())}`;
    if (body.length + stamp.length > 160) body = `${body.slice(0, 160 - stamp.length - 3)}...`;
    return body + stamp;
}

/** Envia o alerta aos utilizadores indicados (ids). Devolve uma promessa que nunca rejeita. */
function sms(userIds, key, vars = {}) {
    const run = async () => {
        const t = TEMPLATES[key];
        if (!t) return [];
        const settings = await getSettings();
        if (t.cat === 'money' && settings.smsMoneyAlerts === false) return [];
        const ids = [...new Set((Array.isArray(userIds) ? userIds : [userIds]).filter(Boolean))];
        if (!ids.length) return [];
        const users = await User.findAll({ where: { id: ids }, attributes: ['id', 'phone', 'notificationPrefs', 'isActive'] });
        const text = compose(key, { support: settings.supportPhone, ...vars });
        const out = [];
        for (const u of users) {
            const p = prefsOf(u);
            if (!u.isActive || !u.phone) continue;
            if (t.cat === 'money' && !p.smsMoney) continue;
            if (t.cat === 'orders' && !p.smsOrders) continue;
            out.push({ userId: u.id, ...(await sendSMS(u.phone, text)) });
        }
        return out;
    };
    return run().catch((e) => { console.error(`[alerta ${key}]`, e.message); return []; });
}

/** Utilizadores donos do dinheiro de uma conta (loja → dono; transportadora → gestores). */
async function ownersOf(type, id) {
    if (type === 'store') return [(await Store.findByPk(id, { attributes: ['ownerId'] }))?.ownerId].filter(Boolean);
    return (await User.findAll({ where: { role: 'carrier', carrierId: id }, attributes: ['id'] })).map((u) => u.id);
}

/** Atalho: alerta para os donos de uma conta financeira. */
function toAccount(type, id, key, vars) {
    return ownersOf(type, id).then((ids) => sms(ids, key, vars)).catch(() => []);
}

module.exports = { sms, toAccount, ownersOf, compose, prefsOf, DEFAULT_PREFS, TEMPLATES };
