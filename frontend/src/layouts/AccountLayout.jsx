import { useEffect } from "react";
import { Link, Navigate, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { useAuthContext } from "../contexts/AuthContext";
import { useLoader } from "../hooks/useLoader";

/**
 * Área pessoal unificada (estilo "My eBay"): o mesmo espaço serve para as compras (/account)
 * e para a loja (/seller), com um selector para alternar entre os dois modos.
 */
const BUYER_LINKS = [
    { to: "/account", end: true, icon: "bi-grid", label: "Visão geral" },
    { to: "/account/orders", icon: "bi-bag-check", label: "Os meus pedidos" },
    { to: "/account/quotes", icon: "bi-file-earmark-text", label: "Cotações" },
    { to: "/account/wishlist", icon: "bi-heart", label: "Favoritos", count: "wishlist" },
    { to: "/account/addresses", icon: "bi-geo-alt", label: "Endereços" },
];

const SELLER_LINKS = [
    { to: "/seller/dashboard", icon: "bi-speedometer2", label: "Painel da loja" },
    { to: "/seller/orders", icon: "bi-receipt", label: "Pedidos recebidos", badge: "newOrders" },
    { to: "/seller/products", icon: "bi-box-seam", label: "Produtos", count: "products" },
    { to: "/seller/quotes", icon: "bi-file-earmark-text", label: "Cotações", badge: "openQuotes" },
    { to: "/seller/assistant", icon: "bi-stars", label: "Assistente IA" },
    { to: "/seller/wallet", icon: "bi-wallet2", label: "Carteira" },
    { to: "/seller/coupons", icon: "bi-ticket-perforated", label: "Cupões" },
    { to: "/seller/documents", icon: "bi-files", label: "Documentos fiscais" },
    { to: "/seller/settings", icon: "bi-shop-window", label: "Definições da loja" },
];

// Estado da candidatura a vendedor (quem ainda não tem loja)
const APPLICATION_TAG = { draft: "Rascunho", submitted: "Em análise", changes_requested: "Correcções", rejected: "Recusada" };

const COMMON_LINKS = [
    { to: "/account/notifications", icon: "bi-bell", label: "Notificações", badge: "unread" },
    { to: "/account/profile", icon: "bi-person", label: "Dados pessoais" },
    { to: "/account/security", icon: "bi-shield-lock", label: "Segurança" },
];

export function AccountLayout() {
    const { user, logout } = useAuthContext();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const { data: summary, reload } = useLoader("/account/summary");
    const sellerMode = pathname.startsWith("/seller");
    const store = summary?.store;
    const initials = (user?.name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

    // Actualizar contadores ao navegar e quando chegam notificações
    useEffect(() => {
        reload();
    }, [pathname, reload]);
    useEffect(() => {
        window.addEventListener("notifications:changed", reload);
        return () => window.removeEventListener("notifications:changed", reload);
    }, [reload]);

    const value = (key) => (["newOrders", "products", "openQuotes"].includes(key) ? store?.[key] : summary?.[key]);
    const sellLink = { to: "/account/sell", icon: "bi-shop", label: "Vender na DUBANING", tag: APPLICATION_TAG[summary?.sellerApplication?.status] };
    const links = sellerMode ? SELLER_LINKS : store ? BUYER_LINKS : [...BUYER_LINKS, sellLink];

    const renderLink = (l, variant) => {
        const n = l.badge ? value(l.badge) : l.count ? value(l.count) : 0;
        const badge = l.tag ? <span className="ms-auto badge rounded-pill text-bg-light border">{l.tag}</span> : n > 0 && (l.badge ? <span className="badge rounded-pill bg-danger">{n}</span> : <span className="ms-auto small text-muted">{n}</span>);
        return variant === "pill" ? (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `dz-pill-btn text-decoration-none ${isActive ? "active" : ""}`}>
                <i className={`bi ${l.icon} me-1`}></i>{l.label}{n > 0 && l.badge ? <span className="badge rounded-pill bg-danger ms-1">{n}</span> : null}
            </NavLink>
        ) : (
            <NavLink key={l.to} to={l.to} end={l.end} className={({ isActive }) => `dz-account__link ${isActive ? "active" : ""}`}>
                <i className={`bi ${l.icon}`} aria-hidden="true"></i>{l.label}{badge}
            </NavLink>
        );
    };

    // Selector Compras / A minha loja: só para quem tem loja aprovada
    const modeSwitch = store && (
        <div className="dz-mode" role="tablist" aria-label="Modo da conta">
            <Link to="/account" role="tab" aria-selected={!sellerMode} className={!sellerMode ? "active" : ""}>
                <i className="bi bi-bag"></i>Compras
            </Link>
            <Link to="/seller/dashboard" role="tab" aria-selected={sellerMode} className={sellerMode ? "active" : ""}>
                <i className="bi bi-shop"></i>A minha loja
                {store?.newOrders > 0 && !sellerMode && <span className="badge rounded-pill bg-danger">{store.newOrders}</span>}
            </Link>
        </div>
    );

    // O Centro do Vendedor só existe para quem tem loja aprovada
    if (sellerMode && summary && !store) return <Navigate to="/account/sell" replace />;

    return (
        <div className="container py-3 py-lg-4">
            <div className="dz-account">
                <aside className="dz-account__side d-none d-lg-block" aria-label="Menu da conta">
                    <div className="dz-account__user">
                        <span className="dz-avatar-sm">
                            {sellerMode && store?.logoUrl ? <img src={store.logoUrl} alt="" /> : user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials}
                        </span>
                        <div className="min-w-0">
                            <div className="fw-bold text-truncate">{sellerMode && store ? store.name : user?.name}</div>
                            {sellerMode && store ? (
                                <Link to={`/store/${store.id}`} className="small text-decoration-none">
                                    {store.verified && <i className="bi bi-patch-check-fill text-primary me-1"></i>}Ver página pública
                                </Link>
                            ) : (
                                <small className="text-muted">{user?.createdAt ? `Membro desde ${new Date(user.createdAt).getFullYear()}` : ""}</small>
                            )}
                        </div>
                    </div>

                    {modeSwitch}

                    <nav className="mt-2">
                        {links.map((l) => renderLink(l))}
                        {sellerMode && store && store.isActive === false && (
                            <div className="alert alert-danger small py-2 mt-2 mb-0">Loja suspensa pela administração.</div>
                        )}
                        <div className="dz-account__sep" />
                        {COMMON_LINKS.map((l) => renderLink(l))}
                        {user?.role === "admin" && <NavLink to="/admin" className="dz-account__link"><i className="bi bi-speedometer"></i>Administração</NavLink>}
                        {user?.role === "courier" && <NavLink to="/courier" className="dz-account__link"><i className="bi bi-bicycle"></i>As minhas entregas</NavLink>}
                        {user?.role === "carrier" && <NavLink to="/logistics" className="dz-account__link"><i className="bi bi-truck"></i>Portal da Transportadora</NavLink>}
                        <button type="button" className="dz-account__link w-100 border-0 bg-transparent text-danger" onClick={async () => { await logout(); navigate("/"); }}>
                            <i className="bi bi-box-arrow-left"></i>Terminar sessão
                        </button>
                    </nav>
                </aside>

                <div className="min-w-0">
                    <div className="d-lg-none mb-3">
                        {modeSwitch}
                        <nav className="dz-account__tabs mt-2" aria-label="Menu da conta">
                            {[...links, ...COMMON_LINKS].map((l) => renderLink(l, "pill"))}
                        </nav>
                    </div>
                    <Outlet context={{ summary, reloadSummary: reload }} />
                </div>
            </div>
        </div>
    );
}

export default AccountLayout;
