// Catálogo canónico — manter em sincronia com backend/config/catalog.js
export const CATEGORIES = [
    { slug: "eletronica", name: "Eletrónica", icon: "bi-tv", color: "#2563EB" },
    { slug: "telemoveis", name: "Telemóveis & Acessórios", icon: "bi-phone", color: "#7C3AED" },
    { slug: "moda-feminina", name: "Moda Feminina", icon: "bi-handbag", color: "#DB2777" },
    { slug: "moda-masculina", name: "Moda Masculina", icon: "bi-person-standing", color: "#0F766E" },
    { slug: "capulanas-artesanato", name: "Capulanas & Artesanato", icon: "bi-palette", color: "#EA580C" },
    { slug: "casa-cozinha", name: "Casa & Cozinha", icon: "bi-house-heart", color: "#B45309" },
    { slug: "beleza-saude", name: "Beleza & Saúde", icon: "bi-heart-pulse", color: "#E11D48" },
    { slug: "bebes-criancas", name: "Bebés & Crianças", icon: "bi-balloon", color: "#0891B2" },
    { slug: "agro-alimentos", name: "Agricultura & Alimentos", icon: "bi-basket", color: "#16A34A" },
    { slug: "desporto-lazer", name: "Desporto & Lazer", icon: "bi-dribbble", color: "#CA8A04" },
    { slug: "automoveis", name: "Automóveis & Peças", icon: "bi-car-front", color: "#475569" },
    { slug: "ferramentas", name: "Ferramentas & Construção", icon: "bi-tools", color: "#9A3412" },
];

export const PROVINCES = [
    "Maputo Cidade", "Maputo Província", "Gaza", "Inhambane", "Sofala",
    "Manica", "Tete", "Zambézia", "Nampula", "Cabo Delgado", "Niassa",
];

export const SORT_OPTIONS = [
    { value: "relevance", label: "Mais relevantes" },
    { value: "best_selling", label: "Mais vendidos" },
    { value: "newest", label: "Novidades" },
    { value: "price_asc", label: "Preço: menor → maior" },
    { value: "price_desc", label: "Preço: maior → menor" },
    { value: "discount", label: "Maior desconto" },
    { value: "rating", label: "Melhor avaliados" },
];

export const PLACEHOLDER_IMG =
    "data:image/svg+xml;utf8," +
    encodeURIComponent(
        '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400"><rect width="400" height="400" fill="#FFF7ED"/><path d="M150 170h100v80H150z" fill="none" stroke="#FDBA74" stroke-width="8"/><circle cx="180" cy="195" r="10" fill="#FDBA74"/><path d="m155 245 35-35 25 25 15-15 20 25" fill="none" stroke="#FDBA74" stroke-width="8"/></svg>'
    );

export const categoryBySlug = (slug) => CATEGORIES.find((c) => c.slug === slug);
export const categoryByName = (name) => CATEGORIES.find((c) => c.name === name);

// Coordenadas aproximadas das principais cidades (sincronizado com backend/config/catalog.js)
export const CITY_COORDS = {
    Maputo: [-25.9692, 32.5732], Matola: [-25.9622, 32.4589], Boane: [-26.045, 32.327],
    Marracuene: [-25.738, 32.675], "Xai-Xai": [-25.0519, 33.6442], "Chókwè": [-24.5333, 32.9833],
    Inhambane: [-23.865, 35.3833], Maxixe: [-23.8597, 35.3472], Vilankulo: [-21.995, 35.316],
    Beira: [-19.8436, 34.8389], Dondo: [-19.6094, 34.7431], Chimoio: [-19.1164, 33.4833],
    Tete: [-16.1564, 33.5867], Moatize: [-16.1167, 33.7333], Quelimane: [-17.8786, 36.8883],
    Mocuba: [-16.8392, 36.9856], Nampula: [-15.1165, 39.2666], Nacala: [-14.5626, 40.6854],
    "Ilha de Moçambique": [-15.0342, 40.7358], Pemba: [-12.974, 40.5178], Lichinga: [-13.3128, 35.2406],
    Cuamba: [-14.8031, 36.5372],
};

// Cidades sugeridas por província (o utilizador pode escrever outra)
export const PROVINCE_CITIES = {
    "Maputo Cidade": ["Maputo"],
    "Maputo Província": ["Matola", "Boane", "Marracuene", "Namaacha", "Manhiça"],
    Gaza: ["Xai-Xai", "Chókwè", "Chibuto", "Macia"],
    Inhambane: ["Inhambane", "Maxixe", "Vilankulo"],
    Sofala: ["Beira", "Dondo", "Nhamatanda"],
    Manica: ["Chimoio", "Manica", "Gondola"],
    Tete: ["Tete", "Moatize"],
    "Zambézia": ["Quelimane", "Mocuba", "Gurué"],
    Nampula: ["Nampula", "Nacala", "Ilha de Moçambique", "Angoche"],
    "Cabo Delgado": ["Pemba", "Montepuez"],
    Niassa: ["Lichinga", "Cuamba"],
};

const PROVINCE_CAPITAL = {
    "Maputo Cidade": "Maputo", "Maputo Província": "Matola", Gaza: "Xai-Xai", Inhambane: "Inhambane",
    Sofala: "Beira", Manica: "Chimoio", Tete: "Tete", "Zambézia": "Quelimane", Nampula: "Nampula",
    "Cabo Delgado": "Pemba", Niassa: "Lichinga",
};

export const MOZ_CENTER = [-18.6657, 35.5296];

export function cityCoords(city, province) {
    const key = Object.keys(CITY_COORDS).find((c) => c.toLowerCase() === String(city || "").trim().toLowerCase());
    if (key) return CITY_COORDS[key];
    return CITY_COORDS[PROVINCE_CAPITAL[province]] || null;
}
