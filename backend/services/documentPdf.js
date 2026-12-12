/** PDF A4 de um documento comercial/fiscal (pdfkit + QR de verificação). */
const fs = require('fs');
const path = require('path');
const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');
const { TYPE_LABEL } = require('./invoicing');

const ORANGE = '#F26B1D';
const INK = '#1f2937';
const MUTED = '#6b7280';
const LINE = '#e5e7eb';

// Formato fixo "12 345,67 MT" (o pt-PT do Intl não agrupa números de 4 dígitos)
const mt = (n) => {
    const [i, d] = Math.abs(Number(n) || 0).toFixed(2).split('.');
    return `${Number(n) < 0 ? '-' : ''}${i.replace(/\B(?=(\d{3})+(?!\d))/g, ' ')},${d} MT`;
};
const date = (d) => (d ? new Date(d).toLocaleDateString('pt-PT', { timeZone: 'Africa/Maputo' }) : '');

function localImage(url) {
    if (!url || !/^\/uploads\/[\w./-]+\.(png|jpe?g)$/i.test(url) || url.includes('..')) return null;
    const file = path.join(__dirname, '..', 'public', url);
    return fs.existsSync(file) ? file : null;
}

/** Devolve um Buffer com o PDF. baseUrl: origem pública para o link de verificação. */
async function render(doc, { baseUrl }) {
    const verifyUrl = `${baseUrl.replace(/\/$/, '')}/verify/${doc.verifyCode}`;
    const qr = await QRCode.toBuffer(verifyUrl, { margin: 0, width: 220, color: { dark: '#111827', light: '#ffffff' } });
    const pdf = new PDFDocument({ size: 'A4', margin: 42, info: { Title: `${TYPE_LABEL[doc.type]} ${doc.fullNumber}`, Author: doc.issuer?.name || 'DUBANING', Creator: 'DUBANING' } });
    const chunks = [];
    pdf.on('data', (c) => chunks.push(c));
    const done = new Promise((resolve) => pdf.on('end', () => resolve(Buffer.concat(chunks))));
    const W = pdf.page.width - 84;
    const L = 42;

    // Cabeçalho: emissor à esquerda, tipo/número à direita
    const logo = localImage(doc.issuer?.logoUrl);
    let y = 42;
    if (logo) { try { pdf.image(logo, L, y, { fit: [54, 54] }); } catch { /* imagem inválida: ignora */ } }
    const ix = logo ? L + 64 : L;
    pdf.fillColor(INK).font('Helvetica-Bold').fontSize(13).text(doc.issuer?.name || 'DUBANING', ix, y, { width: 260 });
    pdf.font('Helvetica').fontSize(8.5).fillColor(MUTED);
    if (doc.issuer?.tradeName && doc.issuer.tradeName !== doc.issuer.name) pdf.text(doc.issuer.tradeName, ix, pdf.y, { width: 260 });
    if (doc.issuer?.nuit) pdf.text(`NUIT ${doc.issuer.nuit}`, ix, pdf.y, { width: 260 });
    if (doc.issuer?.address) pdf.text(doc.issuer.address, ix, pdf.y, { width: 260 });
    if (doc.issuer?.phone) pdf.text(`Tel. ${doc.issuer.phone}`, ix, pdf.y, { width: 260 });
    if (doc.issuer?.vatRegimeLabel) pdf.text(doc.issuer.vatRegimeLabel, ix, pdf.y, { width: 260 });
    const leftBottom = pdf.y;

    pdf.font('Helvetica-Bold').fontSize(16).fillColor(ORANGE).text(TYPE_LABEL[doc.type].toUpperCase(), L + W - 220, y, { width: 220, align: 'right' });
    pdf.font('Helvetica-Bold').fontSize(11).fillColor(INK).text(doc.fullNumber, L + W - 220, pdf.y + 2, { width: 220, align: 'right' });
    pdf.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(`Data: ${date(doc.issuedAt)}`, L + W - 220, pdf.y + 2, { width: 220, align: 'right' });
    if (doc.validUntil) pdf.text(`${doc.type === 'PF' ? 'Pagamento até' : 'Válida até'}: ${date(doc.validUntil)}`, L + W - 220, pdf.y, { width: 220, align: 'right' });
    if (doc.status === 'cancelled') pdf.fillColor('#b91c1c').font('Helvetica-Bold').text('ANULADO', L + W - 220, pdf.y + 2, { width: 220, align: 'right' });

    y = Math.max(leftBottom, pdf.y) + 14;
    pdf.moveTo(L, y).lineTo(L + W, y).lineWidth(2).strokeColor(ORANGE).stroke();
    y += 12;

    // Cliente
    pdf.roundedRect(L, y, W, 58, 4).fillColor('#f9fafb').fill();
    pdf.fillColor(MUTED).font('Helvetica-Bold').fontSize(7.5).text('CLIENTE', L + 10, y + 8);
    pdf.fillColor(INK).font('Helvetica-Bold').fontSize(10).text(doc.customer?.name || 'Consumidor final', L + 10, y + 19, { width: W / 2 });
    pdf.font('Helvetica').fontSize(8.5).fillColor(MUTED).text(doc.customer?.nuit ? `NUIT ${doc.customer.nuit}` : 'Consumidor final', L + 10, pdf.y + 1, { width: W / 2 });
    if (doc.customer?.address) pdf.text(doc.customer.address, L + W / 2, y + 19, { width: W / 2 - 10, height: 34, ellipsis: true });
    if (doc.customer?.phone) pdf.text(`Tel. ${doc.customer.phone}`, L + W / 2, y + 42, { width: W / 2 - 10 });
    y += 72;

    // Tabela de linhas
    const cols = [
        { k: 'description', t: 'Descrição', w: W - 330, a: 'left' },
        { k: 'quantity', t: 'Qtd.', w: 40, a: 'right' },
        { k: 'unitPrice', t: 'Preço unit.', w: 80, a: 'right', f: mt },
        { k: 'discountPct', t: 'Desc.', w: 45, a: 'right', f: (v) => (v ? `${v}%` : '') },
        { k: 'taxRate', t: 'IVA', w: 40, a: 'right', f: (v) => `${v}%` },
        { k: 'total', t: 'Total', w: 125, a: 'right', f: mt },
    ];
    const row = (vals, { bold = false, color = INK } = {}) => {
        let x = L;
        const h = Math.max(...cols.map((c) => pdf.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).heightOfString(String(vals[c.k] ?? ''), { width: c.w - 8 })));
        if (y + h + 8 > pdf.page.height - 150) { pdf.addPage(); y = 42; }
        for (const c of cols) {
            pdf.fillColor(color).font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8.5).text(String(vals[c.k] ?? ''), x + 4, y + 4, { width: c.w - 8, align: c.a });
            x += c.w;
        }
        y += h + 8;
        pdf.moveTo(L, y).lineTo(L + W, y).lineWidth(0.5).strokeColor(LINE).stroke();
    };
    pdf.rect(L, y, W, 18).fillColor('#111827').fill();
    let hx = L;
    for (const c of cols) { pdf.fillColor('#fff').font('Helvetica-Bold').fontSize(8).text(c.t, hx + 4, y + 5, { width: c.w - 8, align: c.a }); hx += c.w; }
    y += 18;
    for (const l of doc.lines || []) row(Object.fromEntries(cols.map((c) => [c.k, c.f ? c.f(l[c.k]) : l[c.k]])));

    // Resumo de IVA + totais
    y += 12;
    if (y > pdf.page.height - 220) { pdf.addPage(); y = 42; }
    const ty = y;
    pdf.fillColor(MUTED).font('Helvetica-Bold').fontSize(7.5).text('RESUMO DE IMPOSTO', L, y);
    y += 12;
    for (const t of doc.taxBreakdown || []) {
        pdf.font('Helvetica').fontSize(8.5).fillColor(INK).text(`IVA ${t.rate}%   Incidência ${mt(t.base)}   Imposto ${mt(t.tax)}`, L, y, { width: 280 });
        y += 12;
    }
    if (doc.issuer?.exemptionReason && !doc.taxTotal) { pdf.fillColor(MUTED).fontSize(8).text(`Sem IVA: ${doc.issuer.exemptionReason}.`, L, y, { width: 280 }); y = pdf.y + 4; }
    if (doc.paymentMethod) { pdf.fillColor(MUTED).fontSize(8.5).text(`Pagamento: ${doc.paymentMethod}`, L, y + 4, { width: 280 }); y = pdf.y; }

    const tx = L + W - 200;
    let yy = ty;
    const tot = (label, value, strong) => {
        pdf.font(strong ? 'Helvetica-Bold' : 'Helvetica').fontSize(strong ? 11 : 9).fillColor(strong ? INK : MUTED).text(label, tx, yy, { width: 100 });
        pdf.text(mt(value), tx + 100, yy, { width: 100, align: 'right' });
        yy += strong ? 18 : 14;
    };
    tot('Total sem IVA', doc.netTotal);
    tot('IVA', doc.taxTotal);
    pdf.moveTo(tx, yy).lineTo(tx + 200, yy).lineWidth(1).strokeColor(INK).stroke();
    yy += 6;
    tot('TOTAL', doc.total, true);
    y = Math.max(y, yy) + 14;

    if (doc.notes) { pdf.fillColor(MUTED).font('Helvetica').fontSize(8.5).text(doc.notes, L, y, { width: W }); y = pdf.y + 8; }
    if (doc.issuer?.footer) { pdf.fillColor(MUTED).fontSize(8.5).text(doc.issuer.footer, L, y, { width: W }); y = pdf.y + 8; }

    // Rodapé: QR de verificação + integridade
    const fy = pdf.page.height - 120;
    pdf.image(qr, L, fy, { width: 70 });
    pdf.fillColor(INK).font('Helvetica-Bold').fontSize(8.5).text('Verifique a autenticidade', L + 82, fy + 6);
    pdf.font('Helvetica').fontSize(8).fillColor(MUTED)
        .text(verifyUrl, L + 82, pdf.y + 2, { width: W - 82, link: verifyUrl })
        .text(`Código ${doc.verifyCode} · ${doc.hash.slice(0, 4).toUpperCase()}-Processado por computador (DUBANING)`, L + 82, pdf.y + 2, { width: W - 82 })
        .text(doc.type === 'QT' || doc.type === 'PF' ? 'Este documento não serve de fatura.' : (doc.issuerType === 'platform' ? 'Documento emitido pela DUBANING.' : 'Documento emitido pela plataforma DUBANING em nome do vendedor.'), L + 82, pdf.y + 2, { width: W - 82 });
    pdf.end();
    return done;
}

module.exports = { render };
