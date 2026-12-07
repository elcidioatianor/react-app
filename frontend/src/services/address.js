import { getCarrier } from "./format";

export const EMPTY_ADDRESS = { label: "Casa", recipientName: "", phone: "", province: "Maputo Cidade", city: "Maputo", neighborhood: "", street: "", reference: "", lat: null, lng: null, isDefault: false };

export function validateAddress(a) {
    const e = {};
    if (!a.recipientName || a.recipientName.trim().length < 2) e.recipientName = "Indique o nome de quem recebe";
    if (!getCarrier(a.phone)) e.phone = "Telemóvel inválido";
    if (!a.city) e.city = "Indique a cidade";
    if (!a.neighborhood && !a.street) e.neighborhood = "Indique o bairro ou a rua";
    return e;
}

export const formatAddress = (a) => [a.street, a.neighborhood, a.city, a.province].filter(Boolean).join(", ");
