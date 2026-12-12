import { useState } from "react";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { SupportInbox } from "../../components/SupportInbox";

/** Atendimento: conversas do assistente público passadas para a equipa + uso da IA e pacotes das lojas. */
export function AdminSupport() {
    const { addNotification } = useNotification();
    const { data: usage, reload } = useLoader("/assistant/admin/usage");
    const [storeId, setStoreId] = useState("");
    const [days, setDays] = useState(30);
    const [busy, setBusy] = useState(false);
    const tokens = (n) => Number(n || 0).toLocaleString("pt-PT");

    const grant = async () => {
        setBusy(true);
        try {
            const r = await http.post(`/assistant/admin/stores/${storeId}/plan`, { days: Number(days) });
            addNotification(r.active ? `Pacote activo até ${new Date(r.aiPlanUntil).toLocaleDateString("pt-PT")}.` : "Pacote desactivado.", "success");
            reload();
        } catch (e) { addNotification(errorMessage(e), "error"); } finally { setBusy(false); }
    };

    return (
        <div className="d-grid gap-3">
            <section className="dz-panel">
                <div className="dz-panel__head"><h2><i className="bi bi-headset me-2"></i>Atendimento (assistente público)</h2></div>
                <div className="dz-panel__body">
                    <p className="small text-muted">Conversas em que o cliente pediu uma pessoa ou o bot não soube responder. Responda aqui: o cliente vê a resposta no assistente e recebe notificação.</p>
                    <SupportInbox scope="platform" />
                </div>
            </section>

            <section className="dz-panel">
                <div className="dz-panel__head d-flex align-items-center gap-2">
                    <h2 className="mb-0 flex-grow-1"><i className="bi bi-stars me-2"></i>Uso da IA · {usage?.month}</h2>
                    {usage && <span className={`badge ${usage.provider === "simulated" ? "bg-warning text-dark" : "bg-success"}`}>{usage.provider === "simulated" ? "Modo simulado (sem chave)" : `${usage.provider} · ${usage.model}`}</span>}
                </div>
                <div className="dz-panel__body">
                    <div className="table-responsive">
                        <table className="table table-sm small align-middle">
                            <thead><tr><th>Âmbito</th><th className="text-end">Respostas</th><th className="text-end">Tokens entrada</th><th className="text-end">Em cache</th><th className="text-end">Tokens saída</th></tr></thead>
                            <tbody>
                                {!usage?.usage?.length ? <tr><td colSpan={5} className="text-muted text-center py-3">Sem uso este mês.</td></tr> : usage.usage.map((u) => (
                                    <tr key={u.storeId}><td>{u.store}</td><td className="text-end">{u.replies}</td><td className="text-end">{tokens(u.inputTokens)}</td><td className="text-end">{tokens(u.cachedTokens)}</td><td className="text-end">{tokens(u.outputTokens)}</td></tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    <h3 className="h6 fw-bold mt-3">Lojas com pacote activo ({usage?.activeStores?.length || 0})</h3>
                    <div className="small mb-3">{usage?.activeStores?.map((s) => <span key={s.id} className="dz-chip me-1 mb-1">#{s.id} {s.name} · até {new Date(s.aiPlanUntil).toLocaleDateString("pt-PT")}</span>) || "—"}</div>
                    <div className="d-flex flex-wrap gap-2 align-items-end small">
                        <div><label className="form-label mb-0" htmlFor="ai-store">ID da loja</label><input id="ai-store" className="form-control form-control-sm" style={{ width: 110 }} value={storeId} onChange={(e) => setStoreId(e.target.value.replace(/\D/g, ""))} /></div>
                        <div><label className="form-label mb-0" htmlFor="ai-days">Dias (0 = desactivar)</label><input id="ai-days" type="number" min="0" max="366" className="form-control form-control-sm" style={{ width: 130 }} value={days} onChange={(e) => setDays(e.target.value)} /></div>
                        <button type="button" className="btn btn-sm btn-dz" disabled={busy || !storeId} onClick={grant}>Activar / prolongar pacote</button>
                        <span className="text-muted">Para lojas que pagaram por transferência ou cortesias. Fica registado na auditoria.</span>
                    </div>
                </div>
            </section>
        </div>
    );
}

export default AdminSupport;
