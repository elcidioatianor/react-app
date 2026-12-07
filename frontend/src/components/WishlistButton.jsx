import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { useAuthContext } from "../contexts/AuthContext";
import { http } from "../services/api";
import { getWishlistIds, setWishlisted } from "../services/wishlist";

/** Coração para guardar um produto nos favoritos. */
export function WishlistButton({ productId, className = "btn btn-light btn-lg", withLabel = false }) {
    const { isAuthenticated } = useAuthContext();
    const navigate = useNavigate();
    const location = useLocation();
    const [saved, setSaved] = useState(false);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        if (!isAuthenticated) return;
        let alive = true;
        getWishlistIds().then((ids) => alive && setSaved(ids.has(Number(productId))));
        return () => { alive = false; };
    }, [isAuthenticated, productId]);

    const toggle = async () => {
        if (!isAuthenticated) return navigate("/login", { state: { from: location, message: "Entre para guardar favoritos." } });
        setBusy(true);
        try {
            const res = await http.post(`/account/wishlist/${productId}`);
            setSaved(res.saved);
            setWishlisted(productId, res.saved);
        } finally {
            setBusy(false);
        }
    };

    return (
        <button type="button" className={className} onClick={toggle} disabled={busy} aria-pressed={saved} aria-label={saved ? "Remover dos favoritos" : "Guardar nos favoritos"} title={saved ? "Nos favoritos" : "Guardar nos favoritos"}>
            <i className={`bi ${saved ? "bi-heart-fill text-danger" : "bi-heart"}`}></i>
            {withLabel && <span className="ms-2">{saved ? "Guardado" : "Favorito"}</span>}
        </button>
    );
}

export default WishlistButton;
