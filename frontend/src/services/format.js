/**
 * Utilitários de Formatação para Moçambique (DUBANING)
 */

/**
 * Formata um valor numérico para Metical (MT)
 * Exemplo: 1500 -> "1.500 MT" ou "1.500,00 MT"
 * @param {number} value - O valor a ser formatado
 * @param {boolean} includeDecimals - Se deve incluir centavos (,00)
 * @returns {string} O valor formatado
 */
export function formatCurrency(value, includeDecimals = false) {
    if (value === null || value === undefined || isNaN(value)) {
        return "0 MT";
    }

    const options = {
        style: 'decimal',
        minimumFractionDigits: includeDecimals ? 2 : 0,
        maximumFractionDigits: includeDecimals ? 2 : 0,
    };

    const formattedNumber = new Intl.NumberFormat('pt-MZ', options).format(value);
    return `${formattedNumber} MT`;
}

/**
 * Formata um número de telefone no padrão de Moçambique: +258 XX XXX XXXX
 * Aceita números com ou sem o DDI (+258)
 * @param {string} phone - O número de telefone bruto
 * @returns {string} O número formatado ou a string original se inválido
 */
export function formatPhone(phone) {
    if (!phone) return "";

    // Remover todos os caracteres não numéricos
    let cleaned = phone.replace(/\D/g, "");

    // Se começar com 258, remover para tratar o número base de 9 dígitos
    if (cleaned.startsWith("258") && cleaned.length > 9) {
        cleaned = cleaned.substring(3);
    }

    // Validar se tem o tamanho correto (9 dígitos para números de Moçambique)
    if (cleaned.length === 9) {
        const ddd = cleaned.substring(0, 2); // ex: 84, 85, 86, 87, 82
        const group1 = cleaned.substring(2, 5);
        const group2 = cleaned.substring(5, 9);
        return `+258 ${ddd} ${group1} ${group2}`;
    }

    return phone;
}

/**
 * Formata o NUIT (Número Único de Identificação Tributária) de 9 dígitos: XXX XXX XXX
 * @param {string} nuit - O NUIT bruto
 * @returns {string} O NUIT formatado
 */
export function formatNUIT(nuit) {
    if (!nuit) return "";

    let cleaned = nuit.replace(/\D/g, "");

    if (cleaned.length === 9) {
        return `${cleaned.substring(0, 3)} ${cleaned.substring(3, 6)} ${cleaned.substring(6, 9)}`;
    }

    return nuit;
}

/**
 * Validador de operadoras de telefonia móvel de Moçambique
 * @param {string} phone - O número bruto ou formatado
 * @returns {string|null} O nome da operadora (Vodacom, Movitel, Tmcel) ou null
 */
export function getCarrier(phone) {
    if (!phone) return null;

    let cleaned = phone.replace(/\D/g, "");

    if (cleaned.startsWith("258") && cleaned.length > 9) {
        cleaned = cleaned.substring(3);
    }

    if (cleaned.length !== 9) return null;

    const prefix = cleaned.substring(0, 2);

    if (["84", "85"].includes(prefix)) {
        return "Vodacom (M-Pesa)";
    } else if (["86", "87", "88"].includes(prefix)) {
        return "Movitel (e-Mola)";
    } else if (["82", "83"].includes(prefix)) {
        return "Tmcel (mKesh)";
    }

    return null;
}
