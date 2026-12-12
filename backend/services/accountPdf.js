/**
 * PDFs de conta: contrato assinado, comprovativo de levantamento e extracto mensal.
 * Mesmo estilo dos documentos fiscais (services/documentPdf.js), com QR de verificação pública.
 */
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

const ORANGE = '#F26B1D';
const INK = '#1f2937';
const MUTED = '#6b7280';
const LINE = '#e5e7eb';
const L = 50;

const mt = (n) => {
    const [i, d] = Math.abs(Number(n) || 0).toFixed(2).split('.');
    return `${Number(n) < 0 ? '-' : ''}${i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${d} MT`;
};
const dt = (d) => (d ? new Date(d).toLocaleString('pt-PT', { timeZone: 'Africa/Maputo', dateStyle: 'short', timeStyle: 'short' }) : '');
const day = (d) => (d ? new Date(d).toLocaleDateString('pt-PT', { timeZone: 'Africa/Maputo' }) : '');
const verifyUrl = (baseUrl, code) => `${baseUrl.replace(/\/$/, '')}/verify/${code}`;

function start(title) {
    const pdf = new PDFDocument({ size: 'A4', margins: { top: 50, bottom: 60, left: L, right: L }, bufferPages: true, info: { Title: title, Author: 'DUBANING', Creator: 'DUBANING' } });
    const chunks = [];
    pdf.on('data', (c) => chunks.push(c));
    const done = new Promise((resolve) => pdf.on('end', () => resolve(Buffer.concat(chunks))));
    return { pdf, done, W: pdf.page.width - 2 * L };
}

function header(pdf, W, { company, kind, number, date }) {
    const y = 50;
    pdf.font('Helvetica-Bold').fontSize(18).fillColor(ORANGE).text('DUBA', L, y, { continued: true }).fillColor(INK).text('NING');
    pdf.font('Helvetica').fontSize(8).fillColor(MUTED);
    pdf.text(company.name || 'DUBANING', L, pdf.y + 2, { width: 260 });
    if (company.nuit) pdf.text(`NUIT ${company.nuit}`, { width: 260 });
    if (company.address) pdf.text(company.address, { width: 260 });
    const bottom = pdf.y;
    pdf.font('Helvetica-Bold').fontSize(13).fillColor(ORANGE).text(kind.toUpperCase(), L + W - 260, y, { width: 260, align: 'right' });
    if (number) pdf.font('Helvetica-Bold').fontSize(10).fillColor(INK).text(number, L + W - 260, pdf.y + 2, { width: 260, align: 'right' });
    if (date) pdf.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(date, L + W - 260, pdf.y + 2, { width: 260, align: 'right' });
    const yy = Math.max(bottom, pdf.y) + 12;
    pdf.moveTo(L, yy).lineTo(L + W, yy).lineWidth(2).strokeColor(ORANGE).stroke();
    pdf.y = yy + 14;
}

/** Rodapé com paginação em todas as páginas. */
function footer(pdf, W, text) {
    const range = pdf.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
        pdf.switchToPage(i);
        const bottom = pdf.page.margins.bottom;
        pdf.page.margins.bottom = 0;
        pdf.font('Helvetica').fontSize(7).fillColor(MUTED)
            .text(`${text}  ·  Página ${i + 1} de ${range.count}`, L, pdf.page.height - 38, { width: W, align: 'center', lineBreak: false });
        pdf.page.margins.bottom = bottom;
    }
}

/** Texto com **negrito** inline. */
function rich(pdf, text, opts = {}) {
    const parts = String(text).split(/(\*\*[^*]+\*\*)/g).filter(Boolean);
    parts.forEach((p, i) => {
        const bold = p.startsWith('**') && p.endsWith('**');
        pdf.font(bold ? 'Helvetica-Bold' : 'Helvetica').text(bold ? p.slice(2, -2) : p, { ...opts, continued: i < parts.length - 1 });
    });
}

/** Markdown simples: ## / ### / - / parágrafos. */
function markdown(pdf, W, body) {
    for (const block of String(body).split(/\n\s*\n/)) {
        const lines = block.split('\n');
        if (lines.every((l) => /^\s*- /.test(l))) {
            for (const l of lines) {
                pdf.fontSize(9).fillColor(INK);
                const y = pdf.y;
                pdf.font('Helvetica').text('•', L + 6, y, { width: 10 });
                pdf.y = y;
                pdf.x = L + 18;
                rich(pdf, l.replace(/^\s*- /, ''), { width: W - 18, align: 'justify', lineGap: 1.5 });
                pdf.x = L;
                pdf.moveDown(0.15);
            }
            pdf.moveDown(0.4);
            continue;
        }
        const first = lines[0];
        if (/^## /.test(first)) {
            if (pdf.y > pdf.page.height - 140) pdf.addPage();
            pdf.moveDown(0.3).font('Helvetica-Bold').fontSize(10.5).fillColor(INK).text(first.slice(3), L, pdf.y, { width: W });
            pdf.moveDown(0.35);
            for (const l of lines.slice(1)) { pdf.fontSize(9).fillColor(INK); pdf.x = L; rich(pdf, l, { width: W, align: 'justify', lineGap: 1.5 }); pdf.moveDown(0.45); }
            continue;
        }
        if (/^### /.test(first)) {
            pdf.font('Helvetica-Bold').fontSize(9.5).fillColor(INK).text(first.slice(4), L, pdf.y, { width: W }).moveDown(0.25);
            continue;
        }
        const paras = lines.every((l) => /^\d+\. /.test(l)) ? lines : [lines.join(' ')];
        for (const para of paras) {
            pdf.fontSize(9).fillColor(INK);
            pdf.x = L;
            rich(pdf, para, { width: W, align: 'justify', lineGap: 1.5 });
            pdf.moveDown(0.45);
        }
        pdf.moveDown(0.15);
    }
}

function kv(pdf, x, y, w, rows, { labelW = 120, size = 8.5 } = {}) {
    let yy = y;
    for (const [k, v] of rows) {
        if (v === null || v === undefined || v === '') continue;
        pdf.font('Helvetica').fontSize(size).fillColor(MUTED).text(k, x, yy, { width: labelW });
        pdf.font('Helvetica-Bold').fillColor(INK).text(String(v), x + labelW, yy, { width: w - labelW });
        yy = Math.max(pdf.y, yy + size + 3) + 2;
    }
    return yy;
}

function box(pdf, x, y, w, h, fill = '#FFF7ED') {
    pdf.roundedRect(x, y, w, h, 6).fillColor(fill).fill();
    pdf.roundedRect(x, y, w, h, 6).lineWidth(0.7).strokeColor(LINE).stroke();
}

async function qrBlock(pdf, W, url, lines) {
    if (pdf.y > pdf.page.height - 170) pdf.addPage();
    const qr = await QRCode.toBuffer(url, { margin: 0, width: 200 });
    const y = pdf.y + 6;
    pdf.image(qr, L, y, { width: 70 });
    pdf.font('Helvetica').fontSize(7.5).fillColor(MUTED);
    let yy = y;
    for (const l of lines) { pdf.text(l, L + 82, yy, { width: W - 82 }); yy = pdf.y + 2; }
    pdf.y = Math.max(y + 74, yy) + 6;
    pdf.x = L;
}

// ---------- Contrato / documento legal assinado ----------

/**
 * acc: LegalAcceptance; doc: { title, version, body (preenchido), hashShort }; company: { name, nuit, address }
 */
async function contract({ acc, doc, company, user, baseUrl }) {
    const { pdf, done, W } = start(`${doc.title} — v${doc.version}`);
    header(pdf, W, { company, kind: acc.party ? 'Contrato' : 'Documento legal', number: `Versão ${doc.version}`, date: `Assinado a ${dt(acc.acceptedAt)}` });
    pdf.font('Helvetica-Bold').fontSize(14).fillColor(INK).text(doc.title, L, pdf.y, { width: W, align: 'center' });
    pdf.moveDown(1);
    markdown(pdf, W, doc.body);

    if (acc.terms) {
        const t = acc.terms;
        if (pdf.y > pdf.page.height - 260) pdf.addPage();
        pdf.moveDown(0.5).font('Helvetica-Bold').fontSize(10.5).fillColor(INK).text('Anexo I — Condições comerciais em vigor à data da assinatura', L, pdf.y, { width: W });
        pdf.moveDown(0.4);
        const cats = Object.entries(t.categoryCommissions || {}).map(([k, v]) => `${k} ${v}%`).join(' · ');
        const rows = acc.slug === 'seller_agreement' ? [
            ['Comissão por venda', `${t.commissionPct}% sobre o valor dos produtos${cats ? ` (por categoria: ${cats})` : ''}`],
            ['Prazo de reclamação', `${t.disputeDays} dias após a entrega`],
            ['Retenção do saldo', `${t.payoutDays} dias após a entrega`],
            ['Levantamento mínimo', mt(t.payoutMin)],
            ['Taxa de levantamento', t.payoutFee ? mt(t.payoutFee) : 'Sem taxa'],
            ['Antecipação de saldo', `${t.earlyReleaseFeePct}% (mínimo ${mt(t.earlyReleaseFeeMin)})`],
            ['Assistente IA da loja', `${mt(t.aiPlanPrice)} por mês (opcional)`],
        ] : [
            ['Retenção dos portes', `${t.payoutDays} dias após a entrega`],
            ['Limite de dívida (pagamento na entrega)', mt(t.codLimit)],
            ['Levantamento mínimo', mt(t.payoutMin)],
            ['Taxa de levantamento', t.payoutFee ? mt(t.payoutFee) : 'Sem taxa'],
            ['Antecipação de saldo', `${t.earlyReleaseFeePct}% (mínimo ${mt(t.earlyReleaseFeeMin)})`],
        ];
        pdf.y = kv(pdf, L, pdf.y, W, rows, { labelW: 170, size: 8.5 }) + 4;
        pdf.font('Helvetica').fontSize(7.5).fillColor(MUTED).text('Valores com impostos incluídos, quando aplicáveis. Alterações posteriores seguem a cláusula de alterações.', L, pdf.y, { width: W });
        pdf.moveDown(0.8);
    }

    // Quadro de assinatura
    if (pdf.y > pdf.page.height - 250) pdf.addPage();
    pdf.moveDown(0.5).font('Helvetica-Bold').fontSize(10.5).fillColor(INK).text(acc.party ? 'Quadro de assinatura' : 'Registo de aceitação', L, pdf.y, { width: W });
    const y0 = pdf.y + 16;
    const half = (W - 12) / 2;
    const p = acc.party || {};
    const left = acc.party ? [
        ['Parte', p.name], ['Nome comercial', p.tradeName && p.tradeName !== p.name ? p.tradeName : null], ['NUIT', p.nuit], ['Registo', p.registration], ['Morada', p.address],
    ] : [['Utilizador', user?.name], ['Conta', user?.phone]];
    const right = [
        ['Signatário', acc.signerName || user?.name], ['Qualidade', acc.signerCapacity], ['Identificação', acc.signerDocument],
        ['Data e hora', dt(acc.acceptedAt)], ['Endereço IP', acc.ip], ['Contexto', { signup: 'Registo na plataforma', platform: 'Aceitação na plataforma', reaccept: 'Aceitação de nova versão', seller_application: 'Candidatura a vendedor', carrier: 'Adesão de transportadora' }[acc.context] || acc.context],
    ];
    const hL = kv(pdf, L + 10, y0 + 10, half - 20, left, { labelW: 80 });
    const hR = kv(pdf, L + half + 22, y0 + 10, half - 20, right, { labelW: 80 });
    const h = Math.max(hL, hR) - y0 + 6;
    pdf.roundedRect(L, y0, half, h, 6).lineWidth(0.7).strokeColor(LINE).stroke();
    pdf.roundedRect(L + half + 12, y0, half, h, 6).lineWidth(0.7).strokeColor(LINE).stroke();
    pdf.font('Helvetica-Bold').fontSize(7).fillColor(MUTED).text(acc.party ? 'SEGUNDA CONTRATANTE' : 'TITULAR', L + 10, y0 - 9);
    pdf.text('ASSINATURA ELECTRÓNICA', L + half + 22, y0 - 9);
    pdf.y = y0 + h + 10;
    if (acc.party) {
        pdf.font('Helvetica').fontSize(8).fillColor(INK).text(`Pela primeira contratante: ${company.name}${company.nuit ? `, NUIT ${company.nuit}` : ''}, aceite através da publicação da versão ${doc.version} na plataforma DUBANING.`, L, pdf.y, { width: W });
        pdf.moveDown(0.6);
    }
    await qrBlock(pdf, W, verifyUrl(baseUrl, acc.verifyCode), [
        'Assinatura electrónica nos termos da Lei n.º 3/2017, de 9 de Janeiro (Lei das Transacções Electrónicas).',
        `Impressão digital do texto (SHA-256): ${acc.contentHash}`,
        `Código de verificação: ${acc.verifyCode} — confirme a autenticidade em ${verifyUrl(baseUrl, acc.verifyCode)}`,
    ]);
    footer(pdf, W, `${doc.title} · v${doc.version} · ${acc.verifyCode}`);
    pdf.end();
    return done;
}

// ---------- Comprovativo de levantamento ----------

const METHOD = { mpesa: 'M-Pesa', emola: 'e-Mola', mkesh: 'mKesh', bank: 'Transferência bancária' };

async function payoutReceipt({ payout, fee, owner, company, baseUrl, simulated }) {
    const { pdf, done, W } = start(`Comprovativo de levantamento ${payout.reference}`);
    header(pdf, W, { company, kind: 'Comprovativo de levantamento', number: payout.reference, date: `Pago a ${dt(payout.paidAt)}` });
    if (simulated) {
        box(pdf, L, pdf.y, W, 26, '#EFF6FF');
        pdf.font('Helvetica-Bold').fontSize(8.5).fillColor('#1d4ed8').text('AMBIENTE DE TESTES — transferência simulada, sem movimento real de dinheiro.', L + 10, pdf.y + 9, { width: W - 20 });
        pdf.y += 34;
    }
    const y = pdf.y;
    box(pdf, L, y, W, 70);
    pdf.font('Helvetica').fontSize(9).fillColor(MUTED).text('Valor transferido', L + 16, y + 14);
    pdf.font('Helvetica-Bold').fontSize(24).fillColor(ORANGE).text(mt(payout.amount), L + 16, y + 28);
    pdf.font('Helvetica').fontSize(9).fillColor(MUTED).text('Estado', L + W - 176, y + 14, { width: 160, align: 'right' });
    pdf.font('Helvetica-Bold').fontSize(13).fillColor('#15803d').text('PAGO', L + W - 176, y + 30, { width: 160, align: 'right' });
    pdf.y = y + 86;
    const half = (W - 20) / 2;
    pdf.font('Helvetica-Bold').fontSize(8).fillColor(MUTED).text('BENEFICIÁRIO', L, pdf.y);
    pdf.text('TRANSFERÊNCIA', L + half + 20, pdf.y - pdf.currentLineHeight());
    const y2 = pdf.y + 4;
    const a = kv(pdf, L, y2, half, [['Nome', owner.legalName || owner.name], ['Loja / marca', owner.legalName && owner.legalName !== owner.name ? owner.name : null], ['NUIT', owner.nuit], ['Tipo', owner.type === 'store' ? 'Vendedor' : 'Transportadora'], ['Titular da conta', payout.holderName]], { labelW: 90 });
    const b = kv(pdf, L + half + 20, y2, half, [['Método', METHOD[payout.method] || payout.method], ['Destino', payout.destination], ['Pedido em', dt(payout.createdAt)], ['Pago em', dt(payout.paidAt)], ['Ref. do operador', payout.providerRef]], { labelW: 90 });
    pdf.y = Math.max(a, b) + 12;
    pdf.moveTo(L, pdf.y).lineTo(L + W, pdf.y).lineWidth(0.7).strokeColor(LINE).stroke();
    pdf.y += 10;
    pdf.y = kv(pdf, L, pdf.y, W, [['Valor transferido', mt(payout.amount)], ['Taxa de levantamento', fee ? mt(fee) : 'Sem taxa'], ['Total debitado no saldo', mt(Number(payout.amount) + Number(fee || 0))]], { labelW: 200, size: 9.5 }) + 6;
    pdf.font('Helvetica').fontSize(8).fillColor(MUTED).text('A taxa de levantamento consta da fatura-recibo mensal de comissões e taxas emitida pela DUBANING. Este comprovativo não é uma fatura.', L, pdf.y, { width: W });
    pdf.moveDown(1);
    await qrBlock(pdf, W, verifyUrl(baseUrl, payout.receiptCode), [
        `Código de verificação: ${payout.receiptCode}`,
        `Confirme a autenticidade deste comprovativo em ${verifyUrl(baseUrl, payout.receiptCode)}`,
        'Em caso de divergência com o extracto do operador, contacte o apoio DUBANING indicando a referência acima.',
    ]);
    footer(pdf, W, `Comprovativo ${payout.reference} · ${company.name}`);
    pdf.end();
    return done;
}

// ---------- Extracto mensal ----------

const KIND = {
    sale: 'Venda', commission: 'Comissão', shipping: 'Portes', coupon: 'Cupão DUBANING', cod_collected: 'Dinheiro recebido na entrega',
    cod_remittance: 'Depósito confirmado', fee_retained: 'Portes retidos no depósito', payout: 'Levantamento', payout_fee: 'Taxa de levantamento',
    payout_reversal: 'Levantamento devolvido', payout_fee_back: 'Taxa devolvida', refund_sale: 'Reembolso ao cliente', refund_commission: 'Comissão estornada',
    refund_coupon: 'Cupão estornado', adjustment: 'Ajuste DUBANING', early_release_fee: 'Taxa de antecipação', ai_plan: 'Assistente IA',
};

async function statement({ owner, company, period, label, opening, closing, entries, totals, generatedAt }) {
    const { pdf, done, W } = start(`Extracto ${period} — ${owner.name}`);
    header(pdf, W, { company, kind: 'Extracto de conta', number: label, date: `Emitido a ${dt(generatedAt)}` });
    const half = (W - 20) / 2;
    const y = pdf.y;
    kv(pdf, L, y, half, [['Titular', owner.legalName || owner.name], ['NUIT', owner.nuit], ['Conta', `${owner.type === 'store' ? 'Loja' : 'Transportadora'} #${owner.id}`]], { labelW: 70 });
    const cards = [['Saldo inicial', opening], ['Entradas', totals.in], ['Saídas', totals.out], ['Saldo final', closing]];
    const cw = (half) / 2 - 4;
    cards.forEach(([k, v], i) => {
        const x = L + half + 20 + (i % 2) * (cw + 8);
        const yy = y + Math.floor(i / 2) * 40;
        box(pdf, x, yy, cw, 34, i === 3 ? '#FFF7ED' : '#F9FAFB');
        pdf.font('Helvetica').fontSize(7).fillColor(MUTED).text(k, x + 8, yy + 6, { width: cw - 16 });
        pdf.font('Helvetica-Bold').fontSize(10).fillColor(i === 3 ? ORANGE : INK).text(mt(v), x + 8, yy + 17, { width: cw - 16 });
    });
    pdf.y = y + 92;
    // Tabela
    const cols = [[0, 62, 'Data'], [62, 150, 'Movimento'], [212, 140, 'Descrição'], [352, 70, 'Valor'], [422, W - 422, 'Saldo']];
    const row = (cells, bold, fill) => {
        if (pdf.y > pdf.page.height - 90) { pdf.addPage(); row(cols.map((c) => c[2]), true, '#F3F4F6'); }
        const yy = pdf.y;
        if (fill) pdf.rect(L, yy - 3, W, 16).fillColor(fill).fill();
        cells.forEach((c, i) => {
            const [x, w] = cols[i];
            pdf.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7.8).fillColor(INK).text(String(c ?? ''), L + x + 3, yy, { width: w - 6, align: i >= 3 ? 'right' : 'left', lineBreak: false, ellipsis: true });
        });
        pdf.y = yy + 15;
    };
    row(cols.map((c) => c[2]), true, '#F3F4F6');
    row([day(period + '-01'), 'Saldo inicial', '', '', mt(opening)], true);
    for (const e of entries) row([day(e.createdAt), KIND[e.kind] || e.kind, e.note || (e.orderId ? `Pedido #${e.orderId}` : ''), mt(e.amount), mt(e.balance)]);
    row(['', 'Saldo final', '', '', mt(closing)], true, '#FFF7ED');
    pdf.moveDown(0.8);
    if (totals.byKind.length) {
        pdf.font('Helvetica-Bold').fontSize(9).fillColor(INK).text('Resumo por tipo de movimento', L, pdf.y);
        pdf.moveDown(0.3);
        pdf.y = kv(pdf, L, pdf.y, W / 1.6, totals.byKind.map(([k, v]) => [KIND[k] || k, mt(v)]), { labelW: 180, size: 8 });
    }
    pdf.moveDown(0.8);
    pdf.font('Helvetica').fontSize(7.5).fillColor(MUTED).text('O saldo inclui valores a libertar (retenção após a entrega) e retidos (pagamento na entrega por depositar). Este extracto é informativo e não substitui os documentos fiscais.', L, pdf.y, { width: W });
    footer(pdf, W, `Extracto ${label} · ${owner.name}`);
    pdf.end();
    return done;
}

module.exports = { contract, payoutReceipt, statement, KIND };
