// Carrinho persistido em localStorage. Cada linha é identificada por produto + variação.
const KEY = "cart";
const EVENT = "cartUpdated";

const lineKey = (item) => `${item.id}::${item.variation || ""}`;

export function getCart() {
    try {
        const items = JSON.parse(localStorage.getItem(KEY) || "[]");
        return Array.isArray(items) ? items : [];
    } catch {
        return [];
    }
}

function save(items) {
    localStorage.setItem(KEY, JSON.stringify(items));
    window.dispatchEvent(new Event(EVENT));
    return items;
}

export function addToCart(product, { variation = "", quantity = 1 } = {}) {
    const items = getCart();
    const key = lineKey({ id: product.id, variation });
    const existing = items.find((i) => lineKey(i) === key);
    const max = product.stock ?? Infinity;
    if (existing) {
        existing.quantity = Math.min(max, existing.quantity + quantity);
    } else {
        items.push({
            id: product.id,
            name: product.name,
            variation,
            price: product.finalPrice ?? product.price - (product.discount || 0),
            originalPrice: product.price,
            image: product.images?.[0] || "",
            category: product.category,
            stock: product.stock,
            storeId: product.store?.id ?? product.storeId,
            storeName: product.store?.name || "",
            quantity: Math.min(max, quantity),
        });
    }
    return save(items);
}

export function updateQuantity(item, quantity) {
    const items = getCart().map((i) =>
        lineKey(i) === lineKey(item)
            ? { ...i, quantity: Math.max(1, Math.min(i.stock ?? Infinity, quantity)) }
            : i
    );
    return save(items);
}

export function removeFromCart(item) {
    return save(getCart().filter((i) => lineKey(i) !== lineKey(item)));
}

export function clearCart() {
    return save([]);
}

export const cartCount = (items = getCart()) => items.reduce((acc, i) => acc + i.quantity, 0);
export const cartTotal = (items = getCart()) => items.reduce((acc, i) => acc + i.price * i.quantity, 0);
export { lineKey as cartLineKey, EVENT as CART_EVENT };

// Agrupa as linhas por loja (um pedido por loja no checkout)
export function groupByStore(items) {
    const groups = {};
    for (const i of items) {
        const k = i.storeId ?? "outros";
        (groups[k] ||= { storeId: i.storeId, storeName: i.storeName || "Loja", items: [] }).items.push(i);
    }
    return Object.values(groups);
}

/** Substitui o carrinho inteiro (usado na sincronização com a conta). */
export function replaceCart(items) {
    return save(Array.isArray(items) ? items : []);
}

/** Junta dois carrinhos (ex.: o do visitante com o da conta), mantendo a maior quantidade de cada linha. */
export function mergeCarts(a = [], b = []) {
    const map = new Map();
    for (const item of [...a, ...b]) {
        const key = lineKey(item);
        const prev = map.get(key);
        map.set(key, prev ? { ...prev, ...item, quantity: Math.max(prev.quantity, item.quantity) } : item);
    }
    return [...map.values()];
}
