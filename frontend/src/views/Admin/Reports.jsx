import { useState } from "react";
import { Link } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { formatDateTime } from "../../services/orders";

export function AdminReports() {
    const [status, setStatus] = useState("open");
    const { data, loading, reload } = useLoader(`/admin/reports?status=${status}`);
    const { addNotification } = useNotification();
    const resolve = async (r, outcome, suspend) => {
        const resolution = window.prompt(suspend ? "Motivo da suspensão:" : "Nota (opcional):", "") ?? null;
        if (resolution === null) return;
        try {
            await http.post(`/admin/reports/${r.id}/resolve`, { status: outcome, resolution, suspend });
            addNotification(suspend ? "Suspenso e denúncia resolvida." : "Denúncia fechada.", "success");
            reload();
        } catch (e) {
            addNotification(errorMessage(e), "error");
        }
    };
    return (
        <div>
            <div className="dz-page-head"><div><h1>Denúncias</h1><p>Produtos e lojas denunciados pelos utilizadores (fraude, falsificações, produtos proibidos…).</p></div></div>
            <div className="d-flex gap-2 mb-2">{[["open", "Abertas"], ["resolved", "Resolvidas"], ["dismissed", "Arquivadas"]].map(([k, l]) => <button key={k} className={`btn btn-sm ${status === k ? "btn-dz" : "btn-light"}`} onClick={() => setStatus(k)}>{l}</button>)}</div>
            <div className="dz-panel overflow-hidden"><div className="table-responsive">
                <table className="dz-table">
                    <thead><tr><th>Data</th><th>Alvo</th><th>Motivo</th><th>Denunciado por</th><th></th></tr></thead>
                    <tbody>
                        {loading && !data ? <tr><td colSpan="5" className="text-center py-4"><span className="spinner-border text-secondary" /></td></tr>
                            : !data?.length ? <tr><td colSpan="5"><div className="dz-empty py-3"><i className="bi bi-flag"></i>Sem denúncias.</div></td></tr>
                            : data.map((r) => (
                                <tr key={r.id}>
                                    <td className="small">{formatDateTime(r.createdAt)}</td>
                                    <td><Link to={r.targetType === "product" ? `/product/${r.targetId}` : `/store/${r.targetId}`} target="_blank">{r.targetName || `#${r.targetId}`}</Link><div className="small text-muted">{r.targetType === "product" ? "Produto" : "Loja"}{r.targetActive === false ? " · suspenso" : ""}</div></td>
                                    <td><strong className="small">{r.reasonLabel}</strong>{r.details && <div className="small text-muted">{r.details}</div>}{r.resolution && <div className="small text-success">{r.resolution}</div>}</td>
                                    <td className="small">{r.reporter?.name}</td>
                                    <td className="text-end text-nowrap">{r.status === "open" && <>
                                        <button className="btn btn-sm btn-outline-danger me-1" onClick={() => resolve(r, "resolved", true)}>Suspender</button>
                                        <button className="btn btn-sm btn-light" onClick={() => resolve(r, "dismissed", false)}>Arquivar</button>
                                    </>}</td>
                                </tr>
                            ))}
                    </tbody>
                </table>
            </div></div>
        </div>
    );
}

export default AdminReports;
