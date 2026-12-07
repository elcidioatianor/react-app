import { Link } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { formatCurrency } from "../../services/format";
import { ORDER_STATUS } from "../../constants/orders";

function Bars({ series }) {
    const max = Math.max(1, ...series.map((s) => s.value));
    return (
        <div>
            <div className="d-flex align-items-end gap-1" style={{ height: 180 }} role="img" aria-label="Valor de vendas por dia nos últimos 14 dias">
                {series.map((s) => (
                    <div key={s.day} className="flex-fill d-flex flex-column justify-content-end align-items-center h-100" title={`${new Date(s.day).toLocaleDateString("pt-PT", { day: "numeric", month: "short" })}: ${formatCurrency(s.value)} · ${s.orders} pedido(s)`}>
                        <div style={{ width: "100%", maxWidth: 28, height: `${(s.value / max) * 100}%`, minHeight: s.value ? 4 : 2, background: s.value ? "var(--dz-orange)" : "var(--dz-line)", borderRadius: "6px 6px 0 0" }} />
                    </div>
                ))}
            </div>
            <div className="d-flex gap-1 mt-1">
                {series.map((s, i) => (
                    <small key={s.day} className="flex-fill text-center text-muted" style={{ fontSize: ".65rem" }}>{i % 2 === 0 ? new Date(s.day).getDate() : ""}</small>
                ))}
            </div>
        </div>
    );
}

export function AdminOverview() {
    const { data: s, loading, error } = useLoader("/admin/stats");
    if (loading && !s) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (error) return <div className="alert alert-danger">{error}</div>;

    const totalOrders = Object.values(s.orders).reduce((a, o) => a + o.count, 0);
    const stats = [
        { icon: "bi-cash-stack", tone: "dz-tone-green", value: formatCurrency(s.gmv), label: "Vendas entregues (GMV)" },
        { icon: "bi-percent", tone: "dz-tone-orange", value: formatCurrency(s.commission), label: `Comissão estimada (${Math.round(s.commissionRate * 100)}%)` },
        { icon: "bi-bag", tone: "dz-tone-blue", value: totalOrders, label: "Pedidos totais" },
        { icon: "bi-people", tone: "dz-tone-purple", value: Object.values(s.users).reduce((a, b) => a + b, 0), label: `Utilizadores · ${s.users.seller || 0} vendedores` },
    ];

    return (
        <div className="d-grid gap-3">
            <div className="dz-page-head mb-0"><div><h1>Visão geral</h1><p>Saúde do marketplace em tempo real.</p></div></div>

            {(s.pending.unverifiedStores > 0 || s.pending.newOrders > 0) && (
                <div className="d-flex flex-wrap gap-2">
                    {s.pending.unverifiedStores > 0 && <Link to="/admin/stores?verified=0" className="dz-chip text-decoration-none"><i className="bi bi-patch-question"></i>{s.pending.unverifiedStores} loja(s) por verificar</Link>}
                    {s.pending.newOrders > 0 && <Link to="/admin/orders?status=novo" className="dz-chip text-decoration-none"><i className="bi bi-hourglass-split"></i>{s.pending.newOrders} pedido(s) por confirmar</Link>}
                </div>
            )}

            <div className="row g-3">
                {stats.map((x) => (
                    <div className="col-6 col-xl-3" key={x.label}>
                        <div className="dz-kpi">
                            <span className={`dz-kpi__icon ${x.tone}`}><i className={`bi ${x.icon}`}></i></span>
                            <span className="min-w-0"><span className="dz-kpi__value d-block text-truncate">{x.value}</span><span className="dz-kpi__label">{x.label}</span></span>
                        </div>
                    </div>
                ))}
            </div>

            <div className="row g-3">
                <div className="col-lg-8">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Vendas nos últimos 14 dias</h2><small className="text-muted">{s.series.reduce((a, d) => a + d.orders, 0)} pedidos · {formatCurrency(s.series.reduce((a, d) => a + d.value, 0))}</small></div>
                        <div className="dz-panel__body"><Bars series={s.series} /></div>
                    </section>
                </div>
                <div className="col-lg-4">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Pedidos por estado</h2></div>
                        <div className="dz-panel__body d-grid gap-2">
                            {Object.entries(ORDER_STATUS).map(([k, v]) => {
                                const n = s.orders[k]?.count || 0;
                                return (
                                    <Link key={k} to={`/admin/orders?status=${k}`} className="text-decoration-none text-body">
                                        <div className="d-flex justify-content-between small mb-1"><span>{v.label}</span><strong>{n}</strong></div>
                                        <div style={{ height: 6, background: "var(--dz-line)", borderRadius: 6 }}>
                                            <div style={{ width: `${totalOrders ? (n / totalOrders) * 100 : 0}%`, height: "100%", background: v.color, borderRadius: 6 }} />
                                        </div>
                                    </Link>
                                );
                            })}
                        </div>
                    </section>
                </div>
            </div>

            <div className="row g-3">
                <div className="col-lg-6">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Top lojas</h2><Link to="/admin/stores" className="small">Ver todas</Link></div>
                        <table className="dz-table">
                            <tbody>
                                {s.topStores.map((t, i) => (
                                    <tr key={t.storeId}>
                                        <td style={{ width: 32 }} className="text-muted fw-bold">{i + 1}</td>
                                        <td><Link to={`/store/${t.storeId}`} className="fw-semibold text-body">{t.name}</Link><small className="d-block text-muted">{t.city}</small></td>
                                        <td className="text-end"><strong>{formatCurrency(t.value)}</strong><small className="d-block text-muted">{t.orders} pedidos</small></td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </section>
                </div>
                <div className="col-lg-6">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Catálogo e comunidade</h2></div>
                        <div className="dz-panel__body row g-3 text-center">
                            {[
                                ["Lojas", s.stores.total, `${s.stores.verified} verificadas`],
                                ["Produtos activos", s.products, ""],
                                ["Clientes", s.users.client || 0, ""],
                                ["Estafetas", s.users.courier || 0, ""],
                            ].map(([l, v, sub]) => (
                                <div className="col-6" key={l}>
                                    <div className="p-3 rounded-3" style={{ background: "var(--dz-bg)" }}>
                                        <div className="dz-kpi__value">{v}</div>
                                        <div className="dz-kpi__label">{l}</div>
                                        {sub && <small className="text-success">{sub}</small>}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}

export default AdminOverview;
