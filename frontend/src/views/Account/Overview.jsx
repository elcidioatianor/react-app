import { Link, useOutletContext } from "react-router-dom";
import { useAuthContext } from "../../contexts/AuthContext";
import { useLoader } from "../../hooks/useLoader";
import { StatusBadge } from "../../components/StatusBadge";
import { OrderStepper } from "../../components/OrderTracking";
import { ProductCard } from "../../components/ProductCard";
import { formatCurrency, formatPhone } from "../../services/format";
import { formatDate, etaText } from "../../services/orders";
import { PLACEHOLDER_IMG } from "../../constants/catalog";

const ACTIVE = ["novo", "confirmado", "preparacao", "enviado", "em_rota"];

const STATUS_TILES = [
    { tab: "processing", icon: "bi-hourglass-split", tone: "dz-tone-blue", label: "A processar", match: ["novo", "confirmado", "preparacao"] },
    { tab: "shipped", icon: "bi-truck", tone: "dz-tone-purple", label: "Enviados", match: ["enviado"] },
    { tab: "shipped", icon: "bi-bicycle", tone: "dz-tone-orange", label: "Em rota", match: ["em_rota"] },
    { tab: "delivered", icon: "bi-house-check", tone: "dz-tone-green", label: "Entregues", match: ["entregue"] },
    { tab: "cancelled", icon: "bi-x-circle", tone: "dz-tone-red", label: "Cancelados", match: ["cancelado"] },
];

const SHORTCUTS = [
    { to: "/account/addresses", icon: "bi-geo-alt", label: "Endereços" },
    { to: "/account/wishlist", icon: "bi-heart", label: "Favoritos" },
    { to: "/account/notifications", icon: "bi-bell", label: "Notificações" },
    { to: "/account/security", icon: "bi-shield-lock", label: "Segurança" },
    { to: "/track", icon: "bi-geo", label: "Rastrear" },
    { to: "/buyer-protection", icon: "bi-shield-check", label: "Proteção" },
    { to: "/payments", icon: "bi-phone", label: "Pagamentos" },
    { to: "/help", icon: "bi-headset", label: "Ajuda" },
];

function Initials({ name }) {
    return <>{(name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase()}</>;
}

export function AccountOverview() {
    const { user } = useAuthContext();
    const { summary } = useOutletContext() || {};
    const { data: orders, loading } = useLoader("/orders/my");
    const { data: wishlist } = useLoader("/account/wishlist");
    const { data: recommended } = useLoader("/products?sort=best_selling&limit=5");

    const list = orders || [];
    const active = list.find((o) => ACTIVE.includes(o.status));
    const recent = list.slice(0, 4);
    const count = (statuses) => list.filter((o) => statuses.includes(o.status)).length;
    const store = summary?.store;
    const hour = new Date().getHours();
    const greeting = hour < 12 ? "Bom dia" : hour < 18 ? "Boa tarde" : "Boa noite";

    return (
        <div className="d-grid gap-3">
            {/* Cabeçalho do perfil */}
            <section className="dz-acc-hero">
                <div className="dz-acc-hero__id">
                    <span className="dz-acc-hero__avatar">
                        {user?.avatarUrl ? <img src={user.avatarUrl} alt="" referrerPolicy="no-referrer" /> : <Initials name={user?.name} />}
                    </span>
                    <div className="min-w-0">
                        <div className="dz-acc-hero__hello">{greeting},</div>
                        <h1 className="dz-acc-hero__name text-truncate">{user?.name}</h1>
                        <div className="dz-acc-hero__chips">
                            <span><i className="bi bi-phone"></i>{formatPhone(user?.phone)}</span>
                            {user?.googleLinked && <span><i className="bi bi-google"></i>Google ligado</span>}
                            {user?.createdAt && <span><i className="bi bi-calendar3"></i>Desde {new Date(user.createdAt).getFullYear()}</span>}
                            <Link to="/account/profile" className="dz-acc-hero__chip-link"><i className="bi bi-pencil"></i>Editar perfil</Link>
                        </div>
                    </div>
                </div>
                <div className="dz-acc-hero__stats">
                    <Link to="/account/orders"><strong>{summary?.orders?.total ?? "—"}</strong><span>Pedidos</span></Link>
                    <Link to="/account/wishlist"><strong>{summary?.wishlist ?? "—"}</strong><span>Favoritos</span></Link>
                    <Link to="/account/orders?tab=delivered"><strong>{summary ? formatCurrency(summary.totalSpent) : "—"}</strong><span>Em compras</span></Link>
                </div>
            </section>

            {/* Estado dos pedidos */}
            <section className="dz-panel">
                <div className="dz-panel__head">
                    <h2><i className="bi bi-bag-check me-2"></i>Os meus pedidos</h2>
                    <Link to="/account/orders" className="dz-link-more">Ver todos <i className="bi bi-chevron-right"></i></Link>
                </div>
                <div className="dz-acc-status">
                    {STATUS_TILES.map((t) => {
                        const n = count(t.match);
                        return (
                            <Link key={t.label} to={`/account/orders?tab=${t.tab}`} className="dz-acc-status__tile">
                                <span className={`dz-acc-status__icon ${t.tone}`}>
                                    <i className={`bi ${t.icon}`}></i>
                                    {n > 0 && ACTIVE.some((s) => t.match.includes(s)) && <span className="dz-acc-status__dot">{n}</span>}
                                </span>
                                <span className="dz-acc-status__label">{t.label}</span>
                                <span className="dz-acc-status__count">{orders ? n : "—"}</span>
                            </Link>
                        );
                    })}
                </div>
            </section>

            {/* Encomenda em curso */}
            {active && (
                <section className="dz-panel dz-acc-live">
                    <div className="dz-panel__head">
                        <h2><span className="dz-acc-live__pulse" aria-hidden="true"></span>Encomenda em curso</h2>
                        <StatusBadge status={active.status} />
                    </div>
                    <div className="dz-panel__body">
                        <div className="d-flex flex-wrap align-items-center gap-3 mb-3">
                            <img src={active.items?.[0]?.product?.images?.[0] || PLACEHOLDER_IMG} alt="" className="dz-thumb" style={{ width: 64, height: 64 }} />
                            <div className="flex-grow-1 min-w-0">
                                <div className="fw-semibold text-truncate">{active.items?.[0]?.productName}{active.items?.length > 1 ? ` e mais ${active.items.length - 1}` : ""}</div>
                                <div className="small text-muted"><i className="bi bi-shop me-1"></i>{active.store?.name} · Pedido #{active.id}</div>
                                <div className="small fw-semibold text-success mt-1"><i className="bi bi-clock me-1"></i>{etaText(active)}</div>
                            </div>
                            <Link to={`/account/orders/${active.id}`} className="btn btn-dz px-4"><i className="bi bi-geo-alt me-1"></i>Acompanhar</Link>
                        </div>
                        <OrderStepper status={active.status} />
                    </div>
                </section>
            )}

            <div className="row g-3">
                {/* Pedidos recentes */}
                <div className="col-xl-7">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2><i className="bi bi-clock-history me-2"></i>Pedidos recentes</h2></div>
                        {loading && !orders ? (
                            <div className="text-center py-4"><span className="spinner-border spinner-border-sm text-secondary" /></div>
                        ) : recent.length === 0 ? (
                            <div className="dz-empty"><i className="bi bi-bag"></i>Ainda não fez nenhum pedido.<div className="mt-3"><Link to="/" className="btn btn-dz px-4">Começar a comprar</Link></div></div>
                        ) : (
                            recent.map((o) => (
                                <Link key={o.id} to={`/account/orders/${o.id}`} className="dz-acc-row">
                                    <img src={o.items?.[0]?.product?.images?.[0] || PLACEHOLDER_IMG} alt="" className="dz-thumb" />
                                    <div className="flex-grow-1 min-w-0">
                                        <div className="fw-semibold text-truncate">{o.items?.[0]?.productName}{o.items?.length > 1 ? ` + ${o.items.length - 1}` : ""}</div>
                                        <small className="text-muted">#{o.id} · {o.store?.name} · {formatDate(o.createdAt)}</small>
                                    </div>
                                    <div className="text-end flex-shrink-0">
                                        <StatusBadge status={o.status} short />
                                        <div className="fw-bold small mt-1">{formatCurrency(o.total)}</div>
                                    </div>
                                    <i className="bi bi-chevron-right text-muted d-none d-sm-block"></i>
                                </Link>
                            ))
                        )}
                    </section>
                </div>

                {/* Atalhos */}
                <div className="col-xl-5">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2><i className="bi bi-grid me-2"></i>Serviços</h2></div>
                        <div className="dz-acc-shortcuts">
                            {SHORTCUTS.map((s) => (
                                <Link key={s.label} to={s.to}>
                                    <span className="dz-acc-shortcuts__icon">
                                        <i className={`bi ${s.icon}`}></i>
                                        {s.to === "/account/notifications" && summary?.unread > 0 && <span className="dz-acc-status__dot">{summary.unread}</span>}
                                    </span>
                                    {s.label}
                                </Link>
                            ))}
                        </div>
                    </section>
                </div>
            </div>

            {/* Loja / vender */}
            {store ? (
                <Link to="/seller/dashboard" className="dz-acc-banner dz-acc-banner--store">
                    <span className="dz-acc-banner__icon"><i className="bi bi-shop"></i></span>
                    <span className="flex-grow-1 min-w-0">
                        <strong className="d-block text-truncate">{store.name}</strong>
                        <span className="small">{store.newOrders > 0 ? `${store.newOrders} pedido(s) novo(s) à espera de confirmação` : `${store.products} produto(s) na loja`}</span>
                    </span>
                    <span className="btn btn-light btn-sm fw-semibold px-3">Ir para a loja <i className="bi bi-arrow-right ms-1"></i></span>
                </Link>
            ) : user?.role === "client" && (
                <Link to="/sell" className="dz-acc-banner">
                    <span className="dz-acc-banner__icon"><i className="bi bi-shop-window"></i></span>
                    <span className="flex-grow-1">
                        <strong className="d-block">Tem produtos para vender?</strong>
                        <span className="small">Abra a sua loja grátis e venda para todo o Moçambique. Só paga comissão quando vende.</span>
                    </span>
                    <span className="btn btn-dz btn-sm px-3">Começar a vender</span>
                </Link>
            )}

            {/* Favoritos */}
            {wishlist?.length > 0 && (
                <section className="dz-panel">
                    <div className="dz-panel__head">
                        <h2><i className="bi bi-heart me-2"></i>Guardados por si</h2>
                        <Link to="/account/wishlist" className="dz-link-more">Ver todos <i className="bi bi-chevron-right"></i></Link>
                    </div>
                    <div className="dz-panel__body">
                        <div className="dz-grid dz-grid--4">{wishlist.slice(0, 4).map((p) => <ProductCard key={p.id} product={p} variant="compact" />)}</div>
                    </div>
                </section>
            )}

            {/* Recomendações */}
            {recommended?.items?.length > 0 && (
                <section className="dz-panel">
                    <div className="dz-panel__head">
                        <h2><i className="bi bi-stars me-2"></i>Recomendados para si</h2>
                        <Link to="/search?sort=best_selling" className="dz-link-more">Mais <i className="bi bi-chevron-right"></i></Link>
                    </div>
                    <div className="dz-panel__body">
                        <div className="dz-grid">{recommended.items.map((p) => <ProductCard key={p.id} product={p} variant="compact" />)}</div>
                    </div>
                </section>
            )}
        </div>
    );
}

export default AccountOverview;
