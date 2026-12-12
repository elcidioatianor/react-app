import { useState } from "react";
import { useLoader } from "../../hooks/useLoader";
import { formatDateTime } from "../../services/orders";

const PRETTY = {
    "payout.approve": "Aprovou levantamento", "payout.reject": "Recusou levantamento", "payout.mark_paid": "Marcou levantamento pago", "payout.mark_failed": "Marcou levantamento falhado", "payout.request": "Pediu levantamento",
    "payment.confirm": "Confirmou transferência", "payment.reject": "Rejeitou transferência", "cod.confirm": "Confirmou depósito", "cod.reject": "Recusou depósito", "cod.submit": "Registou depósito",
    "ledger.adjust": "Ajuste no livro-razão", "order.force_status": "Alterou estado de pedido", "order.cancel": "Cancelou pedido",
    "payout_account.add": "Adicionou conta de levantamento", "payout_account.remove": "Removeu conta de levantamento",
    "coupon.create": "Criou cupão", "coupon.update": "Alterou cupão", "report.resolve": "Resolveu denúncia",
};

export function AdminAudit() {
    const [prefix, setPrefix] = useState("");
    const { data, loading } = useLoader(`/admin/audit?limit=300${prefix ? `&action=${prefix}` : ""}`);
    return (
        <div>
            <div className="dz-page-head"><div><h1>Auditoria</h1><p>Registo das acções sensíveis: dinheiro, pedidos, contas de levantamento e alterações feitas por administradores. Não pode ser alterado.</p></div></div>
            <div className="d-flex gap-2 mb-2 flex-wrap">{[["", "Tudo"], ["payout", "Levantamentos"], ["payment", "Pagamentos"], ["cod", "Depósitos"], ["ledger", "Ajustes"], ["order", "Pedidos"], ["admin", "Admin"]].map(([k, l]) => <button key={k} className={`btn btn-sm ${prefix === k ? "btn-dz" : "btn-light"}`} onClick={() => setPrefix(k)}>{l}</button>)}</div>
            <div className="dz-panel overflow-hidden"><div className="table-responsive">
                <table className="dz-table">
                    <thead><tr><th>Quando</th><th>Quem</th><th>Acção</th><th>Alvo</th><th>Detalhes</th></tr></thead>
                    <tbody>
                        {loading && !data ? <tr><td colSpan="5" className="text-center py-4"><span className="spinner-border text-secondary" /></td></tr>
                            : !data?.length ? <tr><td colSpan="5"><div className="dz-empty py-3"><i className="bi bi-journal-check"></i>Sem registos.</div></td></tr>
                            : data.map((a) => (
                                <tr key={a.id}>
                                    <td className="small text-nowrap">{formatDateTime(a.createdAt)}</td>
                                    <td className="small">{a.actor?.name || "Sistema"}<div className="text-muted">{a.actorRole}</div></td>
                                    <td className="small">{PRETTY[a.action] || a.action}</td>
                                    <td className="small">{a.entity}{a.entityId ? ` #${a.entityId}` : ""}</td>
                                    <td className="small text-muted font-monospace" style={{ maxWidth: 360, whiteSpace: "normal", wordBreak: "break-word" }}>{a.details ? JSON.stringify(a.details) : ""}</td>
                                </tr>
                            ))}
                    </tbody>
                </table>
            </div></div>
        </div>
    );
}

export default AdminAudit;
