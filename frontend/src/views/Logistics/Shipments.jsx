import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { StatusBadge } from "../../components/StatusBadge";
import { formatCurrency, formatPhone } from "../../services/format";
import { formatDate, formatDateTime } from "../../services/orders";

const SCOPES = [
    { key: "active", label: "Em curso" },
    { key: "unassigned", label: "Sem estafeta" },
    { key: "done", label: "Concluídos" },
    { key: "all", label: "Todos" },
];

export function LogisticsShipments() {
    const [params, setParams] = useSearchParams();
    const scope = params.get("scope") || "active";
    const [q, setQ] = useState("");
    const { data, loading, reload } = useLoader(`/logistics/shipments?scope=${scope}${q ? `&q=${encodeURIComponent(q)}` : ""}`);
    const { data: couriers } = useLoader("/logistics/couriers");
    const { addNotification } = useNotification();
    const active = (couriers || []).filter((c) => !c.isSuspended);

    const assign = async (order, courierId) => {
        if (!courierId) return;
        try {
            await http.patch(`/logistics/shipments/${order.id}/courier`, { courierId: Number(courierId) });
            addNotification(`Envio #${order.id} atribuído`, "success");
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        }
    };

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Envios</h1><p>Encomendas que os clientes escolheram enviar com a sua empresa.</p></div>
                <input type="search" className="form-control" style={{ maxWidth: 260 }} placeholder="Código DZ, nº ou cidade" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar envios" />
            </div>
            <div className="dz-account__tabs mb-3">
                {SCOPES.map((s) => <button key={s.key} className={`dz-pill-btn ${scope === s.key ? "active" : ""}`} onClick={() => setParams(s.key === "active" ? {} : { scope: s.key })}>{s.label}</button>)}
            </div>
            <div className="dz-panel overflow-hidden">
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Envio</th><th>Recolha</th><th>Entrega</th><th>Previsto</th><th className="text-end">Portes</th><th>Estado</th><th>Estafeta</th></tr></thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan="7" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                                : !data?.length ? <tr><td colSpan="7"><div className="dz-empty"><i className="bi bi-inbox"></i>Sem envios nesta lista.</div></td></tr>
                                : data.map((o) => {
                                    const late = o.estimatedDelivery && !["entregue", "cancelado"].includes(o.status) && new Date(o.estimatedDelivery) < new Date();
                                    return (
                                        <tr key={o.id}>
                                            <td><Link to={`/track/${o.trackingCode}`} className="font-monospace small fw-semibold">{o.trackingCode}</Link><small className="d-block text-muted">#{o.id} · {formatDateTime(o.createdAt)} · {o.items.reduce((a, i) => a + i.quantity, 0)} vol.</small></td>
                                            <td className="small"><div className="fw-semibold">{o.store?.name}</div><span className="text-muted">{o.store?.address || o.store?.city}</span>{o.store?.phone && <div><a href={`tel:+258${o.store.phone}`}>{formatPhone(o.store.phone)}</a></div>}</td>
                                            <td className="small"><div className="fw-semibold">{o.customerName}</div><span className="text-muted">{o.deliveryCity}, {o.deliveryProvince}</span></td>
                                            <td className={`small ${late ? "text-danger fw-semibold" : ""}`}>{formatDate(o.estimatedDelivery)}{late && <div><i className="bi bi-exclamation-circle me-1"></i>Atrasado</div>}</td>
                                            <td className="text-end small">{formatCurrency(o.shippingFee)}</td>
                                            <td><StatusBadge status={o.status} short /></td>
                                            <td style={{ minWidth: 170 }}>
                                                {["entregue", "cancelado"].includes(o.status) ? <small>{o.courier?.name || "—"}</small> : (
                                                    <select className={`form-select form-select-sm ${!o.courier ? "border-warning" : ""}`} value={o.courier?.id || ""} onChange={(e) => assign(o, e.target.value)} aria-label={`Estafeta do envio ${o.id}`}>
                                                        <option value="">{active.length ? "Atribuir…" : "Sem estafetas"}</option>
                                                        {active.map((c) => <option key={c.id} value={c.id}>{c.name} ({c.active} em curso)</option>)}
                                                    </select>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}

export default LogisticsShipments;
