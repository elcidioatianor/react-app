import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { formatCurrency } from "../../services/format";
import { SupportInbox } from "../../components/SupportInbox";
import { openAssistant } from "../../services/assistant";

const EXAMPLE = `Horário: segunda a sábado, 8h–18h.
Entregas: Maputo e Matola em 24h; resto do país 3–5 dias úteis.
Garantia: 12 meses em electrodomésticos (guardar a fatura).
Trocas: até 7 dias, produto na embalagem original.
Para encomendas acima de 20 unidades, sugerir "Pedir cotação".`;

/** Pacote pago "Assistente IA da loja": activação, instruções, consumo e caixa de atendimento. */
export function SellerAssistant() {
    const { addNotification } = useNotification();
    const { data, loading, setData } = useLoader("/assistant/plan");
    const { data: store } = useLoader("/stores/my-store");
    const plan = data?.plan;
    const [instructions, setInstructions] = useState("");
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (plan) setInstructions(plan.instructions || ""); }, [plan?.instructions]); // eslint-disable-line react-hooks/exhaustive-deps

    const run = async (fn, ok) => {
        setBusy(true);
        try { const r = await fn(); setData(r); if (ok) addNotification(ok, "success"); } catch (e) { addNotification(errorMessage(e), "error"); } finally { setBusy(false); }
    };

    if (loading && !plan) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (!plan) return <div className="dz-empty">Sem loja.</div>;
    const until = plan.until ? new Date(plan.until).toLocaleDateString("pt-PT") : null;
    const usedPct = plan.quota ? Math.min(100, Math.round((plan.used / plan.quota) * 100)) : 0;

    return (
        <div className="d-grid gap-3">
            <section className="dz-panel">
                <div className="dz-panel__head d-flex align-items-center gap-2">
                    <h2 className="mb-0 flex-grow-1"><i className="bi bi-stars me-2"></i>Assistente IA da loja</h2>
                    {plan.active ? <span className="badge bg-success">Activo até {until}</span> : <span className="badge bg-secondary">Inactivo</span>}
                </div>
                <div className="dz-panel__body">
                    <div className="row g-3 align-items-center">
                        <div className="col-md-7 small">
                            <p className="mb-2">Um assistente virtual que responde aos seus clientes <strong>24 horas por dia</strong>, conhece o seu catálogo, preços e stock, e segue as suas instruções (horários, entregas, garantias). Quando não sabe ou o cliente pede, passa a conversa para si.</p>
                            <ul className="mb-2 text-muted">
                                <li>Mostra os seus produtos em cartões clicáveis e sugere cotações para grandes quantidades.</li>
                                <li>Nunca inventa preços nem promete descontos; nunca pede PIN ou senhas.</li>
                                <li>{plan.quota.toLocaleString("pt-PT")} respostas por mês incluídas.</li>
                            </ul>
                            {plan.mode === "simulated" && <div className="alert alert-warning py-2 mb-0"><i className="bi bi-cone-striped me-1"></i>Servidor de testes: a IA ainda não está ligada; o assistente responde por palavras-chave.</div>}
                        </div>
                        <div className="col-md-5">
                            <div className="border rounded-3 p-3 text-center">
                                <div className="fs-3 fw-bold" style={{ color: "var(--dz-orange)" }}>{formatCurrency(plan.price)}<small className="fs-6 text-muted">/mês</small></div>
                                <small className="text-muted d-block mb-2">Pago com o saldo disponível da carteira ({formatCurrency(plan.available)})</small>
                                {!plan.platformEnabled ? <div className="small text-muted">Temporariamente indisponível.</div> : (
                                    <div className="d-grid gap-2">
                                        {!plan.trialUsed && <button type="button" className="btn btn-dz" disabled={busy} onClick={() => run(() => http.post("/assistant/plan/subscribe", { trial: true }), `Período experimental de ${plan.trialDays} dias activado.`)}>Experimentar {plan.trialDays} dias grátis</button>}
                                        <button type="button" className={`btn ${plan.trialUsed ? "btn-dz" : "btn-outline-secondary"}`} disabled={busy || plan.available < plan.price} onClick={() => run(() => http.post("/assistant/plan/subscribe", {}), "Pacote activado por mais 30 dias.")}>
                                            {plan.active ? "Renovar +30 dias" : "Activar 30 dias"}
                                        </button>
                                        {plan.available < plan.price && <small className="text-muted">Saldo insuficiente. <Link to="/seller/wallet">Ver carteira</Link> ou peça activação à equipa DUBANING.</small>}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                    {plan.active && (
                        <div className="mt-3">
                            <div className="d-flex justify-content-between small"><span>Respostas este mês</span><span>{plan.used} / {plan.quota}</span></div>
                            <div className="progress" style={{ height: 6 }}><div className={`progress-bar ${usedPct > 90 ? "bg-danger" : "bg-success"}`} style={{ width: `${usedPct}%` }} /></div>
                            {usedPct >= 100 && <small className="text-muted">Quota esgotada: o assistente responde por palavras-chave até ao próximo mês.</small>}
                        </div>
                    )}
                </div>
            </section>

            <section className="dz-panel">
                <div className="dz-panel__head d-flex align-items-center gap-2">
                    <h2 className="mb-0 flex-grow-1">Instruções para o assistente</h2>
                    <div className="form-check form-switch mb-0">
                        <input className="form-check-input" type="checkbox" id="ai-on" checked={plan.enabled} disabled={busy} onChange={(e) => run(() => http.put("/assistant/plan", { enabled: e.target.checked }), e.target.checked ? "Assistente ligado." : "Assistente desligado.")} />
                        <label className="form-check-label small" htmlFor="ai-on">Ligado</label>
                    </div>
                </div>
                <div className="dz-panel__body">
                    <p className="small text-muted">O assistente já conhece os seus produtos. Escreva aqui o que ele deve saber sobre a loja. Não inclua dados pessoais nem senhas.</p>
                    <textarea className="form-control" rows={7} maxLength={4000} placeholder={EXAMPLE} value={instructions} onChange={(e) => setInstructions(e.target.value)} aria-label="Instruções" />
                    <div className="d-flex align-items-center gap-2 mt-2">
                        <small className="text-muted">{instructions.length}/4000</small>
                        {plan.active && store?.id && <button type="button" className="btn btn-sm btn-outline-secondary ms-auto" onClick={() => openAssistant({ scope: "store", storeId: store.id, storeName: store.name })}><i className="bi bi-play me-1"></i>Testar</button>}
                        <button type="button" className={`btn btn-sm btn-dz px-3 ${plan.active && store?.id ? "" : "ms-auto"}`} disabled={busy} onClick={() => run(() => http.put("/assistant/plan", { instructions }), "Instruções guardadas.")}>Guardar</button>
                    </div>
                </div>
            </section>

            <section className="dz-panel">
                <div className="dz-panel__head"><h2><i className="bi bi-headset me-2"></i>Conversas com clientes</h2></div>
                <div className="dz-panel__body"><SupportInbox scope="store" /></div>
            </section>
        </div>
    );
}

export default SellerAssistant;
