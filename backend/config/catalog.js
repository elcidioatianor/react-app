// Catálogo canónico da DUBANING — manter em sincronia com frontend/src/constants/catalog.js
const CATEGORIES = [
    { slug: 'eletronica', name: 'Eletrónica' },
    { slug: 'telemoveis', name: 'Telemóveis & Acessórios' },
    { slug: 'moda-feminina', name: 'Moda Feminina' },
    { slug: 'moda-masculina', name: 'Moda Masculina' },
    { slug: 'capulanas-artesanato', name: 'Capulanas & Artesanato' },
    { slug: 'casa-cozinha', name: 'Casa & Cozinha' },
    { slug: 'beleza-saude', name: 'Beleza & Saúde' },
    { slug: 'bebes-criancas', name: 'Bebés & Crianças' },
    { slug: 'agro-alimentos', name: 'Agricultura & Alimentos' },
    { slug: 'desporto-lazer', name: 'Desporto & Lazer' },
    { slug: 'automoveis', name: 'Automóveis & Peças' },
    { slug: 'ferramentas', name: 'Ferramentas & Construção' },
];

const PROVINCES = [
    'Maputo Cidade', 'Maputo Província', 'Gaza', 'Inhambane', 'Sofala',
    'Manica', 'Tete', 'Zambézia', 'Nampula', 'Cabo Delgado', 'Niassa',
];

// Coordenadas aproximadas (centro) das principais cidades — usadas como fallback no mapa
const CITY_COORDS = {
    'Maputo': [-25.9692, 32.5732], 'Matola': [-25.9622, 32.4589], 'Boane': [-26.0450, 32.3270],
    'Marracuene': [-25.7380, 32.6750], 'Xai-Xai': [-25.0519, 33.6442], 'Chókwè': [-24.5333, 32.9833],
    'Inhambane': [-23.8650, 35.3833], 'Maxixe': [-23.8597, 35.3472], 'Vilankulo': [-21.9950, 35.3160],
    'Beira': [-19.8436, 34.8389], 'Dondo': [-19.6094, 34.7431], 'Chimoio': [-19.1164, 33.4833],
    'Tete': [-16.1564, 33.5867], 'Moatize': [-16.1167, 33.7333], 'Quelimane': [-17.8786, 36.8883],
    'Mocuba': [-16.8392, 36.9856], 'Nampula': [-15.1165, 39.2666], 'Nacala': [-14.5626, 40.6854],
    'Ilha de Moçambique': [-15.0342, 40.7358], 'Pemba': [-12.9740, 40.5178], 'Lichinga': [-13.3128, 35.2406],
    'Cuamba': [-14.8031, 36.5372],
};

// Capital de cada província (para centrar o mapa quando a cidade é desconhecida)
const PROVINCE_CAPITAL = {
    'Maputo Cidade': 'Maputo', 'Maputo Província': 'Matola', 'Gaza': 'Xai-Xai', 'Inhambane': 'Inhambane',
    'Sofala': 'Beira', 'Manica': 'Chimoio', 'Tete': 'Tete', 'Zambézia': 'Quelimane', 'Nampula': 'Nampula',
    'Cabo Delgado': 'Pemba', 'Niassa': 'Lichinga',
};

function cityCoords(city, province) {
    const key = Object.keys(CITY_COORDS).find(c => c.toLowerCase() === String(city || '').trim().toLowerCase());
    if (key) return CITY_COORDS[key];
    const cap = PROVINCE_CAPITAL[province];
    return cap ? CITY_COORDS[cap] : null;
}

// Aceita slug ou nome e devolve o nome canónico (ou o valor original)
function resolveCategory(value) {
    if (!value) return null;
    const v = String(value).toLowerCase();
    const found = CATEGORIES.find(c => c.slug === v || c.name.toLowerCase() === v);
    return found ? found.name : value;
}

module.exports = { CATEGORIES, PROVINCES, CITY_COORDS, PROVINCE_CAPITAL, cityCoords, resolveCategory };
