import { useState } from "react";
import { Link } from "react-router-dom";
import { useAdminList } from "./useAdminList";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { Pager } from "../../components/Pager";
import { StatusBadge } from "../../components/StatusBadge";
import { formatCurrency } from "../../services/format";
import { formatDateTime } from "../../services/orders";
import { ORDER_STATUS, PAYMENT_LABELS, PAYMENT_STATUS, CARRIER_TYPES } from "../../constants/orders";

export function AdminOrders() {
    const { data, loading, reload, params, setParam } = useAdminList("/admin/orders");
    const { addNotification } = useNotification();
    const [q, setQ] = useState(params.get("q") || "");

    const force = async (o, status) => {
        const note = window.prompt(`Mudar o pedido #${o.id} para "${ORDER_STATUS[status].label}". Nota (fica no histórico e é enviada ao cliente):`, "Intervenção da equipa DUBANING");
        if (note === null) return;
        try {
            await http.patch(`/admin/orders/${o.id}/status`, { status, note });
            addNotification("Pedido actualizado", "success");
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        }
    };

    return (
        <div>
            <div className="dz-page-head"><div><h1>Pedidos</h1><p>Todos os pedidos do marketplace — use para resolver disputas.</p></div></div>
            <div className="dz-panel overflow-hidden">
                <div className="dz-panel__head">
                    <form className="d-flex gap-2" onSubmit={(e) => { e.preventDefault(); setParam("q", q.trim()); }}>
                        <input type="search" className="form-control form-control-sm" placeholder="Nº, cliente ou código DZ…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar pedidos" />
                        <button className="btn btn-sm btn-outline-secondary"><i className="bi bi-search"></i></button>
                    </form>
                    <select className="form-select form-select-sm" style={{ width: "auto" }} value={params.get("status") || ""} onChange={(e) => setParam("status", e.target.value)} aria-label="Filtrar por estado">
                        <option value="">Todos os estados</option>
                        {Object.entries(ORDER_STATUS).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                </div>
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Pedido</th><th>Cliente</th><th>Loja</th><th>Envio</th><th>Pagamento</th><th className="text-end">Total</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan="8" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                                : !data?.items.length ? <tr><td colSpan="8"><div className="dz-empty"><i className="bi bi-inbox"></i>Nenhum pedido.</div></td></tr>
                                : data.items.map((o) => (
                                    <tr key={o.id}>
                                        <td><div className="fw-bold">#{o.id}</div><Link to={`/track/${o.trackingCode}`} className="small font-monospace">{o.trackingCode}</Link><small className="d-block text-muted">{formatDateTime(o.createdAt)}</small></td>
                                        <td><div>{o.customerName}</div><small className="text-muted">{o.deliveryCity}</small></td>
                                        <td><Link to={`/store/${o.store?.id}`} className="small">{o.store?.name}</Link></td>
                                        <td><small><i className={`bi ${CARRIER_TYPES[o.carrier?.type]?.icon || "bi-truck"} me-1`}></i>{o.carrier?.name || "—"}</small>{o.courier && <small className="d-block text-muted">{o.courier.name}</small>}</td>
                                        <td><small>{PAYMENT_LABELS[o.paymentMethod]}</small><small className="d-block" style={{ color: PAYMENT_STATUS[o.paymentStatus]?.color }}>{PAYMENT_STATUS[o.paymentStatus]?.label}</small></td>
                                        <td className="text-end fw-semibold">{formatCurrency(o.total)}</td>
                                        <td><StatusBadge status={o.status} short /></td>
                                        <td className="text-end">
                                            <select className="form-select form-select-sm" style={{ width: 140 }} value="" onChange={(e) => e.target.value && force(o, e.target.value)} aria-label={`Intervir no pedido ${o.id}`}>
                                                <option value="">Intervir…</option>
                                                {Object.entries(ORDER_STATUS).filter(([k]) => k !== o.status).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                                            </select>
                                        </td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
                {data && <Pager page={data.page} pages={data.pages} onPage={(p) => setParam("page", String(p))} />}
            </div>
        </div>
    );
}

export default AdminOrders;
