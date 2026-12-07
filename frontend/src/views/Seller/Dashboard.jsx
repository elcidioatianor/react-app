import { Link, Navigate } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { StatusBadge } from "../../components/StatusBadge";
import { formatCurrency } from "../../services/format";
import { formatDateTime } from "../../services/orders";
import { PLACEHOLDER_IMG } from "../../constants/catalog";

function SalesChart({ series }) {
    const max = Math.max(1, ...series.map((s) => s.value));
    return (
        <div>
            <div className="d-flex align-items-end gap-1" style={{ height: 160 }} role="img" aria-label="Vendas por dia nos últimos 14 dias">
                {series.map((s) => (
                    <div key={s.day} className="flex-fill d-flex flex-column justify-content-end align-items-center h-100" title={`${new Date(s.day).toLocaleDateString("pt-PT", { day: "numeric", month: "short" })}: ${formatCurrency(s.value)} · ${s.orders} pedido(s)`}>
                        <div style={{ width: "100%", maxWidth: 26, height: `${(s.value / max) * 100}%`, minHeight: 2, background: s.value ? "var(--dz-orange)" : "var(--dz-line)", borderRadius: "6px 6px 0 0" }} />
                    </div>
                ))}
            </div>
            <div className="d-flex gap-1 mt-1">
                {series.map((s, i) => <small key={s.day} className="flex-fill text-center text-muted" style={{ fontSize: ".65rem" }}>{i % 2 ? "" : new Date(s.day).getDate()}</small>)}
            </div>
        </div>
    );
}

export function SellerDashboard() {
    const { data: s, loading, error } = useLoader("/stores/dashboard-stats");

    if (loading && !s) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (error) {
        // Sem loja: levar ao assistente de criação
        if (/loja não encontrada/i.test(error)) return <Navigate to="/seller/onboarding" replace />;
        return <div className="alert alert-danger">{error}</div>;
    }

    const todo = [
        s.todo.toConfirm && { to: "/seller/orders", icon: "bi-hourglass-split", tone: "dz-tone-blue", text: `${s.todo.toConfirm} pedido(s) por confirmar` },
        s.todo.toShip && { to: "/seller/orders", icon: "bi-truck", tone: "dz-tone-orange", text: `${s.todo.toShip} pedido(s) por preparar e enviar` },
        s.todo.outOfStock && { to: "/seller/products", icon: "bi-x-octagon", tone: "dz-tone-red", text: `${s.todo.outOfStock} produto(s) esgotado(s)` },
        s.todo.lowStock && { to: "/seller/products", icon: "bi-exclamation-triangle", tone: "dz-tone-orange", text: `${s.todo.lowStock} produto(s) com stock baixo` },
        s.todo.noPhoto && { to: "/seller/products", icon: "bi-camera", tone: "dz-tone-purple", text: `${s.todo.noPhoto} produto(s) sem foto` },
    ].filter(Boolean);
    const last14 = s.series.reduce((a, d) => ({ v: a.v + d.value, o: a.o + d.orders }), { v: 0, o: 0 });

    const kpis = [
        { icon: "bi-cash-stack", tone: "dz-tone-green", value: formatCurrency(s.revenue), label: "Vendas entregues" },
        { icon: "bi-hourglass-split", tone: "dz-tone-orange", value: formatCurrency(s.pendingRevenue), label: "Em curso (a receber)" },
        { icon: "bi-receipt", tone: "dz-tone-blue", value: s.orders, label: "Pedidos no total" },
        { icon: "bi-star", tone: "dz-tone-purple", value: s.rating ? s.rating.toFixed(1) : "—", label: `${s.reviewCount} avaliação(ões)` },
    ];

    return (
        <div className="d-grid gap-3">
            <div className="dz-page-head mb-0">
                <div><h1>Painel da loja</h1><p>{s.store.name} · {s.products} produto(s) publicados · {s.views} visita(s) à loja</p></div>
                <Link to="/seller/products" className="btn btn-dz px-4"><i className="bi bi-plus-lg me-1"></i>Novo produto</Link>
            </div>

            {!s.store.isActive && <div className="alert alert-danger mb-0"><i className="bi bi-slash-circle me-2"></i>A sua loja está suspensa e os produtos não aparecem aos clientes. Contacte o apoio.</div>}

            <div className="row g-3">
                {kpis.map((k) => (
                    <div className="col-6 col-xxl-3" key={k.label}>
                        <div className="dz-kpi">
                            <span className={`dz-kpi__icon ${k.tone}`}><i className={`bi ${k.icon}`}></i></span>
                            <span className="min-w-0"><span className="dz-kpi__value d-block">{k.value}</span><span className="dz-kpi__label">{k.label}</span></span>
                        </div>
                    </div>
                ))}
            </div>

            <section className="dz-panel">
                <div className="dz-panel__head"><h2><i className="bi bi-list-check me-2"></i>Para fazer</h2></div>
                {todo.length === 0 ? (
                    <div className="dz-panel__body text-success small"><i className="bi bi-check2-circle me-1"></i>Está tudo em dia. Bom trabalho!</div>
                ) : (
                    <div className="dz-panel__body d-grid gap-2">
                        {todo.map((t) => (
                            <Link key={t.text} to={t.to} className="d-flex align-items-center gap-3 text-decoration-none text-body p-2 rounded-3 border">
                                <span className={`dz-kpi__icon ${t.tone}`} style={{ width: 36, height: 36, fontSize: "1rem" }}><i className={`bi ${t.icon}`}></i></span>
                                <span className="fw-semibold flex-grow-1">{t.text}</span>
                                <i className="bi bi-chevron-right text-muted"></i>
                            </Link>
                        ))}
                    </div>
                )}
            </section>

            <div className="row g-3">
                <div className="col-xl-7">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Vendas — últimos 14 dias</h2><small className="text-muted">{last14.o} pedido(s) · {formatCurrency(last14.v)}</small></div>
                        <div className="dz-panel__body"><SalesChart series={s.series} /></div>
                    </section>
                </div>
                <div className="col-xl-5">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Mais vendidos</h2><Link to="/seller/products" className="small">Produtos</Link></div>
                        {s.topProducts.length === 0 ? (
                            <div className="dz-empty py-4"><i className="bi bi-graph-up"></i>Ainda sem vendas.</div>
                        ) : s.topProducts.map((p, i) => (
                            <Link key={p.id} to={`/product/${p.id}`} className="d-flex align-items-center gap-2 px-3 py-2 border-bottom text-decoration-none text-body">
                                <span className="text-muted fw-bold" style={{ width: 16 }}>{i + 1}</span>
                                <img src={p.image || PLACEHOLDER_IMG} alt="" className="dz-thumb" style={{ width: 36, height: 36 }} />
                                <span className="small text-truncate flex-grow-1">{p.name}</span>
                                <span className="text-end small text-nowrap"><strong>{p.sold}</strong> vend.<br /><span className="text-muted">{formatCurrency(p.value)}</span></span>
                            </Link>
                        ))}
                    </section>
                </div>
            </div>

            <div className="row g-3">
                <div className="col-xl-8">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Pedidos recentes</h2><Link to="/seller/orders" className="small">Ver todos</Link></div>
                        {s.recentOrders.length === 0 ? (
                            <div className="dz-empty py-4"><i className="bi bi-inbox"></i>Ainda não recebeu pedidos. Partilhe a sua loja!</div>
                        ) : (
                            <div className="table-responsive">
                                <table className="dz-table">
                                    <tbody>
                                        {s.recentOrders.map((o) => (
                                            <tr key={o.id}>
                                                <td><Link to="/seller/orders" className="fw-bold">#{o.id}</Link><small className="d-block text-muted">{formatDateTime(o.createdAt)}</small></td>
                                                <td><div>{o.customerName}</div><small className="text-muted text-truncate d-inline-block" style={{ maxWidth: 220 }}>{o.items.map((i) => `${i.quantity}× ${i.productName}`).join(", ")}</small></td>
                                                <td className="text-end fw-semibold">{formatCurrency(o.total)}</td>
                                                <td className="text-end"><StatusBadge status={o.status} short /></td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        )}
                    </section>
                </div>
                <div className="col-xl-4">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Stock baixo</h2></div>
                        {s.lowStock.length === 0 ? (
                            <div className="dz-panel__body small text-success"><i className="bi bi-check2-circle me-1"></i>Stock em dia.</div>
                        ) : s.lowStock.map((p) => (
                            <div key={p.id} className="d-flex align-items-center gap-2 px-3 py-2 border-bottom">
                                <img src={p.image || PLACEHOLDER_IMG} alt="" className="dz-thumb" style={{ width: 36, height: 36 }} />
                                <span className="small text-truncate flex-grow-1">{p.name}</span>
                                <span className={`dz-status ${p.stock <= 0 ? "dz-tone-red" : "dz-tone-orange"}`}>{p.stock <= 0 ? "Esgotado" : `${p.stock} un.`}</span>
                            </div>
                        ))}
                    </section>
                </div>
            </div>
        </div>
    );
}

export default SellerDashboard;
