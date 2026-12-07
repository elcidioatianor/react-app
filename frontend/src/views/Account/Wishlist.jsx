import { Link } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { http } from "../../services/api";
import { ProductCard } from "../../components/ProductCard";
import { addToCart } from "../../services/cart";
import { useNotification } from "../../contexts/NotificationContext";

export function AccountWishlist() {
    const { data, loading, setData } = useLoader("/account/wishlist");
    const { addNotification } = useNotification();

    const remove = async (id) => {
        await http.post(`/account/wishlist/${id}`).catch(() => {});
        setData((list) => list.filter((p) => p.id !== id));
        window.dispatchEvent(new Event("wishlist:changed"));
    };

    return (
        <div>
            <div className="dz-page-head"><div><h1>Favoritos</h1><p>Produtos que guardou para mais tarde.</p></div></div>
            {loading && !data ? (
                <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>
            ) : !data?.length ? (
                <div className="dz-section dz-empty"><i className="bi bi-heart"></i>Ainda não guardou nenhum produto. Toque no <i className="bi bi-heart d-inline fs-6"></i> de um produto para o guardar.<div className="mt-3"><Link to="/" className="btn btn-dz px-4">Explorar produtos</Link></div></div>
            ) : (
                <div className="dz-grid dz-grid--4">
                    {data.map((p) => (
                        <div key={p.id} className="d-flex flex-column">
                            <ProductCard product={p} />
                            <div className="d-flex gap-1 mt-1">
                                <button className="btn btn-sm btn-dz flex-fill" disabled={!p.stock} onClick={() => { addToCart(p, {}); addNotification("Adicionado ao carrinho", "success"); }}>
                                    <i className="bi bi-cart-plus"></i> Carrinho
                                </button>
                                <button className="btn btn-sm btn-light" onClick={() => remove(p.id)} aria-label={`Remover ${p.name} dos favoritos`}><i className="bi bi-trash"></i></button>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default AccountWishlist;
