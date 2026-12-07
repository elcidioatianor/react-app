import { Link, useNavigate } from "react-router-dom";
import { useCart } from "../../hooks/useCart";
import { useAuthContext } from "../../contexts/AuthContext";
import { cartCount, cartLineKey, cartTotal, groupByStore, removeFromCart, updateQuantity, clearCart } from "../../services/cart";
import { formatCurrency } from "../../services/format";
import { PLACEHOLDER_IMG } from "../../constants/catalog";
import { PLATFORM } from "../Info/content";

export function Cart() {
    const items = useCart();
    const navigate = useNavigate();
    const { isAuthenticated } = useAuthContext();
    const groups = groupByStore(items);
    const subtotal = cartTotal(items);
    const savings = items.reduce((acc, i) => acc + Math.max(0, (i.originalPrice || i.price) - i.price) * i.quantity, 0);

    if (items.length === 0) {
        return (
            <div className="container py-5">
                <div className="dz-section text-center py-5">
                    <i className="bi bi-cart-x display-3 text-muted"></i>
                    <h1 className="h4 mt-3">O seu carrinho está vazio</h1>
                    <p className="text-muted mb-4">Descubra ofertas de vendedores de todo o Moçambique.</p>
                    <Link to="/" className="btn btn-dz px-5">Começar a comprar</Link>
                </div>
            </div>
        );
    }

    const checkout = () => navigate(isAuthenticated ? "/checkout" : "/login", { state: { from: "/checkout" } });

    return (
        <div className="container py-3">
            <div className="row g-3">
                <div className="col-lg-8">
                    <div className="dz-section mb-3 py-3 d-flex justify-content-between align-items-center">
                        <h1 className="h5 fw-bold mb-0">Carrinho ({cartCount(items)})</h1>
                        <button className="btn btn-link btn-sm text-secondary" onClick={() => window.confirm("Remover todos os itens do carrinho?") && clearCart()}>Esvaziar carrinho</button>
                    </div>

                    {groups.map((g) => (
                        <section key={g.storeId ?? "x"} className="dz-section mb-3">
                            <div className="d-flex align-items-center gap-2 mb-2 pb-2 border-bottom">
                                <i className="bi bi-shop" style={{ color: "var(--dz-orange)" }}></i>
                                {g.storeId ? <Link to={`/store/${g.storeId}`} className="fw-bold text-dark text-decoration-none">{g.storeName}</Link> : <strong>{g.storeName}</strong>}
                            </div>
                            {g.items.map((item) => (
                                <div key={cartLineKey(item)} className="d-flex gap-3 py-3 border-bottom">
                                    <Link to={`/product/${item.id}`} className="flex-shrink-0">
                                        <img src={item.image || PLACEHOLDER_IMG} alt="" className="rounded" style={{ width: 88, height: 88, objectFit: "cover" }} onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMG)} />
                                    </Link>
                                    <div className="flex-grow-1 min-w-0">
                                        <Link to={`/product/${item.id}`} className="text-dark text-decoration-none small d-block text-truncate">{item.name}</Link>
                                        {item.variation && <small className="text-muted d-block">Opção: {item.variation}</small>}
                                        <div className="d-flex align-items-baseline gap-2 mt-1">
                                            <span className="dz-price">{formatCurrency(item.price)}</span>
                                            {item.originalPrice > item.price && <span className="dz-price-old">{formatCurrency(item.originalPrice)}</span>}
                                        </div>
                                        <div className="d-flex align-items-center justify-content-between mt-2">
                                            <div className="dz-qty">
                                                <button type="button" onClick={() => updateQuantity(item, item.quantity - 1)} disabled={item.quantity <= 1} aria-label="Diminuir">−</button>
                                                <span>{item.quantity}</span>
                                                <button type="button" onClick={() => updateQuantity(item, item.quantity + 1)} disabled={item.stock != null && item.quantity >= item.stock} aria-label="Aumentar">+</button>
                                            </div>
                                            <button className="btn btn-link btn-sm text-danger" onClick={() => removeFromCart(item)} aria-label={`Remover ${item.name}`}>
                                                <i className="bi bi-trash"></i> <span className="d-none d-sm-inline">Remover</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </section>
                    ))}
                    <Link to="/" className="text-decoration-none text-secondary small"><i className="bi bi-arrow-left me-1"></i>Continuar a comprar</Link>
                </div>

                <div className="col-lg-4">
                    <div className="dz-section dz-buybox">
                        <h2 className="h6 fw-bold mb-3">Resumo</h2>
                        <div className="d-flex justify-content-between small mb-2"><span>Subtotal ({cartCount(items)} itens)</span><span>{formatCurrency(subtotal)}</span></div>
                        {savings > 0 && <div className="d-flex justify-content-between small mb-2 text-success"><span>Poupança</span><span>-{formatCurrency(savings)}</span></div>}
                        <div className="d-flex justify-content-between small mb-2 text-muted"><span>Entrega</span><span>calculada no checkout</span></div>
                        <hr />
                        <div className="d-flex justify-content-between fw-bold mb-3"><span>Total</span><span className="fs-5">{formatCurrency(subtotal)}</span></div>
                        <button className="btn btn-dz btn-lg w-100" onClick={checkout}>Finalizar compra</button>
                        {groups.length > 1 && (
                            <p className="small text-muted mt-3 mb-0">
                                <i className="bi bi-info-circle me-1"></i>O carrinho tem produtos de {groups.length} lojas: serão criados {groups.length} pedidos e a entrega por motoboy custa {formatCurrency(PLATFORM.motoboyFee)} por loja.
                            </p>
                        )}
                        <div className="d-flex align-items-center gap-2 small text-muted mt-3">
                            <i className="bi bi-shield-check text-success"></i> Proteção do Comprador em todos os pedidos
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

export default Cart;
