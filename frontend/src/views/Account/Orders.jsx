import { Link, useSearchParams } from "react-router-dom";
import { useState } from "react";
import { useLoader } from "../../hooks/useLoader";
import { StatusBadge } from "../../components/StatusBadge";
import { formatCurrency } from "../../services/format";
import { formatDate, etaText } from "../../services/orders";
import { PLACEHOLDER_IMG } from "../../constants/catalog";
import { CARRIER_TYPES } from "../../constants/orders";

const TABS = [
    { key: "all", label: "Todos", match: () => true },
    { key: "processing", label: "A processar", match: (s) => ["novo", "confirmado", "preparacao"].includes(s) },
    { key: "shipped", label: "Enviados", match: (s) => ["enviado", "em_rota"].includes(s) },
    { key: "delivered", label: "Entregues", match: (s) => s === "entregue" },
    { key: "cancelled", label: "Cancelados", match: (s) => s === "cancelado" },
];

export function AccountOrders() {
    const [params, setParams] = useSearchParams();
    const tab = TABS.find((t) => t.key === params.get("tab")) || TABS[0];
    const [q, setQ] = useState("");
    const { data, loading, error, reload } = useLoader("/orders/my");

    const orders = (data || [])
        .filter((o) => tab.match(o.status))
        .filter((o) => !q || String(o.id).includes(q) || o.trackingCode?.includes(q.toUpperCase()) || o.items?.some((i) => i.productName.toLowerCase().includes(q.toLowerCase())));

    const count = (t) => (data || []).filter((o) => t.match(o.status)).length;

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Os meus pedidos</h1><p>Acompanhe o estado e a entrega de cada encomenda.</p></div>
                <input type="search" className="form-control" style={{ maxWidth: 260 }} placeholder="Procurar pedido ou produto" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar pedidos" />
            </div>

            <div className="dz-account__tabs mb-3" role="tablist">
                {TABS.map((t) => (
                    <button key={t.key} type="button" role="tab" aria-selected={t.key === tab.key} className={`dz-pill-btn ${t.key === tab.key ? "active" : ""}`} onClick={() => setParams(t.key === "all" ? {} : { tab: t.key })}>
                        {t.label}{data ? ` (${count(t)})` : ""}
                    </button>
                ))}
            </div>

            {error && <div className="alert alert-danger">{error} <button className="btn btn-link p-0" onClick={reload}>Tentar de novo</button></div>}
            {loading && !data ? (
                <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>
            ) : orders.length === 0 ? (
                <div className="dz-section dz-empty">
                    <i className="bi bi-bag"></i>
                    {tab.key === "all" ? "Ainda não fez nenhum pedido." : "Não há pedidos nesta categoria."}
                    <div className="mt-3"><Link to="/" className="btn btn-dz px-4">Explorar produtos</Link></div>
                </div>
            ) : (
                <div className="d-grid gap-3">
                    {orders.map((o) => {
                        const ct = CARRIER_TYPES[o.carrier?.type];
                        return (
                            <article key={o.id} className="dz-order">
                                <header className="dz-order__head">
                                    <div className="d-flex flex-wrap gap-3 align-items-center">
                                        <Link to={`/store/${o.store?.id}`} className="fw-bold text-body text-decoration-none"><i className="bi bi-shop me-1"></i>{o.store?.name}</Link>
                                        <span className="text-muted">Pedido #{o.id} · {formatDate(o.createdAt)}</span>
                                    </div>
                                    <StatusBadge status={o.status} />
                                </header>
                                {o.items.slice(0, 3).map((i) => (
                                    <div className="dz-order__item" key={i.id}>
                                        <img src={i.product?.images?.[0] || PLACEHOLDER_IMG} alt="" />
                                        <div className="flex-grow-1 min-w-0">
                                            <Link to={`/product/${i.productId}`} className="fw-semibold text-body text-decoration-none d-block text-truncate">{i.productName}</Link>
                                            <small className="text-muted">{formatCurrency(i.price)} × {i.quantity}</small>
                                        </div>
                                    </div>
                                ))}
                                {o.items.length > 3 && <div className="px-3 pb-2 small text-muted">+ {o.items.length - 3} produto(s)</div>}
                                <footer className="dz-order__foot">
                                    <div className="small">
                                        {ct && <span className="me-3"><i className={`bi ${ct.icon} me-1`}></i>{o.carrier.name}</span>}
                                        <span className="text-muted">{etaText(o)}</span>
                                    </div>
                                    <div className="d-flex align-items-center gap-2">
                                        <span className="me-2">Total: <strong>{formatCurrency(o.total)}</strong></span>
                                        {o.status === "entregue" && <Link to={`/product/${o.items[0]?.productId}#reviews`} className="btn btn-sm btn-outline-secondary">Avaliar</Link>}
                                        <Link to={`/account/orders/${o.id}`} className="btn btn-sm btn-dz px-3">{["enviado", "em_rota"].includes(o.status) ? "Rastrear" : "Ver detalhes"}</Link>
                                    </div>
                                </footer>
                            </article>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

export default AccountOrders;
