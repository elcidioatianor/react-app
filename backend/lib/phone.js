// Normalização de números de telefone moçambicanos (9 dígitos: 8X XXX XXXX)
function normalizePhone(value) {
    let digits = String(value || '').replace(/\D/g, '');
    if (digits.startsWith('258') && digits.length > 9) digits = digits.slice(3);
    return digits;
}

function isValidMzPhone(value) {
    return /^8[2-7]\d{7}$/.test(normalizePhone(value));
}

// Variantes já presentes na base de dados (contas antigas guardaram o formato "+258 84 123 4567")
function phoneVariants(value) {
    const d = normalizePhone(value);
    if (d.length !== 9) return [String(value || '').trim()];
    return [d, `+258 ${d.slice(0, 2)} ${d.slice(2, 5)} ${d.slice(5)}`, `+258${d}`, `258${d}`];
}

function maskPhone(value) {
    const d = normalizePhone(value);
    return d.length === 9 ? `+258 ${d.slice(0, 2)} *** ${d.slice(6)}` : '***';
}

function maskEmail(email) {
    if (!email) return '';
    const [user, domain] = email.split('@');
    return `${user.slice(0, 2)}${'*'.repeat(Math.max(1, user.length - 2))}@${domain}`;
}

module.exports = { normalizePhone, isValidMzPhone, phoneVariants, maskPhone, maskEmail };
