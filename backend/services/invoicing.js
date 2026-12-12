/**
 * Documentos comerciais e fiscais (cotação, pró-forma, fatura-recibo, recibo, nota de crédito).
 *
 * Regras:
 *  - Emitidos em nome da LOJA (vendedor); a DUBANING é a plataforma que os gera.
 *  - Numeração própria por loja, tipo e série (ano), sem saltos: "FR 2026/000123".
 *  - Imutáveis: os dados do emissor, do cliente e das linhas ficam fixados no momento da emissão.
 *    Correcções fazem-se com nota de crédito (NC).
 *  - Cadeia de integridade: hash = sha256(hash anterior + conteúdo). Alterar um documento na base
 *    de dados quebra a cadeia (ver verify()).
 *  - IVA: os preços da plataforma são finais. Loja no regime normal → IVA (16%) incluído e
 *    discriminado; regime simplificado ou isento → sem IVA, com o motivo indicado.
 *  - Loja sem NUIT → só emite recibos (não pode emitir fatura).
 *
 * Por confirmar com contabilista antes de produção: exigência de software certificado /
 * faturação electrónica pela Autoridade Tributária. Ver docs/COTACOES_FATURACAO.md.
 */
const crypto = require('crypto');
const { FiscalDocument, DocumentSequence, Order, OrderItem, Store, User, Carrier, sequelize } = require('../database/models');
const { round2 } = require('./earnings');

const VAT_RATE = 16;
const TYPE_LABEL = { QT: 'Cotação', PF: 'Fatura pró-forma', FT: 'Fatura', FR: 'Fatura-recibo', RC: 'Recibo', NC: 'Nota de crédito' };
const VAT_REGIME_LABEL = { normal: 'Regime normal de IVA', simplificado: 'Regime de tributação simplificada', isento: 'Isento de IVA' };
const PAY_LABEL = { mpesa: 'M-Pesa', emola: 'e-Mola', mkesh: 'mKesh', bank: 'Transferência bancária', cash: 'Numerário (na entrega)' };

/** A loja pode emitir faturas (tem NUIT)? */
const canInvoice = (store) => /^\d{9}$/.test(String(store?.nuit || ''));
/** A loja liquida IVA? */
const chargesVat = (store) => canInvoice(store) && store.vatRegime === 'normal';

function issuerSnapshot(store) {
    return {
        name: store.legalName || store.name, tradeName: store.name, nuit: store.nuit || null,
        address: [store.address, store.city, store.province].filter(Boolean).join(', '),
        phone: store.phone || null, vatRegime: store.vatRegime || 'isento',
        vatRegimeLabel: VAT_REGIME_LABEL[store.vatRegime || 'isento'],
        exemptionReason: chargesVat(store) ? null : (store.vatExemptionReason || VAT_REGIME_LABEL[store.vatRegime || 'isento']),
        footer: store.invoiceFooter || null, logoUrl: store.logoUrl || null,
    };
}

function customerFromOrder(order, buyer) {
    const b = order.billing;
    if (b?.nuit) return { name: b.name, nuit: b.nuit, address: [b.address, b.city].filter(Boolean).join(', '), phone: order.customerPhone, company: true };
    return { name: order.customerName || buyer?.name || 'Consumidor final', nuit: null, address: order.customerAddress, phone: order.customerPhone, company: false };
}

/**
 * Calcula as linhas: cada linha traz o preço final (com IVA, se aplicável).
 * input: [{ description, quantity, unitPrice, discountPct?, vat? (bool) }]
 */
function computeLines(input, { vat }) {
    const lines = input.map((l) => {
        const quantity = Number(l.quantity) || 0;
        const unitPrice = round2(l.unitPrice);
        const gross = round2(unitPrice * quantity);
        const discount = round2(gross * (Number(l.discountPct) || 0) / 100);
        const total = round2(gross - discount);
        const taxRate = vat && l.vat !== false ? VAT_RATE : 0;
        const net = round2(total / (1 + taxRate / 100));
        return { description: l.description, quantity, unitPrice, discountPct: Number(l.discountPct) || 0, discount, taxRate, net, tax: round2(total - net), total, productId: l.productId || null };
    });
    const byRate = {};
    for (const l of lines) {
        const r = (byRate[l.taxRate] ||= { rate: l.taxRate, base: 0, tax: 0 });
        r.base = round2(r.base + l.net);
        r.tax = round2(r.tax + l.tax);
    }
    return {
        lines,
        taxBreakdown: Object.values(byRate),
        netTotal: round2(lines.reduce((a, l) => a + l.net, 0)),
        taxTotal: round2(lines.reduce((a, l) => a + l.tax, 0)),
        total: round2(lines.reduce((a, l) => a + l.total, 0)),
    };
}

function digest(prevHash, doc) {
    const canonical = JSON.stringify([doc.fullNumber, new Date(doc.issuedAt).toISOString(), doc.issuer?.nuit || '', doc.customer?.nuit || '', doc.customer?.name || '', doc.total.toFixed(2), doc.lines.map((l) => [l.description, l.quantity, l.unitPrice, l.total])]);
    return crypto.createHash('sha256').update(`${prevHash || ''}|${canonical}`).digest('hex');
}

/**
 * Emite um documento com o número seguinte da série. Usa a transacção dada ou cria uma.
 * data: { type, store, orderId, quotationId, relatedId, customerUserId, customer, lines (computeLines),
 *         validUntil, paymentMethod, notes, createdBy }
 */
async function issue(data, { transaction } = {}) {
    const run = async (t) => {
        const issuerType = data.store ? 'store' : 'platform';
        const issuerId = data.store ? data.store.id : 0;
        const series = String(new Date().getFullYear());
        const [seq] = await DocumentSequence.findOrCreate({ where: { issuerType, issuerId, type: data.type, series }, defaults: { last: 0 }, transaction: t });
        const locked = await DocumentSequence.findByPk(seq.id, { transaction: t, lock: t.LOCK.UPDATE });
        const number = locked.last + 1;
        const doc = {
            issuerType, issuerId, type: data.type, series, number,
            fullNumber: `${data.type} ${series}/${String(number).padStart(6, '0')}`,
            issuedAt: new Date(Math.floor(Date.now() / 1000) * 1000), validUntil: data.validUntil || null,
            orderId: data.orderId || null, quotationId: data.quotationId || null, relatedId: data.relatedId || null,
            customerUserId: data.customerUserId || null,
            issuer: data.issuer || (data.store ? issuerSnapshot(data.store) : { name: 'DUBANING', nuit: process.env.PLATFORM_NUIT || null }),
            accountType: data.accountType || null, accountId: data.accountId || null, periodKey: data.periodKey || null,
            customer: data.customer,
            ...data.lines,
            paymentMethod: data.paymentMethod || null, notes: data.notes || null,
            verifyCode: crypto.randomBytes(9).toString('base64url'),
            prevHash: locked.lastHash || null, createdBy: data.createdBy || null,
        };
        doc.hash = digest(doc.prevHash, doc);
        const created = await FiscalDocument.create(doc, { transaction: t });
        await locked.update({ last: number, lastHash: doc.hash }, { transaction: t });
        return created;
    };
    return transaction ? run(transaction) : sequelize.transaction(run);
}

async function loadOrder(orderId, transaction) {
    return Order.findByPk(orderId, {
        include: [{ model: OrderItem, as: 'items' }, { model: Store, as: 'store' }, { model: User, as: 'buyer', attributes: ['id', 'name', 'phone'] }, { model: Carrier, as: 'carrier', attributes: ['id', 'name'] }],
        transaction,
    });
}

/** Linhas de um pedido: produtos (com desconto da loja repartido) + portes (sem IVA, cobrados em nome da transportadora). */
function orderLines(order) {
    const subtotal = Number(order.subtotal) || 0;
    const storeDiscount = round2((Number(order.discount) || 0) - (Number(order.platformDiscount) || 0));
    const discountPct = subtotal > 0 && storeDiscount > 0 ? round2(storeDiscount / subtotal * 100) : 0;
    const lines = order.items.map((i) => ({ description: i.productName, quantity: i.quantity, unitPrice: Number(i.price), discountPct, productId: i.productId }));
    if (Number(order.shippingFee) > 0) lines.push({ description: `Portes de envio${order.carrier ? ` (${order.carrier.name})` : ''}`, quantity: 1, unitPrice: Number(order.shippingFee), vat: false });
    return lines;
}

function orderNotes(order) {
    const n = [`Pedido #${order.id}${order.trackingCode ? ` · ${order.trackingCode}` : ''}.`];
    if (Number(order.platformDiscount) > 0) n.push(`Cupão DUBANING ${order.couponCode || ''}: ${Number(order.platformDiscount).toLocaleString('pt-PT')} MT pagos pela plataforma.`);
    if (Number(order.shippingFee) > 0) n.push('Portes cobrados em nome da transportadora.');
    return n.join(' ');
}

/**
 * Fatura-recibo (loja com NUIT) ou recibo (loja sem NUIT) de um pedido pago. Idempotente.
 */
async function issueForPaidOrder(orderId, { transaction } = {}) {
    const order = await loadOrder(orderId, transaction);
    if (!order) return null;
    const existing = await FiscalDocument.findOne({ where: { orderId, type: ['FR', 'RC'], status: 'issued' }, transaction });
    if (existing) return existing;
    const type = canInvoice(order.store) ? 'FR' : 'RC';
    return issue({
        type, store: order.store, orderId: order.id, customerUserId: order.buyerId,
        customer: customerFromOrder(order, order.buyer),
        lines: computeLines(orderLines(order), { vat: chargesVat(order.store) }),
        paymentMethod: PAY_LABEL[order.paymentMethod] || order.paymentMethod,
        notes: orderNotes(order),
    }, { transaction });
}

/** Nota de crédito que anula a fatura-recibo/recibo de um pedido cancelado ou reembolsado. Idempotente. */
async function creditNoteForOrder(orderId, reason, { transaction } = {}) {
    const original = await FiscalDocument.findOne({ where: { orderId, type: ['FR', 'RC', 'FT'], status: 'issued' }, transaction });
    if (!original) return null;
    const exists = await FiscalDocument.findOne({ where: { relatedId: original.id, type: 'NC' }, transaction });
    if (exists) return exists;
    const store = await Store.findByPk(original.issuerId, { transaction });
    const lines = original.lines.map((l) => ({ ...l, unitPrice: l.unitPrice, description: l.description, vat: l.taxRate > 0 }));
    return issue({
        type: 'NC', store, orderId, relatedId: original.id, customerUserId: original.customerUserId,
        customer: original.customer,
        lines: computeLines(lines, { vat: original.taxTotal > 0 }),
        paymentMethod: original.paymentMethod,
        notes: `Anula ${original.fullNumber}. Motivo: ${reason || 'pedido cancelado'}.`,
    }, { transaction });
}

/** Fatura pró-forma de um pedido por pagar (para aprovação interna de empresas). Idempotente por pedido. */
async function proformaForOrder(orderId, { createdBy } = {}) {
    const order = await loadOrder(orderId);
    if (!order) return null;
    const existing = await FiscalDocument.findOne({ where: { orderId, type: 'PF' }, order: [['id', 'DESC']] });
    if (existing) return existing;
    const due = new Date(Date.now() + 7 * 86400000);
    return issue({
        type: 'PF', store: order.store, orderId: order.id, customerUserId: order.buyerId,
        customer: customerFromOrder(order, order.buyer),
        lines: computeLines(orderLines(order), { vat: chargesVat(order.store) }),
        validUntil: due.toISOString().slice(0, 10),
        paymentMethod: PAY_LABEL[order.paymentMethod] || order.paymentMethod,
        notes: `${orderNotes(order)} Documento sem valor fiscal: a fatura é emitida após o pagamento.`, createdBy,
    });
}

/** Cotação formal (documento QT) a partir de uma resposta da loja. */
async function issueQuotation({ quotation, request, store, buyer }, { transaction } = {}) {
    const lines = quotation.lines.map((l) => ({ description: l.name, quantity: l.quantity, unitPrice: l.unitPrice, discountPct: l.discountPct, productId: l.productId }));
    if (quotation.shippingFee != null && quotation.shippingFee > 0) lines.push({ description: 'Portes de envio', quantity: 1, unitPrice: quotation.shippingFee, vat: false });
    const b = request.billing;
    return issue({
        type: 'QT', store, quotationId: quotation.id, customerUserId: request.buyerId,
        customer: b?.nuit ? { name: b.name, nuit: b.nuit, address: [b.address, b.city].filter(Boolean).join(', '), phone: buyer?.phone, company: true } : { name: b?.name || buyer?.name, nuit: null, address: [request.deliveryCity, request.deliveryProvince].filter(Boolean).join(', '), phone: buyer?.phone, company: false },
        lines: computeLines(lines, { vat: chargesVat(store) }),
        validUntil: quotation.validUntil,
        notes: [`Pedido de cotação ${request.reference}, versão ${quotation.version}.`, quotation.deliveryDays ? `Prazo de entrega: ${quotation.deliveryDays} dia(s) após o pagamento.` : null, quotation.paymentTerms ? `Condições: ${quotation.paymentTerms}.` : null, quotation.shippingFee == null ? 'Portes calculados no checkout.' : null, quotation.notes].filter(Boolean).join(' '),
    }, { transaction });
}

/** Dados de faturação indicados pelo cliente (empresa): nome e NUIT obrigatórios para constarem na fatura. */
function sanitizeBilling(b) {
    if (!b || typeof b !== 'object') return null;
    const name = String(b.name || '').trim().slice(0, 150);
    const nuit = String(b.nuit || '').replace(/\D/g, '');
    if (!name || !/^\d{9}$/.test(nuit)) return null;
    return { name, nuit, address: String(b.address || '').trim().slice(0, 200) || null, city: String(b.city || '').trim().slice(0, 80) || null };
}

/** Confirma a integridade de um documento (hash) e se pertence à cadeia. */
function verify(doc) {
    return digest(doc.prevHash, { ...doc.toJSON(), issuedAt: doc.issuedAt }) === doc.hash;
}

function publicView(doc) {
    return {
        id: doc.id, type: doc.type, typeLabel: TYPE_LABEL[doc.type], fullNumber: doc.fullNumber, issuedAt: doc.issuedAt, validUntil: doc.validUntil,
        orderId: doc.orderId, quotationId: doc.quotationId, relatedId: doc.relatedId, issuer: doc.issuer, customer: doc.customer,
        lines: doc.lines, taxBreakdown: doc.taxBreakdown, netTotal: doc.netTotal, taxTotal: doc.taxTotal, total: doc.total,
        paymentMethod: doc.paymentMethod, notes: doc.notes, status: doc.status, verifyCode: doc.verifyCode, hashShort: doc.hash.slice(0, 4).toUpperCase(),
    };
}

module.exports = { issuerSnapshot, PAY_LABEL, sanitizeBilling, TYPE_LABEL, VAT_RATE, VAT_REGIME_LABEL, canInvoice, chargesVat, computeLines, issue, issueForPaidOrder, creditNoteForOrder, proformaForOrder, issueQuotation, verify, publicView };
