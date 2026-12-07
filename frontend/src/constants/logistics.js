// Valores iniciais do formulário de transportadora (painel admin)
export const EMPTY_CARRIER = {
    name: "", type: "motoboy", description: "", phone: "", provinces: [], cashOnDelivery: true, isActive: true,
    rates: { city: { fee: 150, minDays: 0, maxDays: 1 }, province: { fee: 250, minDays: 1, maxDays: 2 }, national: null },
    address: "", city: "", province: "Maputo Cidade", lat: null, lng: null, openingHours: "",
};
