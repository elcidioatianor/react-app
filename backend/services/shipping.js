const { Op } = require('sequelize');
const { Carrier } = require('../database/models');

// Maputo Cidade e Maputo Província funcionam como uma única área metropolitana para entregas
const METRO = { 'Maputo Cidade': 'maputo', 'Maputo Província': 'maputo' };
const sameArea = (a, b) => (METRO[a] || a) === (METRO[b] || b);
const norm = (s) => String(s || '').trim().toLowerCase();

/** Escalão de distância entre a loja e o destino. */
function tierFor(origin, dest) {
    if (norm(origin.city) && norm(origin.city) === norm(dest.city)) return 'city';
    if (sameArea(origin.province, dest.province)) return 'province';
    return 'national';
}

function covers(carrier, province) {
    return !carrier.provinces || carrier.provinces.length === 0 || carrier.provinces.includes(province);
}

function addBusinessDays(date, days) {
    const d = new Date(date);
    let added = 0;
    while (added < days) {
        d.setDate(d.getDate() + 1);
        if (d.getDay() !== 0) added++; // Domingo não conta
    }
    return d;
}

function etaLabel(min, max) {
    if (max === 0) return 'Hoje';
    if (min === 0 && max === 1) return 'Hoje ou amanhã';
    if (min === max) return `${min} dia${min > 1 ? 's' : ''} útil${min > 1 ? 'eis' : ''}`;
    return `${min}–${max} dias úteis`;
}

/**
 * Opções de entrega de uma loja para um destino.
 * Devolve [{ carrierId, name, type, fee, minDays, maxDays, eta, estimatedDelivery, address? }]
 */
async function quoteForStore(store, dest, carriers) {
    carriers = carriers || await Carrier.findAll({ where: { isActive: true, status: 'active' } });
    const options = [];
    for (const c of carriers) {
        if (!c.isActive || (c.status && c.status !== 'active')) continue;
        let tier, rate;
        if (c.type === 'pickup') {
            // Ponto de recolha: só aparece se estiver na mesma área do comprador
            if (!sameArea(c.province, dest.province)) continue;
            tier = tierFor(store, { city: c.city, province: c.province });
        } else {
            if (!covers(c, dest.province) || !covers(c, store.province)) continue;
            tier = tierFor(store, dest);
        }
        rate = c.rates?.[tier];
        if (!rate || rate.fee == null) continue;
        options.push({
            carrierId: c.id,
            name: c.name,
            type: c.type,
            description: c.description,
            fee: Number(rate.fee),
            tier,
            minDays: rate.minDays ?? 1,
            maxDays: rate.maxDays ?? 3,
            eta: etaLabel(rate.minDays ?? 1, rate.maxDays ?? 3),
            estimatedDelivery: addBusinessDays(new Date(), rate.maxDays ?? 3),
            cashOnDelivery: c.cashOnDelivery,
            ...(c.type === 'pickup' ? { address: c.address, city: c.city, openingHours: c.openingHours, lat: c.lat, lng: c.lng } : {}),
        });
    }
    return options.sort((a, b) => a.fee - b.fee || a.maxDays - b.maxDays);
}

function generateTrackingCode() {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let s = '';
    for (let i = 0; i < 8; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
    return `DZ${s}MZ`;
}

function generateDeliveryCode() {
    return String(Math.floor(1000 + Math.random() * 9000));
}

module.exports = { quoteForStore, tierFor, etaLabel, addBusinessDays, generateTrackingCode, generateDeliveryCode, Op };
