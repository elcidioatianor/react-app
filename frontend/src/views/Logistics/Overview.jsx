import { Link } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { formatCurrency } from "../../services/format";
import { ORDER_STATUS, CARRIER_TYPES } from "../../constants/orders";

export function LogisticsOverview() {
    const { data, loading, error } = useLoader("/logistics/summary");
    if (loading && !data) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (error) return <div className="alert alert-danger">{error}</div>;
    const { carrier: c, stats: s } = data;
    const total = Object.values(s.byStatus).reduce((a, b) => a + b, 0);

    return (
        <div className="d-grid gap-3">
            <div className="dz-page-head mb-0">
                <div><h1>{c.name}</h1><p>{CARRIER_TYPES[c.type]?.label} · {c.provinces?.length ? c.provinces.join(", ") : "Todo o país"}</p></div>
                <Link to="/logistics/shipments?scope=unassigned" className="btn btn-dz px-4"><i className="bi bi-person-plus me-1"></i>Atribuir envios</Link>
            </div>
            {c.status !== "active" && <div className="alert alert-warning mb-0"><i className="bi bi-hourglass-split me-2"></i>{c.status === "pending" ? "A sua candidatura está em análise. Ainda não recebe envios." : "A parceria está suspensa. Contacte a equipa DUBANING."}</div>}

            <div className="row g-3">
                {[
                    ["bi-box-seam", "dz-tone-orange", s.active, "Envios em curso"],
                    ["bi-house-check", "dz-tone-green", s.deliveredToday, "Entregues hoje"],
                    ["bi-stopwatch", "dz-tone-blue", s.onTimeRate != null ? `${s.onTimeRate}%` : "—", "Dentro do prazo (30 d)"],
                    ["bi-cash-stack", "dz-tone-purple", formatCurrency(s.revenue30), "Portes faturados (30 d)"],
                ].map(([i, t, v, l]) => (
                    <div className="col-6 col-xl-3" key={l}><div className="dz-kpi"><span className={`dz-kpi__icon ${t}`}><i className={`bi ${i}`}></i></span><span><span className="dz-kpi__value d-block">{v}</span><span className="dz-kpi__label">{l}</span></span></div></div>
                ))}
            </div>

            <div className="row g-3">
                <div className="col-lg-6">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Envios por estado</h2></div>
                        <div className="dz-panel__body d-grid gap-2">
                            {Object.entries(ORDER_STATUS).map(([k, v]) => {
                                const n = s.byStatus[k] || 0;
                                return (
                                    <div key={k}>
                                        <div className="d-flex justify-content-between small mb-1"><span>{v.label}</span><strong>{n}</strong></div>
                                        <div style={{ height: 6, background: "var(--dz-line)", borderRadius: 6 }}><div style={{ width: `${total ? (n / total) * 100 : 0}%`, height: "100%", background: v.color, borderRadius: 6 }} /></div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                </div>
                <div className="col-lg-6">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Últimos 30 dias</h2></div>
                        <div className="dz-panel__body d-grid gap-3">
                            {[
                                ["bi-check2-all text-success", `${s.delivered30} entregas concluídas`],
                                ["bi-exclamation-triangle text-warning", `${s.failed30} tentativa(s) sem sucesso`],
                                ["bi-x-circle text-danger", `${s.cancelled30} envio(s) cancelados`],
                                ["bi-person-badge text-primary", `${s.couriers} estafeta(s) activos`],
                            ].map(([i, t]) => <div key={t} className="d-flex align-items-center gap-2"><i className={`bi ${i} fs-5`}></i>{t}</div>)}
                            <Link to="/logistics/couriers" className="small">Gerir estafetas <i className="bi bi-arrow-right"></i></Link>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}

export default LogisticsOverview;
