import { http } from "./api";

// Cache em memória dos ids guardados (evita um pedido por cartão)
let cache = null;

export function getWishlistIds() {
    if (!cache) {
        cache = http.get("/account/wishlist/ids").then((ids) => new Set(ids)).catch(() => {
            cache = null;
            return new Set();
        });
    }
    return cache;
}

export function setWishlisted(id, saved) {
    if (!cache) return;
    cache = cache.then((set) => {
        const next = new Set(set);
        saved ? next.add(Number(id)) : next.delete(Number(id));
        return next;
    });
}

if (typeof window !== "undefined") {
    window.addEventListener("wishlist:changed", () => { cache = null; });
}
