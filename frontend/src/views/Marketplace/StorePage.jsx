import { ReportButton } from "../../components/ReportButton";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useAuthContext } from "../../contexts/AuthContext";
import { ProductGrid } from "../../components/ProductCard";
import { StarRating } from "../../components/StarRating";
import { PLACEHOLDER_IMG, SORT_OPTIONS } from "../../constants/catalog";

export function StorePage() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { isAuthenticated, user } = useAuthContext();
    const api = useApi({ autoCancel: false });
    const [store, setStore] = useState(null);
    const [status, setStatus] = useState("loading");
    const [tab, setTab] = useState("products");
    const [sort, setSort] = useState("best_selling");
    const [q, setQ] = useState("");
    const [products, setProducts] = useState({ items: [], page: 1, pages: 1 });
    const [loadingProducts, setLoadingProducts] = useState(true);
    const [reviews, setReviews] = useState([]);

    useEffect(() => {
        setStatus("loading");
        api.get(`/stores/${id}`)
            .then((res) => { setStore(res.data); setStatus("ok"); })
            .catch((err) => setStatus(err?.status === 404 ? "notfound" : "error"));
        api.get(`/stores/${id}/reviews`).then((res) => setReviews(res?.data || [])).catch(() => {});
    }, [id]);

    const loadProducts = (page = 1, search = q) => {
        setLoadingProducts(true);
        const params = new URLSearchParams({ storeId: id, sort, page, limit: 20 });
        if (search) params.set("q", search);
        api.get(`/products?${params}`)
            .then((res) => setProducts((prev) => (page > 1 ? { ...res.data, items: [...prev.items, ...res.data.items] } : res.data)))
            .finally(() => setLoadingProducts(false));
    };

    useEffect(() => { loadProducts(1); }, [id, sort]);

    if (status === "loading") return <div className="container py-4"><div className="dz-skeleton" style={{ height: 260 }} /></div>;
    if (status !== "ok") {
        return (
            <div className="container py-5">
                <div className="dz-section text-center py-5">
                    <i className="bi bi-shop display-4 text-muted"></i>
                    <h1 className="h4 mt-3">Loja não encontrada</h1>
                    <Link to="/stores" className="btn btn-dz px-4 mt-2">Ver todas as lojas</Link>
                </div>
            </div>
        );
    }

    const since = new Date(store.createdAt).toLocaleDateString("pt-MZ", { month: "long", year: "numeric" });
    const isOwner = user && user.id === store.ownerId;

    return (
        <div className="container py-3">
            <div className="dz-store-banner" />
            <div className="dz-store-head mb-3">
                <div className="d-flex flex-wrap align-items-end gap-3">
                    <img src={store.logoUrl || PLACEHOLDER_IMG} alt="" className="dz-avatar" onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMG)} />
                    <div className="flex-grow-1 pt-2">
                        <div className="d-flex align-items-center gap-2 flex-wrap">
                            <h1 className="h4 fw-bold mb-0">{store.name}</h1>
                            {store.verified && <span className="dz-tag dz-tag--verified"><i className="bi bi-patch-check-fill"></i> Loja verificada</span>}
                            {store.type === "pme" && <span className="dz-tag" style={{ background: "#E0E7FF", color: "#3730A3" }}>Empresa</span>}
                        </div>
                        <div className="small text-muted"><i className="bi bi-geo-alt"></i> {store.city}, {store.province} · {store.category} · Na DUBANING desde {since} · <ReportButton targetType="store" targetId={store.id} className="btn btn-link btn-sm text-muted p-0 align-baseline" /></div>
                    </div>
                    <div className="d-flex gap-2">
                        {isOwner ? (
                            <Link to="/seller/settings" className="btn btn-dz-outline btn-sm px-3"><i className="bi bi-pencil me-1"></i>Editar loja</Link>
                        ) : (
                            <button className="btn btn-dz btn-sm px-3" onClick={() => (isAuthenticated ? navigate(`/chat/${store.ownerId}`) : navigate("/login"))}>
                                <i className="bi bi-chat-dots me-1"></i>Contactar
                            </button>
                        )}
                    </div>
                </div>
                <div className="d-flex gap-4 mt-3 flex-wrap">
                    <div className="dz-stat"><strong>{store.rating ? store.rating.toFixed(1) : "—"}</strong><span>Avaliação ({store.reviewCount})</span></div>
                    <div className="dz-stat"><strong>{store.productCount}</strong><span>Produtos</span></div>
                    <div className="dz-stat"><strong>{store.orderCount}</strong><span>Pedidos</span></div>
                </div>
                {store.description && <p className="small mt-3 mb-0" style={{ color: "var(--dz-ink-2)" }}>{store.description}</p>}
            </div>

            <div className="dz-section mb-3 py-2">
                <div className="d-flex flex-wrap align-items-center gap-2">
                    <button className={`dz-pill-btn ${tab === "products" ? "active" : ""}`} onClick={() => setTab("products")}>Produtos</button>
                    <button className={`dz-pill-btn ${tab === "reviews" ? "active" : ""}`} onClick={() => setTab("reviews")}>Avaliações ({reviews.length})</button>
                    {tab === "products" && (
                        <div className="ms-auto d-flex gap-2">
                            <form onSubmit={(e) => { e.preventDefault(); loadProducts(1); }} className="d-flex">
                                <input className="form-control form-control-sm" placeholder="Pesquisar nesta loja" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Pesquisar nesta loja" />
                            </form>
                            <select className="form-select form-select-sm" style={{ width: "auto" }} value={sort} onChange={(e) => setSort(e.target.value)} aria-label="Ordenar">
                                {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                            </select>
                        </div>
                    )}
                </div>
            </div>

            {tab === "products" ? (
                <>
                    <ProductGrid products={products.items} loading={loadingProducts} />
                    {!loadingProducts && products.items.length === 0 && <div className="dz-section text-center text-muted py-5">Nenhum produto encontrado.</div>}
                    {products.page < products.pages && (
                        <div className="text-center mt-4">
                            <button className="btn btn-dz-outline px-5" onClick={() => loadProducts(products.page + 1)} disabled={loadingProducts}>Ver mais</button>
                        </div>
                    )}
                </>
            ) : (
                <div className="dz-section">
                    {reviews.length === 0 ? <p className="text-muted mb-0">Esta loja ainda não tem avaliações.</p> : reviews.map((r) => (
                        <div key={r.id} className="border-bottom py-3">
                            <div className="d-flex justify-content-between">
                                <strong className="small">{r.user?.name || "Comprador"}</strong>
                                <small className="text-muted">{new Date(r.createdAt).toLocaleDateString("pt-MZ")}</small>
                            </div>
                            <StarRating rating={r.rating} size={13} />
                            {r.product && <div className="small"><Link to={`/product/${r.product.id}`} className="text-secondary">{r.product.name}</Link></div>}
                            {r.comment && <p className="small mb-0 mt-1">{r.comment}</p>}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default StorePage;
