import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "react-bootstrap";
import { useLoader } from "../hooks/useLoader";
import { http, errorMessage } from "../services/api";
import { useNotification } from "../contexts/NotificationContext";
import { formatCurrency, formatPhone } from "../services/format";
import { formatDate } from "../services/orders";
import { ENTRY_LABELS, PAYOUT_STATUS, RELEASE_STATUS } from "../constants/finance";
import { openPrivateFile } from "../services/privateFile";

/** Abre um PDF privado com aviso de erro. */
function useOpenPdf() {
    const { addNotification } = useNotification();
    const [opening, setOpening] = useState(null);
    const open = async (key, path) => {
        setOpening(key);
        try { await openPrivateFile(path); } catch (e) { addNotification(errorMessage(e, "Não foi possível abrir o PDF."), "error"); } finally { setOpening(null); }
    };
    return [opening, open];
}

/** Contrato assinado, faturas de comissões e extractos mensais. */
function AccountDocuments({ owner }) {
    const { data, reload } = useLoader(`/finance/documents?owner=${owner}`);
    const [opening, open] = useOpenPdf();
    const [month, setMonth] = useState("");
    useEffect(() => {
        window.addEventListener("legal:accepted", reload);
        return () => window.removeEventListener("legal:accepted", reload);
    }, [reload]);
    if (!data) return null;
    const sel = month || data.months[0]?.period || "";
    const spin = (k) => opening === k && <span className="spinner-border spinner-border-sm ms-1" />;
    return (
        <section className="dz-panel">
            <div className="dz-panel__head"><h2><i className="bi bi-folder2-open me-2"></i>Documentos</h2><small className="text-muted">Contrato, faturas das comissões e extractos</small></div>
            <div className="dz-panel__body">
                <div className="row g-3">
                    <div className="col-md-4">
                        <div className="border rounded-3 p-3 h-100 small">
                            <div className="fw-semibold mb-1"><i className="bi bi-pen me-1"></i>Contrato</div>
                            {data.contract ? (
                                <>
                                    <div>Versão {data.contract.version}, assinado por {data.contract.signerName || "—"} a {formatDate(data.contract.acceptedAt)}.</div>
                                    {!data.contractOk && <div className="text-warning mt-1">Há uma versão nova por assinar.</div>}
                                    <button className="btn btn-sm btn-outline-secondary mt-2" onClick={() => open("contract", `/legal/acceptances/${data.contract.id}/pdf`)} disabled={opening === "contract"}><i className="bi bi-file-earmark-pdf me-1"></i>Contrato assinado{spin("contract")}</button>
                                </>
                            ) : <div className="text-warning">Ainda não assinou o contrato em vigor. <button className="btn btn-link btn-sm p-0 align-baseline" onClick={() => window.dispatchEvent(new Event("legal:required"))}>Assinar agora</button></div>}
                        </div>
                    </div>
                    <div className="col-md-4">
                        <div className="border rounded-3 p-3 h-100 small">
                            <div className="fw-semibold mb-1"><i className="bi bi-calendar3 me-1"></i>Extracto mensal</div>
                            {data.months.length ? (
                                <div className="d-flex gap-2 mt-2">
                                    <select className="form-select form-select-sm" value={sel} onChange={(e) => setMonth(e.target.value)} aria-label="Mês do extracto">{data.months.map((m) => <option key={m.period} value={m.period}>{m.label}</option>)}</select>
                                    <button className="btn btn-sm btn-outline-secondary text-nowrap" onClick={() => open("st", `/finance/statement?owner=${owner}&month=${sel}`)} disabled={opening === "st"}><i className="bi bi-file-earmark-pdf me-1"></i>PDF{spin("st")}</button>
                                </div>
                            ) : <div className="text-muted">Disponível depois do primeiro movimento.</div>}
                            <div className="text-muted mt-2">Saldo inicial, todos os movimentos e saldo final do mês.</div>
                        </div>
                    </div>
                    <div className="col-md-4">
                        <div className="border rounded-3 p-3 h-100 small">
                            <div className="fw-semibold mb-1"><i className="bi bi-receipt-cutoff me-1"></i>Faturas de comissões e taxas</div>
                            {data.invoices.length ? (
                                <ul className="list-unstyled mb-0 mt-1" style={{ maxHeight: 140, overflowY: "auto" }}>
                                    {data.invoices.map((d) => (
                                        <li key={d.id} className="d-flex justify-content-between align-items-center gap-2 py-1 border-bottom">
                                            <span><span className="font-monospace">{d.fullNumber}</span><br /><span className="text-muted">{d.periodLabel} · {formatCurrency(d.total)}</span></span>
                                            <button className="btn btn-sm btn-light" onClick={() => open(`fr${d.id}`, `/documents/${d.id}/pdf`)} aria-label={`Abrir ${d.fullNumber}`}>{opening === `fr${d.id}` ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-file-earmark-pdf"></i>}</button>
                                        </li>
                                    ))}
                                </ul>
                            ) : <div className="text-muted">Emitimos no início de cada mês a fatura-recibo das comissões e taxas do mês anterior.</div>}
                        </div>
                    </div>
                </div>
            </div>
        </section>
    );
}

const METHOD_LABELS = { mpesa: "M-Pesa", emola: "e-Mola", mkesh: "mKesh", bank: "Banco" };
const PREFIX_HINT = { mpesa: "84 / 85", emola: "86 / 87", mkesh: "82 / 83" };
function Stat({ label, value, hint, tone }) {
    return (
        <div className="col-6 col-lg-3">
            <div className="dz-panel h-100 p-3">
                <div className="small text-muted">{label}</div>
                <div className="h4 fw-bold mb-0" style={tone ? { color: tone } : undefined}>{formatCurrency(value || 0)}</div>
                {hint && <small className="text-muted">{hint}</small>}
            </div>
        </div>
    );
}

/** Nova conta de recebimento, confirmada com código SMS. */
function AccountModal({ owner, methods, onClose, onSaved }) {
    const { addNotification } = useNotification();
    const [form, setForm] = useState({ method: "mpesa", holderName: "", msisdn: "", bankName: "", accountNumber: "", code: "" });
    const [sent, setSent] = useState(null);
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
    const isBank = form.method === "bank";

    const sendCode = async () => {
        setBusy(true);
        try {
            const r = await http.post("/finance/accounts/code", { owner, ...form });
            setSent(r);
            if (r.devCode) setForm((f) => ({ ...f, code: r.devCode }));
        } catch (e) {
            addNotification(errorMessage(e), "error");
        } finally {
            setBusy(false);
        }
    };
    const save = async (e) => {
        e.preventDefault();
        if (!sent) return sendCode();
        setBusy(true);
        try {
            await http.post("/finance/accounts", { owner, ...form });
            addNotification("Conta adicionada.", "success");
            onSaved();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal show onHide={onClose} centered>
            <form onSubmit={save}>
                <Modal.Header closeButton><Modal.Title className="h5">Conta para receber</Modal.Title></Modal.Header>
                <Modal.Body className="d-grid gap-3">
                    <div className="d-flex flex-wrap gap-2">
                        {["mpesa", "emola", "mkesh", "bank"].map((m) => (
                            <label key={m} className={`btn btn-sm ${form.method === m ? "btn-dz" : "btn-outline-secondary"}`}>
                                <input type="radio" className="d-none" name="acc-m" checked={form.method === m} onChange={() => { setForm((f) => ({ ...f, method: m })); setSent(null); }} />
                                {METHOD_LABELS[m]}{methods?.find((x) => x.method === m)?.available === false && m !== "bank" ? " (em breve)" : ""}
                            </label>
                        ))}
                    </div>
                    <div><label className="form-label small fw-semibold" htmlFor="acc-h">Nome do titular</label><input id="acc-h" className="form-control" required value={form.holderName} onChange={set("holderName")} placeholder="Igual ao registo da conta" /></div>
                    {isBank ? (
                        <div className="row g-2">
                            <div className="col-5"><label className="form-label small fw-semibold" htmlFor="acc-b">Banco</label><input id="acc-b" className="form-control" required value={form.bankName} onChange={(e) => { set("bankName")(e); setSent(null); }} placeholder="BCI, BIM, Absa…" /></div>
                            <div className="col-7"><label className="form-label small fw-semibold" htmlFor="acc-n">NIB</label><input id="acc-n" className="form-control font-monospace" required inputMode="numeric" value={form.accountNumber} onChange={(e) => { set("accountNumber")(e); setSent(null); }} placeholder="21 dígitos" /></div>
                        </div>
                    ) : (
                        <div><label className="form-label small fw-semibold" htmlFor="acc-p">Número {METHOD_LABELS[form.method]} ({PREFIX_HINT[form.method]})</label><input id="acc-p" className="form-control" required type="tel" inputMode="tel" value={form.msisdn} onChange={(e) => { setForm((f) => ({ ...f, msisdn: formatPhone(e.target.value) })); setSent(null); }} /></div>
                    )}
                    {sent && (
                        <div>
                            <label className="form-label small fw-semibold" htmlFor="acc-c">Código enviado para {sent.to}</label>
                            <input id="acc-c" className="form-control font-monospace text-center" inputMode="numeric" maxLength={6} required value={form.code} onChange={set("code")} autoFocus />
                            {sent.devCode && <small className="text-muted">Servidor de testes: SMS simulado, código preenchido.</small>}
                        </div>
                    )}
                    <div className="alert alert-light small mb-0"><i className="bi bi-shield-lock me-1"></i>Por segurança, uma conta nova só recebe levantamentos depois de um período de espera e confirmamos com um código no telemóvel da sua conta DUBANING.</div>
                </Modal.Body>
                <Modal.Footer>
                    <button type="button" className="btn btn-light" onClick={onClose}>Cancelar</button>
                    <button className="btn btn-dz px-4" disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" /> : sent ? "Guardar conta" : "Enviar código"}</button>
                </Modal.Footer>
            </form>
        </Modal>
    );
}

/** Confirmação da antecipação: valor, taxa e quanto fica disponível. */
function EarlyReleaseModal({ owner, quote, onClose, onDone }) {
    const { addNotification } = useNotification();
    const [busy, setBusy] = useState(false);
    const eligible = quote.items.filter((i) => i.eligible);
    const submit = async () => {
        setBusy(true);
        try {
            const r = await http.post("/finance/early-release", { owner });
            addNotification(r.status === "approved" ? `Antecipação aprovada: ${formatCurrency(r.net)} já disponíveis.` : `Pedido ${r.reference} enviado. A DUBANING vai analisar em breve.`, "success");
            onDone();
        } catch (e) {
            addNotification(errorMessage(e), "error");
        } finally {
            setBusy(false);
        }
    };
    return (
        <Modal show onHide={onClose} centered>
            <Modal.Header closeButton><Modal.Title className="h5"><i className="bi bi-lightning-charge me-2 text-warning"></i>Antecipar saldo</Modal.Title></Modal.Header>
            <Modal.Body className="d-grid gap-3">
                <p className="small text-muted mb-0">Recebe já o dinheiro de {eligible.length} {eligible.length === 1 ? "venda entregue" : "vendas entregues"} que ainda estão no prazo de retenção. Depois de aprovado, o valor passa para <strong>Disponível para levantar</strong>.</p>
                <div className="border rounded-3 p-3 small">
                    <div className="d-flex justify-content-between"><span>Saldo a antecipar</span><strong>{formatCurrency(quote.eligibleAmount)}</strong></div>
                    <div className="d-flex justify-content-between text-danger"><span>Taxa de antecipação ({quote.feePct}%, mín. {formatCurrency(quote.feeMin)})</span><span>−{formatCurrency(quote.fee)}</span></div>
                    <hr className="my-2" />
                    <div className="d-flex justify-content-between fs-6"><span>Fica disponível</span><strong style={{ color: "var(--dz-orange)" }}>{formatCurrency(quote.net)}</strong></div>
                </div>
                <div className="small text-muted" style={{ maxHeight: 160, overflowY: "auto" }}>
                    {eligible.map((i) => <div key={i.id} className="d-flex justify-content-between"><span>{ENTRY_LABELS[i.kind]}{i.orderId ? ` #${i.orderId}` : ""} · libertava a {formatDate(i.availableAt)}</span><span>{formatCurrency(i.amount)}</span></div>)}
                </div>
                <div className="alert alert-light small mb-0"><i className="bi bi-info-circle me-1"></i>Se não antecipar, recebe o valor completo, sem taxa, nas datas indicadas. Vendas reembolsadas ou entregues há menos de {quote.minHours} h não entram.</div>
            </Modal.Body>
            <Modal.Footer>
                <button className="btn btn-light" onClick={onClose}>Cancelar</button>
                <button className="btn btn-dz px-4" onClick={submit} disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" /> : `Antecipar ${formatCurrency(quote.net)}`}</button>
            </Modal.Footer>
        </Modal>
    );
}

/** Calendário do saldo a libertar e antecipação. */
function ReleasePanel({ owner, data, reload }) {
    const { addNotification } = useNotification();
    const [open, setOpen] = useState(false);
    const q = data.earlyRelease;
    if (!q || (!q.items.length && !data.releases?.length)) return null;
    const days = {};
    for (const i of q.items) {
        const k = new Date(i.availableAt).toDateString();
        (days[k] ||= { date: i.availableAt, amount: 0, n: 0 }).amount += i.amount;
        days[k].n += 1;
    }
    const calendar = Object.values(days).slice(0, 8);
    const waiting = q.items.filter((i) => !i.eligible && i.reason);
    const cancel = async () => {
        if (!window.confirm("Cancelar o pedido de antecipação?")) return;
        try { await http.post(`/finance/early-release/${q.pending.id}/cancel`, {}); reload(); } catch (e) { addNotification(errorMessage(e), "error"); }
    };

    return (
        <section className="dz-panel">
            <div className="dz-panel__head">
                <h2><i className="bi bi-calendar2-week me-2"></i>Saldo a libertar</h2>
                <small className="text-muted">{data.rules.payoutDays === 0 ? "Liberta logo após a entrega" : `Retenção de ${data.rules.payoutDays} dias após a entrega`}{data.rules.customHold ? " (condição da sua conta)" : ""}</small>
            </div>
            <div className="dz-panel__body">
                <div className="row g-3 align-items-stretch">
                    <div className="col-lg-7">
                        {calendar.length ? (
                            <div className="d-flex flex-wrap gap-2">
                                {calendar.map((d) => (
                                    <div key={d.date} className="border rounded-3 px-3 py-2 small" style={{ minWidth: 130 }}>
                                        <div className="text-muted">{new Date(d.date).toLocaleDateString("pt-PT", { weekday: "short", day: "2-digit", month: "short" })}</div>
                                        <div className="fw-bold">{formatCurrency(d.amount)}</div>
                                        <div className="text-muted">{d.n} {d.n === 1 ? "movimento" : "movimentos"}</div>
                                    </div>
                                ))}
                            </div>
                        ) : <p className="small text-muted mb-0">Nada a libertar neste momento.</p>}
                        {waiting.length > 0 && <small className="text-muted d-block mt-2"><i className="bi bi-hourglass-split me-1"></i>{waiting.length} {waiting.length === 1 ? "venda recente ainda não pode ser antecipada" : "vendas recentes ainda não podem ser antecipadas"} (prazo de {q.minHours} h para o cliente reclamar).</small>}
                    </div>
                    <div className="col-lg-5">
                        <div className="h-100 rounded-3 p-3" style={{ background: "var(--dz-cream, #FFF7ED)" }}>
                            <div className="fw-semibold mb-1"><i className="bi bi-lightning-charge text-warning me-1"></i>Precisa do dinheiro já?</div>
                            {!q.enabled ? <p className="small text-muted mb-0">A antecipação de saldo não está disponível de momento.</p>
                                : q.pending ? (
                                    <div className="small">
                                        Pedido <span className="font-monospace">{q.pending.reference}</span> de {formatCurrency(q.pending.amount)} (recebe {formatCurrency(q.pending.net)}): <span className="dz-status dz-tone-orange">em análise</span>
                                        <div><button className="btn btn-sm btn-link px-0 text-danger" onClick={cancel}>Cancelar pedido</button></div>
                                    </div>
                                ) : q.eligibleAmount > 0 ? (
                                    <>
                                        <p className="small mb-2">Pode antecipar <strong>{formatCurrency(q.eligibleAmount)}</strong> e receber <strong>{formatCurrency(q.net)}</strong> já (taxa {formatCurrency(q.fee)}).</p>
                                        <button className="btn btn-dz btn-sm" onClick={() => setOpen(true)} disabled={!data.owner.verified}>Antecipar saldo</button>
                                        {!data.owner.verified && <small className="d-block text-muted mt-1">Disponível depois da verificação da conta.</small>}
                                    </>
                                ) : <p className="small text-muted mb-0">Ainda não há vendas que possam ser antecipadas. Taxa: {q.feePct}% (mín. {formatCurrency(q.feeMin)}).</p>}
                        </div>
                    </div>
                </div>
                {data.releases?.length > 0 && (
                    <div className="table-responsive mt-3">
                        <table className="dz-table">
                            <thead><tr><th>Antecipação</th><th className="text-end">Valor</th><th className="text-end">Taxa</th><th>Estado</th></tr></thead>
                            <tbody>
                                {data.releases.map((r) => (
                                    <tr key={r.id}>
                                        <td className="small">{formatDate(r.createdAt)}<br /><span className="font-monospace text-muted">{r.reference}</span></td>
                                        <td className="text-end">{formatCurrency(r.amount)}</td>
                                        <td className="text-end text-danger">{r.status === "approved" ? `−${formatCurrency(r.fee)}` : "—"}</td>
                                        <td><span className={`dz-status dz-tone-${RELEASE_STATUS[r.status].tone}`}>{RELEASE_STATUS[r.status].label}{r.autoApproved ? " (automática)" : ""}</span>{r.note && r.status !== "approved" && <div className="small text-muted">{r.note}</div>}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
            {open && <EarlyReleaseModal owner={owner} quote={q} onClose={() => setOpen(false)} onDone={() => { setOpen(false); reload(); }} />}
        </section>
    );
}

/**
 * Carteira de uma loja ou transportadora: saldos, conta de recebimento, levantamentos e movimentos.
 */
export function FinancePanel({ owner = "store" }) {
    const { data, loading, error, reload } = useLoader(`/finance/wallet?owner=${owner}`);
    const { addNotification } = useNotification();
    const [addAccount, setAddAccount] = useState(false);
    const [amount, setAmount] = useState("");
    const [busy, setBusy] = useState(false);
    const [opening, openPdf] = useOpenPdf();

    if (loading && !data) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (error) return <div className="alert alert-warning">{errorMessage(error)}</div>;
    if (!data) return null;
    const { balance: b, rules, accounts, payouts, entries, owner: o } = data;
    const account = accounts.find((a) => a.isDefault) || accounts[0];
    const pending = payouts.find((p) => ["requested", "approved", "processing"].includes(p.status));

    const request = async (e) => {
        e.preventDefault();
        const value = Number(String(amount).replace(",", "."));
        if (!(value > 0)) return addNotification("Indique o valor.", "warning");
        if (!window.confirm(`Levantar ${formatCurrency(value)} para ${account.destination}?`)) return;
        setBusy(true);
        try {
            const p = await http.post("/finance/payouts", { owner, amount: value });
            addNotification(p.status === "paid" ? (data.simulated ? "Levantamento simulado concluído." : "Levantamento enviado.") : "Pedido de levantamento enviado. A DUBANING vai aprovar em breve.", "success");
            setAmount("");
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };
    const removeAccount = async (a) => {
        if (!window.confirm("Remover esta conta?")) return;
        try { await http.del(`/finance/accounts/${a.id}`); reload(); } catch (err) { addNotification(errorMessage(err), "error"); }
    };

    return (
        <div className="d-grid gap-3">
            {data.simulated && (
                <div className="alert alert-info small mb-0 d-flex gap-2 align-items-start">
                    <i className="bi bi-cone-striped mt-1"></i>
                    <div><strong>Modo de teste:</strong> os levantamentos são simulados e nenhum dinheiro real é enviado. As contas novas ficam activas de imediato{rules.holdHours > 0 ? `; em produção esperam ${rules.holdHours} h` : ""}. Para testar já, a DUBANING pode antecipar ou libertar o saldo a libertar.</div>
                </div>
            )}
            <div className="row g-3">
                <Stat label="Disponível para levantar" value={b.available} tone="var(--dz-orange)" />
                <Stat label="A libertar" value={b.releasing} hint={rules.payoutDays === 0 ? "Liberta logo após a entrega" : `Fica disponível ${rules.payoutDays} dias após a entrega`} />
                {owner === "store"
                    ? <Stat label="Em pedidos por entregar" value={b.in_progress} hint="Valor esperado, pode ser cancelado" />
                    : <Stat label="Dinheiro por depositar" value={b.cod_outstanding} hint="Recebido na entrega" tone={b.cod_outstanding > 0 ? "#B91C1C" : undefined} />}
                <Stat label={b.held > 0 ? "Retido (pagamento na entrega)" : "Total levantado"} value={b.held > 0 ? b.held : b.withdrawn} hint={b.held > 0 ? "Liberta quando a transportadora depositar" : undefined} />
            </div>

            <ReleasePanel owner={owner} data={data} reload={reload} />

            <div className="row g-3">
                <div className="col-lg-5">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2><i className="bi bi-cash-stack me-2"></i>Levantar</h2></div>
                        <div className="dz-panel__body">
                            {!o.verified && (
                                <div className="alert alert-warning small">{owner === "store" ? "A loja tem de ser verificada (BI/NUIT) antes do primeiro levantamento." : "A transportadora tem de estar activa para levantar."} <Link to="/contact">Contactar o apoio</Link></div>
                            )}
                            {account ? (
                                <div className="d-flex align-items-center gap-2 p-2 border rounded-3 mb-3">
                                    <i className={`bi ${account.method === "bank" ? "bi-bank" : "bi-phone"} fs-4 text-muted`}></i>
                                    <div className="flex-grow-1 small">
                                        <strong>{METHOD_LABELS[account.method]} · {account.destination}</strong><br />
                                        <span className="text-muted">{account.holderName}</span>
                                        {!account.active && <div className="text-warning">Activa a {formatDate(account.activeFrom)}</div>}
                                    </div>
                                    <button className="btn btn-sm btn-link text-danger" onClick={() => removeAccount(account)} aria-label="Remover conta"><i className="bi bi-trash"></i></button>
                                </div>
                            ) : (
                                <p className="small text-muted">Ainda não indicou onde quer receber.</p>
                            )}
                            <button className="btn btn-sm btn-outline-secondary mb-3" onClick={() => setAddAccount(true)}><i className="bi bi-plus-lg me-1"></i>{account ? "Mudar conta" : "Adicionar conta"}</button>

                            {pending ? (
                                <div className="alert alert-info small mb-0">Levantamento {pending.reference} de {formatCurrency(pending.amount)}: <strong>{PAYOUT_STATUS[pending.status].label.toLowerCase()}</strong>.</div>
                            ) : (
                                <form onSubmit={request} className="d-flex gap-2">
                                    <div className="input-group">
                                        <input className="form-control" inputMode="decimal" placeholder={`Mín. ${rules.payoutMin} MT`} value={amount} onChange={(e) => setAmount(e.target.value)} disabled={!account?.active || !o.verified} aria-label="Valor a levantar" />
                                        <button type="button" className="btn btn-outline-secondary" onClick={() => setAmount(String(Math.max(0, b.available - (rules.payoutFee || 0))))} disabled={!account?.active || b.available <= 0}>Tudo</button>
                                    </div>
                                    <button className="btn btn-dz text-nowrap" disabled={busy || !account?.active || !o.verified || b.available <= 0}>Levantar</button>
                                </form>
                            )}
                            <small className="text-muted d-block mt-2">{rules.payoutFee > 0 ? `Taxa de ${formatCurrency(rules.payoutFee)} por levantamento. ` : "Sem taxa de levantamento. "}Um levantamento de cada vez.</small>
                        </div>
                    </section>
                </div>
                <div className="col-lg-7">
                    <section className="dz-panel h-100 overflow-hidden">
                        <div className="dz-panel__head"><h2><i className="bi bi-clock-history me-2"></i>Levantamentos</h2></div>
                        <div className="table-responsive">
                            <table className="dz-table">
                                <thead><tr><th>Data</th><th>Destino</th><th className="text-end">Valor</th><th>Estado</th><th></th></tr></thead>
                                <tbody>
                                    {!payouts.length ? <tr><td colSpan="5"><div className="dz-empty py-3"><i className="bi bi-wallet2"></i>Ainda não fez levantamentos.</div></td></tr>
                                        : payouts.map((p) => (
                                            <tr key={p.id}>
                                                <td className="small">{formatDate(p.createdAt)}<br /><span className="text-muted font-monospace">{p.reference}</span></td>
                                                <td className="small">{METHOD_LABELS[p.method]} · {p.destination}</td>
                                                <td className="text-end fw-semibold">{formatCurrency(p.amount)}</td>
                                                <td><span className={`dz-status dz-tone-${PAYOUT_STATUS[p.status].tone}`}>{PAYOUT_STATUS[p.status].label}</span>{p.note && ["failed", "rejected"].includes(p.status) && <div className="small text-muted">{p.note}</div>}</td>
                                                <td className="text-end">{p.status === "paid" && <button className="btn btn-sm btn-light text-nowrap" title="Comprovativo de levantamento" onClick={() => openPdf(`p${p.id}`, `/finance/payouts/${p.id}/receipt`)}>{opening === `p${p.id}` ? <span className="spinner-border spinner-border-sm" /> : <><i className="bi bi-file-earmark-check"></i><span className="d-none d-xl-inline ms-1">Comprovativo</span></>}</button>}</td>
                                            </tr>
                                        ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            </div>

            <section className="dz-panel overflow-hidden">
                <div className="dz-panel__head">
                    <h2><i className="bi bi-journal-text me-2"></i>Movimentos</h2>
                    {owner === "store" && <small className="text-muted">Comissão {rules.commissionPct}%{Object.keys(rules.categoryCommissions || {}).length ? " (varia por categoria)" : ""} sobre os produtos. Os portes pertencem à transportadora.</small>}
                </div>
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Data</th><th>Movimento</th><th className="text-end">Valor</th><th>Disponível</th></tr></thead>
                        <tbody>
                            {!entries.length ? <tr><td colSpan="4"><div className="dz-empty py-3"><i className="bi bi-journal"></i>Sem movimentos. As vendas aparecem aqui quando os pedidos são entregues.</div></td></tr>
                                : entries.map((e) => (
                                    <tr key={e.id}>
                                        <td className="small">{formatDate(e.createdAt)}</td>
                                        <td className="small">{ENTRY_LABELS[e.kind] || e.kind}{e.orderId && <> · <Link to={owner === "store" ? "/seller/orders" : "/logistics/shipments"}>#{e.orderId}</Link></>}{e.kind === "adjustment" && e.note && <div className="text-muted">{e.note}</div>}</td>
                                        <td className={`text-end fw-semibold ${e.amount < 0 ? "text-danger" : "text-success"}`}>{e.amount > 0 ? "+" : ""}{formatCurrency(e.amount)}</td>
                                        <td className="small">{e.holdReason === "cod" ? <span className="dz-status dz-tone-orange">Aguarda depósito</span> : e.availableAt && new Date(e.availableAt) > new Date() ? <span className="text-muted">{formatDate(e.availableAt)}</span> : <span className="text-muted">—</span>}</td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
            </section>

            <AccountDocuments owner={owner} />

            {addAccount && <AccountModal owner={owner} methods={data.methods} onClose={() => setAddAccount(false)} onSaved={() => { setAddAccount(false); reload(); }} />}
        </div>
    );
}

export default FinancePanel;
