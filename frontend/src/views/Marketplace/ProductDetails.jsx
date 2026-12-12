import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useApi } from "../../hooks/useApi";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuthContext } from "../../contexts/AuthContext";
import { formatCurrency } from "../../services/format";
import { addToCart } from "../../services/cart";
import { QuoteRequestModal } from "../../components/QuoteRequestModal";
import { StoreAssistantButton } from "../../components/AssistantWidget";
import { StarRating } from "../../components/StarRating";
import { ProductCard } from "../../components/ProductCard";
import { WishlistButton } from "../../components/WishlistButton";
import { ReportButton } from "../../components/ReportButton";
import { ShippingEstimate } from "../../components/ShippingEstimate";
import { discountPercent, finalPrice, formatSold } from "../../services/product";
import { PLACEHOLDER_IMG, categoryByName } from "../../constants/catalog";

function ReviewSummary({ reviews }) {
    const total = reviews.length;
    const avg = total ? reviews.reduce((a, r) => a + r.rating, 0) / total : 0;
    return (
        <div className="d-flex gap-4 align-items-center flex-wrap">
            <div className="text-center">
                <div className="display-5 fw-bold" style={{ fontFamily: "Rubik" }}>{total ? avg.toFixed(1) : "—"}</div>
                <StarRating rating={Math.round(avg)} size={16} />
                <div className="small text-muted">{total} avaliaç{total === 1 ? "ão" : "ões"}</div>
            </div>
            <div className="flex-grow-1" style={{ minWidth: 200 }}>
                {[5, 4, 3, 2, 1].map((n) => {
                    const count = reviews.filter((r) => r.rating === n).length;
                    return (
                        <div key={n} className="d-flex align-items-center gap-2 small">
                            <span style={{ width: 12 }}>{n}</span>
                            <i className="bi bi-star-fill text-warning" style={{ fontSize: ".7rem" }}></i>
                            <div className="flex-grow-1 bg-light rounded-pill" style={{ height: 6 }}>
                                <div className="rounded-pill" style={{ height: 6, width: `${total ? (count / total) * 100 : 0}%`, background: "#F59E0B" }} />
                            </div>
                            <span className="text-muted" style={{ width: 20 }}>{count}</span>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

export function ProductDetails() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { isAuthenticated, user } = useAuthContext();
    const api = useApi({ autoCancel: false });
    const { addNotification } = useNotification();

    const [product, setProduct] = useState(null);
    const [status, setStatus] = useState("loading"); // loading | ok | notfound | error
    const [selectedImage, setSelectedImage] = useState(0);
    const [variation, setVariation] = useState("");
    const [quantity, setQuantity] = useState(1);
    const [reviews, setReviews] = useState([]);
    const [newRating, setNewRating] = useState(5);
    const [newComment, setNewComment] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [quoteOpen, setQuoteOpen] = useState(false);

    useEffect(() => {
        let alive = true;
        setStatus("loading");
        setSelectedImage(0);
        setQuantity(1);
        api.get(`/products/${id}`)
            .then((res) => {
                if (!alive) return;
                setProduct(res.data);
                setVariation(res.data.variations?.[0] || "");
                setStatus("ok");
            })
            .catch((err) => alive && setStatus(err?.status === 404 ? "notfound" : "error"));
        loadReviews();
        return () => {
            alive = false;
        };
    }, [id]);

    const loadReviews = () =>
        api.get(`/products/${id}/reviews`).then((res) => setReviews(res?.data || [])).catch(() => setReviews([]));

    const handleReviewSubmit = async (e) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            await api.post(`/products/${id}/reviews`, { rating: newRating, comment: newComment });
            addNotification("Avaliação publicada. Obrigado!", "success");
            setNewComment("");
            setNewRating(5);
            loadReviews();
        } catch (error) {
            addNotification(error?.response?.message || "Não foi possível enviar a avaliação.", "error");
        } finally {
            setSubmitting(false);
        }
    };

    if (status === "loading") {
        return (
            <div className="container py-4">
                <div className="row g-4">
                    <div className="col-lg-5"><div className="dz-skeleton" style={{ aspectRatio: "1/1" }} /></div>
                    <div className="col-lg-7">
                        <div className="dz-skeleton mb-3" style={{ height: 28, width: "80%" }} />
                        <div className="dz-skeleton mb-3" style={{ height: 18, width: "40%" }} />
                        <div className="dz-skeleton" style={{ height: 80 }} />
                    </div>
                </div>
            </div>
        );
    }

    if (status !== "ok" || !product) {
        return (
            <div className="container py-5">
                <div className="dz-section text-center py-5">
                    <i className="bi bi-box-seam display-4 text-muted"></i>
                    <h1 className="h4 mt-3">{status === "notfound" ? "Produto não encontrado" : "Não foi possível carregar o produto"}</h1>
                    <p className="text-muted">{status === "notfound" ? "Este produto pode ter sido removido pelo vendedor." : "Verifique a sua ligação e tente novamente."}</p>
                    <Link to="/" className="btn btn-dz px-4">Voltar à loja</Link>
                </div>
            </div>
        );
    }

    const images = product.images?.length ? product.images : [PLACEHOLDER_IMG];
    const pct = discountPercent(product);
    const price = finalPrice(product);
    const store = product.store || {};
    const cat = categoryByName(product.category);
    const outOfStock = product.stock <= 0;
    const isOwnProduct = user && store.ownerId === user.id;

    const handleAdd = (buyNow = false) => {
        if (outOfStock) return;
        addToCart(product, { variation, quantity });
        if (buyNow) {
            navigate(isAuthenticated ? "/checkout" : "/cart");
        } else {
            addNotification("Adicionado ao carrinho", "success");
        }
    };

    const askQuote = () => {
        if (!isAuthenticated) return navigate("/login", { state: { from: `/product/${id}` } });
        setQuoteOpen(true);
    };

    const openChat = () => {
        if (!isAuthenticated) return navigate("/login", { state: { from: `/product/${id}` } });
        navigate(`/chat/${store.ownerId}`);
    };

    return (
        <div className="container py-3 dz-has-buybar">
            <nav aria-label="breadcrumb" className="small mb-2">
                <ol className="breadcrumb mb-0">
                    <li className="breadcrumb-item"><Link to="/" className="text-decoration-none text-secondary">Início</Link></li>
                    {cat && <li className="breadcrumb-item"><Link to={`/search?category=${cat.slug}`} className="text-decoration-none text-secondary">{cat.name}</Link></li>}
                    <li className="breadcrumb-item active text-truncate" aria-current="page" style={{ maxWidth: 260 }}>{product.name}</li>
                </ol>
            </nav>

            <div className="dz-section mb-3">
                <div className="row g-4">
                    {/* Galeria */}
                    <div className="col-lg-5">
                        <div className="dz-gallery-main mb-2 border">
                            <img src={images[selectedImage]} alt={product.name} onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMG)} />
                        </div>
                        {images.length > 1 && (
                            <div className="d-flex gap-2 overflow-auto">
                                {images.map((img, idx) => (
                                    <button key={idx} type="button" className={`dz-thumb ${selectedImage === idx ? "active" : ""}`} onClick={() => setSelectedImage(idx)} aria-label={`Imagem ${idx + 1}`}>
                                        <img src={img} alt="" className="w-100 h-100 rounded" style={{ objectFit: "cover" }} />
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Informação e compra */}
                    <div className="col-lg-7">
                        <h1 className="h4 fw-bold mb-2">{product.name}</h1>
                        <div className="d-flex align-items-center gap-3 small text-muted mb-3 flex-wrap">
                            {product.rating ? (
                                <a href="#reviews" className="d-flex align-items-center gap-1 text-decoration-none text-dark">
                                    <StarRating rating={Math.round(product.rating)} size={14} /> <strong>{product.rating.toFixed(1)}</strong>
                                    <span className="text-muted">({product.reviewCount})</span>
                                </a>
                            ) : <span>Sem avaliações</span>}
                            {formatSold(product.sold) && <span>· {formatSold(product.sold)}</span>}
                        </div>

                        <div className="dz-price-box mb-3">
                            <div className="d-flex align-items-baseline gap-2 flex-wrap">
                                <span className="fw-bold" style={{ fontFamily: "Rubik", fontSize: "1.9rem", color: pct ? "var(--dz-red)" : "var(--dz-ink)" }}>{formatCurrency(price)}</span>
                                {pct > 0 && (
                                    <>
                                        <span className="text-muted text-decoration-line-through">{formatCurrency(product.price)}</span>
                                        <span className="badge" style={{ background: "var(--dz-red)" }}>-{pct}%</span>
                                    </>
                                )}
                            </div>
                            {pct > 0 && <small className="text-success fw-semibold">Poupa {formatCurrency(product.discount)}</small>}
                        </div>

                        {product.variations?.length > 0 && (
                            <div className="mb-3">
                                <div className="small fw-bold mb-2">Opção: <span className="fw-normal">{variation}</span></div>
                                <div className="d-flex flex-wrap gap-2" role="radiogroup" aria-label="Variações">
                                    {product.variations.map((v) => (
                                        <button key={v} type="button" role="radio" aria-checked={variation === v} className={`dz-variant ${variation === v ? "active" : ""}`} onClick={() => setVariation(v)}>{v}</button>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="mb-3 d-flex align-items-center gap-3 flex-wrap">
                            <span className="small fw-bold">Quantidade</span>
                            <div className="dz-qty">
                                <button type="button" onClick={() => setQuantity((q) => Math.max(1, q - 1))} disabled={quantity <= 1} aria-label="Diminuir">−</button>
                                <span aria-live="polite">{quantity}</span>
                                <button type="button" onClick={() => setQuantity((q) => Math.min(product.stock, q + 1))} disabled={quantity >= product.stock} aria-label="Aumentar">+</button>
                            </div>
                            <small className={outOfStock ? "text-danger fw-bold" : product.stock <= 5 ? "text-warning fw-semibold" : "text-muted"}>
                                {outOfStock ? "Esgotado" : product.stock <= 5 ? `Só restam ${product.stock}` : `${product.stock} disponíveis`}
                            </small>
                        </div>

                        <div className="d-flex flex-wrap gap-2 mb-4">
                            <button className="btn btn-dz btn-lg flex-grow-1" onClick={() => handleAdd(true)} disabled={outOfStock || isOwnProduct}>Comprar agora</button>
                            <button className="btn btn-dz-outline btn-lg flex-grow-1" onClick={() => handleAdd(false)} disabled={outOfStock || isOwnProduct}>
                                <i className="bi bi-cart-plus me-2"></i>Adicionar ao carrinho
                            </button>
                            <WishlistButton productId={product.id} className="btn btn-light btn-lg border" />
                        </div>
                        {!isOwnProduct && store.acceptsQuotes !== false && (
                            <div className="d-flex flex-wrap align-items-center gap-2 mt-n2 mb-3 small">
                                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={askQuote}><i className="bi bi-file-earmark-text me-1"></i>Pedir cotação</button>
                                <span className="text-muted">Compra em quantidade ou para empresa? Receba uma proposta formal da loja.</span>
                            </div>
                        )}
                        {!isOwnProduct && <div className="mt-n2 mb-3"><ReportButton targetType="product" targetId={product.id} /></div>}
                        {isOwnProduct && <div className="alert alert-info small py-2">Este produto pertence à sua loja. <Link to="/seller/products">Gerir produto</Link></div>}

                        <div className="row g-2 small">
                            <div className="col-sm-6">
                                <ShippingEstimate productId={product.id} store={store} />
                            </div>
                            <div className="col-sm-6">
                                <div className="border rounded-3 p-3 h-100">
                                    <div className="fw-bold mb-1"><i className="bi bi-shield-check me-2 text-success"></i>Proteção do Comprador</div>
                                    <div className="text-muted">Reembolso se o pedido não chegar ou não corresponder ao anúncio. <Link to="/buyer-protection">Saber mais</Link></div>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </div>

            {/* Loja */}
            <div className="dz-section mb-3">
                <div className="d-flex align-items-center gap-3 flex-wrap">
                    <img src={store.logoUrl || PLACEHOLDER_IMG} alt="" className="dz-avatar" />
                    <div className="flex-grow-1">
                        <div className="d-flex align-items-center gap-2">
                            <Link to={`/store/${store.id}`} className="h6 fw-bold mb-0 text-dark text-decoration-none">{store.name}</Link>
                            {store.verified && <span className="dz-tag dz-tag--verified"><i className="bi bi-patch-check-fill"></i> Verificado</span>}
                        </div>
                        <div className="small text-muted">
                            <i className="bi bi-geo-alt"></i> {store.city}, {store.province}
                            {store.rating ? <> · <i className="bi bi-star-fill text-warning"></i> {store.rating.toFixed(1)} ({store.reviewCount})</> : null}
                            {" "}· {store.productCount} produtos
                        </div>
                    </div>
                    <div className="d-flex gap-2">
                        {!isOwnProduct && <StoreAssistantButton storeId={store.id} storeName={store.name} productId={product.id} className="btn btn-outline-primary btn-sm rounded-pill px-3" />}
                        {!isOwnProduct && (
                            <button className="btn btn-outline-success btn-sm rounded-pill px-3" onClick={openChat}>
                                <i className="bi bi-chat-dots me-1"></i>Falar com o vendedor
                            </button>
                        )}
                        <Link to={`/store/${store.id}`} className="btn btn-dz-outline btn-sm px-3">Visitar loja</Link>
                    </div>
                </div>
            </div>

            <div className="row g-3">
                <div className="col-lg-8">
                    <section className="dz-section mb-3">
                        <h2 className="dz-section__title mb-3">Descrição</h2>
                        <p className="mb-0" style={{ whiteSpace: "pre-line", color: "var(--dz-ink-2)" }}>{product.description || "O vendedor ainda não adicionou uma descrição."}</p>
                        <dl className="row small mt-3 mb-0">
                            <dt className="col-4 text-muted fw-normal">Categoria</dt><dd className="col-8">{product.category || "—"}</dd>
                            {product.variations?.length > 0 && (<><dt className="col-4 text-muted fw-normal">Opções</dt><dd className="col-8">{product.variations.join(", ")}</dd></>)}
                            <dt className="col-4 text-muted fw-normal">Envia de</dt><dd className="col-8">{store.city}, {store.province}</dd>
                        </dl>
                    </section>

                    <section className="dz-section mb-3" id="reviews">
                        <h2 className="dz-section__title mb-3">Avaliações</h2>
                        <ReviewSummary reviews={reviews} />
                        <hr />
                        {reviews.length === 0 ? (
                            <p className="text-muted small mb-0">Ainda não há avaliações. Compre e seja o primeiro a avaliar.</p>
                        ) : (
                            <div className="d-grid gap-3">
                                {reviews.map((rev) => (
                                    <div key={rev.id} className="border-bottom pb-3">
                                        <div className="d-flex justify-content-between align-items-center mb-1">
                                            <div className="d-flex align-items-center gap-2">
                                                <span className="rounded-circle bg-light d-grid fw-bold small" style={{ width: 32, height: 32, placeItems: "center" }}>{(rev.user?.name || "?")[0]}</span>
                                                <span className="fw-semibold small">{rev.user?.name || "Comprador"}</span>
                                                <span className="dz-tag dz-tag--verified">Compra verificada</span>
                                            </div>
                                            <small className="text-muted">{new Date(rev.createdAt).toLocaleDateString("pt-MZ")}</small>
                                        </div>
                                        <StarRating rating={rev.rating} size={13} />
                                        {rev.comment && <p className="small mb-0 mt-1" style={{ color: "var(--dz-ink-2)" }}>{rev.comment}</p>}
                                    </div>
                                ))}
                            </div>
                        )}
                    </section>
                </div>

                <div className="col-lg-4">
                    <section className="dz-section">
                        <h2 className="h6 fw-bold mb-3">Avaliar este produto</h2>
                        {isAuthenticated ? (
                            <form onSubmit={handleReviewSubmit}>
                                <div className="mb-2"><StarRating interactive rating={newRating} onChange={setNewRating} size={24} /></div>
                                <textarea className="form-control mb-2" rows={3} placeholder="Como foi a sua experiência com este produto?" value={newComment} onChange={(e) => setNewComment(e.target.value)} aria-label="Comentário" />
                                <button type="submit" className="btn btn-dz w-100" disabled={submitting}>{submitting ? "A enviar…" : "Publicar avaliação"}</button>
                                <small className="text-muted d-block mt-2">Só compradores com o pedido entregue podem avaliar.</small>
                            </form>
                        ) : (
                            <div className="text-center small">
                                <p className="text-muted">Entre na sua conta para avaliar produtos que comprou.</p>
                                <Link to="/login" className="btn btn-dz-outline btn-sm px-4">Entrar</Link>
                            </div>
                        )}
                    </section>
                </div>
            </div>

            {product.related?.length > 0 && (
                <section className="dz-section mt-3">
                    <div className="dz-section__head">
                        <h2 className="dz-section__title">Também pode gostar</h2>
                        {cat && <Link to={`/search?category=${cat.slug}`} className="dz-link-more">Ver mais <i className="bi bi-chevron-right"></i></Link>}
                    </div>
                    <div className="dz-rail">
                        {product.related.map((p) => <ProductCard key={p.id} product={p} />)}
                    </div>
                </section>
            )}

            <QuoteRequestModal show={quoteOpen} onHide={() => setQuoteOpen(false)} product={product} />

            {/* Barra de compra fixa (mobile) */}
            <div className="dz-mobile-buybar">
                <button className="btn btn-outline-secondary" onClick={openChat} aria-label="Falar com o vendedor"><i className="bi bi-chat-dots"></i></button>
                <WishlistButton productId={product.id} className="btn btn-outline-secondary" />
                <button className="btn btn-dz-outline flex-grow-1" onClick={() => handleAdd(false)} disabled={outOfStock || isOwnProduct}>Carrinho</button>
                <button className="btn btn-dz flex-grow-1" onClick={() => handleAdd(true)} disabled={outOfStock || isOwnProduct}>{outOfStock ? "Esgotado" : "Comprar"}</button>
            </div>
        </div>
    );
}

export default ProductDetails;
