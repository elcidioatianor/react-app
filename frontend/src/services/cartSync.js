import { http } from "./api";
import { getCart, replaceCart, mergeCarts, clearCart, CART_EVENT } from "./cart";

/**
 * O carrinho pertence à conta: fica guardado no servidor e é reposto noutro dispositivo.
 * - Ao iniciar sessão: junta o carrinho do visitante com o da conta.
 * - Enquanto a sessão está aberta: cada alteração é enviada (com atraso de 800 ms).
 * - Ao terminar sessão: o carrinho é apagado deste dispositivo (telemóveis partilhados).
 */
let timer = null;
let listener = null;

function push() {
    clearTimeout(timer);
    timer = setTimeout(() => http.put("/account/cart", { items: getCart() }).catch(() => {}), 800);
}

export async function startCartSync() {
    stopCartSync();
    try {
        const { items: server } = await http.get("/account/cart");
        const local = getCart();
        const merged = mergeCarts(server || [], local);
        replaceCart(merged);
        if (local.length) await http.put("/account/cart", { items: merged });
    } catch {
        // sem ligação: continua com o carrinho local
    }
    listener = push;
    window.addEventListener(CART_EVENT, listener);
}

export function stopCartSync({ clear = false } = {}) {
    clearTimeout(timer);
    if (listener) window.removeEventListener(CART_EVENT, listener);
    listener = null;
    if (clear) clearCart();
}
