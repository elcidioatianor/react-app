import { useEffect, useState } from "react";
import { getCart, CART_EVENT } from "../services/cart";

// Estado do carrinho sincronizado entre componentes e separadores do browser
export function useCart() {
    const [items, setItems] = useState(getCart);
    useEffect(() => {
        const sync = () => setItems(getCart());
        window.addEventListener(CART_EVENT, sync);
        window.addEventListener("storage", sync);
        return () => {
            window.removeEventListener(CART_EVENT, sync);
            window.removeEventListener("storage", sync);
        };
    }, []);
    return items;
}
