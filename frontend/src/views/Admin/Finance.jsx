import { useState } from "react";
import { Link } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { formatCurrency, formatPhone } from "../../services/format";
import { formatDateTime } from "../../services/orders";
import { ENTRY_LABELS, PAYOUT_STATUS, RELEASE_STATUS } from "../../constants/finance";

const TABS = [
    { id: "payouts", label: "Levantamentos", icon: "bi-cash-stack" },
    { id: "releases", label: "Antecipações", icon: "bi-lightning-charge" },
    { id: "accounts", label: "Contas e retenção", icon: "bi-hourglass-split" },
    { id: "transfers", label: "Transferências", icon: "bi-bank" },
    { id: "remittances", label: "Depósitos (na entrega)", icon: "bi-cash-coin" },
    { id: "ledger", label: "Livro-razão", icon: "bi-journal-text" },
];
const METHOD = { mpesa: "M-Pesa", emola: "e-Mola", mkesh: "mKesh", bank: "Banco", cash: "Numerário" };

function useAction(reload) {
    const { addNotification } = useNotification();
    const [busy, setBusy] = useState(null);
    const run = async (key, fn, ok) => {
        setBusy(key);
        try { await fn(); if (ok) addNotification(ok, "success"); reload(); } catch (e) { addNotification(errorMessage(e), "error"); } finally { setBusy(null); }
    };
    return [busy, run];
}

function Summary() {
    const { data } = useLoader("/admin/finance/summary");
    if (!data) return null;
    const q = data.queues;
    const pendingPayouts = q.payouts.reduce((a, p) => a + p.count, 0);
    const card = (label, value, hint, color) => (
        <div className="col-6 col-xl-3"><div className="dz-panel h-100 p-3"><div className="small text-muted">{label}</div><div className="h4 fw-bold mb-0" style={color ? { color } : undefined}>{formatCurrency(value)}</div>{hint && <small className="text-muted">{hint}</small>}</div></div>
    );
    return (
        <>
            {data.mode === "simulated" && <div className="alert alert-info small"><i className="bi bi-info-circle me-1"></i>Pagamentos em <strong>modo simulado</strong>: nenhum dinheiro real se move. Ver <code>docs/PAGAMENTOS.md</code> para ligar M-Pesa, e-Mola, mKesh e banco.</div>}
            <div className="row g-3 mb-3">
                {card("Receita líquida DUBANING", data.revenue.net, `Comissões ${formatCurrency(data.revenue.commission)} · cupões ${formatCurrency(data.revenue.coupons)} · taxas ${formatCurrency(data.revenue.payoutFees)} · antecipações ${formatCurrency(data.revenue.earlyFees || 0)}`, "var(--dz-orange)")}
                {card("Retido de clientes", data.escrow, "Pago, pedido ainda não entregue")}
                {card("Devido a vendedores", data.owed.sellers, "Saldo total das lojas")}
                {card("Dinheiro na posse das transportadoras", data.codOwedByCarriers, "Pagamentos na entrega por depositar", data.codOwedByCarriers > 0 ? "#B91C1C" : undefined)}
            </div>
            <div className="d-flex flex-wrap gap-2 mb-3 small">
                <span className="dz-chip">{pendingPayouts} levantamento(s) por tratar</span>
                <span className="dz-chip">{q.earlyReleases || 0} antecipação(ões) por analisar</span>
                <span className="dz-chip">{q.transfers} transferência(s) por confirmar</span>
                <span className="dz-chip">{q.remittances} depósito(s) por confirmar</span>
            </div>
        </>
    );
}

function Payouts() {
    const [status, setStatus] = useState("requested");
    const { data, loading, reload } = useLoader(`/admin/finance/payouts${status ? `?status=${status}` : ""}`);
    const [busy, run] = useAction(reload);
    const act = (p, action) => {
        if (action === "approve") {
            if (!window.confirm(`Aprovar ${formatCurrency(p.amount)} para ${p.ownerName} (${METHOD[p.method]} ${p.destination})?${p.method !== "bank" ? " O envio é imediato." : ""}`)) return;
            return run(p.id, () => http.post(`/admin/finance/payouts/${p.id}/approve`), "Levantamento aprovado.");
        }
        if (action === "paid") {
            const ref = window.prompt("Referência da transferência bancária:");
            if (ref) run(p.id, () => http.post(`/admin/finance/payouts/${p.id}/mark-paid`, { providerRef: ref }), "Marcado como pago.");
            return;
        }
        const note = window.prompt(action === "reject" ? "Motivo da recusa (o vendedor vê):" : "O que falhou?");
        if (note) run(p.id, () => http.post(`/admin/finance/payouts/${p.id}/${action === "reject" ? "reject" : "mark-failed"}`, { note }), "O valor voltou ao saldo.");
    };
    return (
        <>
            <div className="d-flex gap-2 mb-2">
                {[["requested", "Por aprovar"], ["processing", "Em transferência"], ["paid", "Pagos"], ["", "Todos"]].map(([k, l]) => <button key={k} className={`btn btn-sm ${status === k ? "btn-dz" : "btn-light"}`} onClick={() => setStatus(k)}>{l}</button>)}
            </div>
            <div className="dz-panel overflow-hidden"><div className="table-responsive">
                <table className="dz-table">
                    <thead><tr><th>Pedido</th><th>Beneficiário</th><th>Destino</th><th className="text-end">Valor</th><th>Estado</th><th></th></tr></thead>
                    <tbody>
                        {loading && !data ? <tr><td colSpan="6" className="text-center py-4"><span className="spinner-border text-secondary" /></td></tr>
                            : !data?.length ? <tr><td colSpan="6"><div className="dz-empty py-3"><i className="bi bi-check2-circle"></i>Nada nesta lista.</div></td></tr>
                            : data.map((p) => (
                                <tr key={p.id}>
                                    <td className="small">{formatDateTime(p.createdAt)}<br /><span className="font-monospace text-muted">{p.reference}</span></td>
                                    <td>{p.ownerName}<div className="small text-muted">{p.ownerType === "store" ? "Loja" : "Transportadora"} · titular {p.holderName}</div></td>
                                    <td className="small">{METHOD[p.method]} · {p.destination}</td>
                                    <td className="text-end fw-semibold">{formatCurrency(p.amount)}</td>
                                    <td><span className={`dz-status dz-tone-${PAYOUT_STATUS[p.status].tone}`}>{PAYOUT_STATUS[p.status].label}</span>{p.note && <div className="small text-muted">{p.note}</div>}{p.providerRef && <div className="small text-muted font-monospace">{p.providerRef}</div>}</td>
                                    <td className="text-end text-nowrap">
                                        {p.status === "requested" && <><button className="btn btn-sm btn-success me-1" disabled={busy === p.id} onClick={() => act(p, "approve")}>Aprovar</button><button className="btn btn-sm btn-outline-danger" disabled={busy === p.id} onClick={() => act(p, "reject")}>Recusar</button></>}
                                        {["approved", "processing"].includes(p.status) && <><button className="btn btn-sm btn-success me-1" disabled={busy === p.id} onClick={() => act(p, "paid")}>Marcar pago</button><button className="btn btn-sm btn-outline-danger" disabled={busy === p.id} onClick={() => act(p, "failed")}>Falhou</button></>}
                                    </td>
                                </tr>
                            ))}
                    </tbody>
                </table>
            </div></div>
        </>
    );
}

function Releases() {
    const [status, setStatus] = useState("requested");
    const { data, loading, reload } = useLoader(`/admin/finance/releases${status ? `?status=${status}` : ""}`);
    const [busy, run] = useAction(reload);
    const approve = (r) => window.confirm(`Antecipar ${formatCurrency(r.amount)} a ${r.ownerName}? Cobra ${formatCurrency(r.fee)} de taxa e ${formatCurrency(r.net)} ficam disponíveis de imediato.`)
        && run(r.id, () => http.post(`/admin/finance/releases/${r.id}/approve`), "Antecipação aprovada.");
    const reject = (r) => { const n = window.prompt("Motivo da recusa (o titular vê):", "Pedido em análise de risco"); if (n) run(r.id, () => http.post(`/admin/finance/releases/${r.id}/reject`, { note: n }), "Pedido recusado."); };
    return (
        <>
            <div className="d-flex gap-2 mb-2">
                {[["requested", "Por analisar"], ["approved", "Aprovadas"], ["rejected", "Recusadas"], ["", "Todas"]].map(([k, l]) => <button key={k} className={`btn btn-sm ${status === k ? "btn-dz" : "btn-light"}`} onClick={() => setStatus(k)}>{l}</button>)}
            </div>
            <div className="dz-panel overflow-hidden">
                <div className="dz-panel__body small text-muted">Vendas já entregues que o titular quer receber antes do fim da retenção. Ao aprovar, os movimentos passam a disponíveis e a taxa entra na receita DUBANING. Antes de aprovar, confirme que não há reclamações abertas nesses pedidos.</div>
                <div className="table-responsive"><table className="dz-table">
                    <thead><tr><th>Pedido</th><th>Titular</th><th>Pedidos incluídos</th><th className="text-end">Valor</th><th className="text-end">Taxa</th><th>Estado</th><th></th></tr></thead>
                    <tbody>
                        {loading && !data ? <tr><td colSpan="7" className="text-center py-4"><span className="spinner-border text-secondary" /></td></tr>
                            : !data?.length ? <tr><td colSpan="7"><div className="dz-empty py-3"><i className="bi bi-check2-circle"></i>Nada nesta lista.</div></td></tr>
                            : data.map((r) => (
                                <tr key={r.id}>
                                    <td className="small">{formatDateTime(r.createdAt)}<br /><span className="font-monospace text-muted">{r.reference}</span></td>
                                    <td>{r.ownerName}<div className="small text-muted">{r.ownerType === "store" ? "Loja" : "Transportadora"} #{r.ownerId}</div></td>
                                    <td className="small">{[...new Set((r.entries || []).map((e) => e.orderId).filter(Boolean))].map((id) => `#${id}`).join(", ") || "—"}</td>
                                    <td className="text-end fw-semibold">{formatCurrency(r.amount)}</td>
                                    <td className="text-end">{formatCurrency(r.fee)}<div className="small text-muted">{r.feePct}%</div></td>
                                    <td><span className={`dz-status dz-tone-${RELEASE_STATUS[r.status].tone}`}>{RELEASE_STATUS[r.status].label}{r.autoApproved ? " (auto)" : ""}</span>{r.note && <div className="small text-muted">{r.note}</div>}</td>
                                    <td className="text-end text-nowrap">
                                        {r.status === "requested" && <><button className="btn btn-sm btn-success me-1" disabled={busy === r.id} onClick={() => approve(r)}>Aprovar</button><button className="btn btn-sm btn-outline-danger" disabled={busy === r.id} onClick={() => reject(r)}>Recusar</button></>}
                                    </td>
                                </tr>
                            ))}
                    </tbody>
                </table></div>
            </div>
        </>
    );
}

function HoldRow({ a, defaultDays, reload }) {
    const { addNotification } = useNotification();
    const [days, setDays] = useState(a.payoutDaysOverride ?? "");
    const [apply, setApply] = useState(true);
    const [busy, setBusy] = useState(false);
    const dirty = String(days) !== String(a.payoutDaysOverride ?? "");
    const save = async () => {
        setBusy(true);
        try {
            const r = await http.put(`/admin/finance/accounts/${a.type}/${a.id}/policy`, { payoutDaysOverride: days === "" ? null : Number(days), applyToPending: apply });
            addNotification(`Retenção de ${a.name}: ${r.effectiveDays} dia(s).${r.rescheduled ? ` ${r.rescheduled} movimento(s) reagendado(s).` : ""}`, "success");
            reload();
        } catch (e) { addNotification(errorMessage(e), "error"); } finally { setBusy(false); }
    };
    const releaseNow = async () => {
        if (!window.confirm(`Libertar já ${formatCurrency(a.releasing)} de ${a.name}, sem taxa? Use para contas de confiança ou para compensar atrasos.`)) return;
        setBusy(true);
        try { const r = await http.post(`/admin/finance/accounts/${a.type}/${a.id}/release-now`, {}); addNotification(`${formatCurrency(r.amount)} libertados.`, "success"); reload(); }
        catch (e) { addNotification(errorMessage(e), "error"); } finally { setBusy(false); }
    };
    return (
        <tr>
            <td>{a.name}<div className="small text-muted">#{a.id}{!a.verified && " · não verificada"}{a.pendingRelease && <span className="dz-status dz-tone-orange ms-1">antecipação pedida</span>}</div></td>
            <td className="text-end fw-semibold">{formatCurrency(a.available)}</td>
            <td className="text-end">{formatCurrency(a.releasing)}</td>
            <td className="text-end">{a.held ? formatCurrency(a.held) : "—"}</td>
            <td style={{ minWidth: 230 }}>
                <div className="d-flex gap-1 align-items-center">
                    <input type="number" min="0" max="60" className="form-control form-control-sm" style={{ width: 80 }} placeholder={String(defaultDays)} value={days} onChange={(e) => setDays(e.target.value)} aria-label={`Dias de retenção de ${a.name}`} />
                    <span className="small text-muted">dias</span>
                    {dirty && <button className="btn btn-sm btn-dz" disabled={busy} onClick={save}>Guardar</button>}
                </div>
                {dirty ? <label className="small d-flex gap-1 mt-1"><input type="checkbox" checked={apply} onChange={(e) => setApply(e.target.checked)} />Aplicar também ao saldo a libertar</label>
                    : <small className="text-muted">{a.payoutDaysOverride == null ? `Regra geral (${defaultDays})` : "Excepção desta conta"}</small>}
            </td>
            <td className="text-end"><button className="btn btn-sm btn-outline-secondary text-nowrap" disabled={busy || !(a.releasing > 0)} onClick={releaseNow}><i className="bi bi-unlock me-1"></i>Libertar agora</button></td>
        </tr>
    );
}

function Accounts() {
    const [type, setType] = useState("store");
    const [q, setQ] = useState("");
    const { data, loading, reload } = useLoader(`/admin/finance/accounts?type=${type}${q ? `&q=${encodeURIComponent(q)}` : ""}`);
    return (
        <div className="dz-panel overflow-hidden">
            <div className="dz-panel__head">
                <div className="d-flex gap-2">
                    {[["store", "Lojas"], ["carrier", "Transportadoras"]].map(([k, l]) => <button key={k} className={`btn btn-sm ${type === k ? "btn-dz" : "btn-light"}`} onClick={() => setType(k)}>{l}</button>)}
                    <input className="form-control form-control-sm" style={{ width: 200 }} placeholder="Procurar nome" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar conta" />
                </div>
                <Link to="/admin/settings" className="small">Regra geral: {data?.defaultDays ?? "…"} dia(s) · alterar</Link>
            </div>
            <div className="dz-panel__body small text-muted pt-0">A retenção protege o cliente: o dinheiro de cada venda só fica disponível uns dias depois da entrega, tempo para abrir uma reclamação. Contas de confiança podem ter um prazo menor (0 = liberta na entrega); contas com risco, um prazo maior. Vazio = regra geral.</div>
            <div className="table-responsive"><table className="dz-table">
                <thead><tr><th>Conta</th><th className="text-end">Disponível</th><th className="text-end">A libertar</th><th className="text-end">Retido</th><th>Retenção</th><th></th></tr></thead>
                <tbody>
                    {loading && !data ? <tr><td colSpan="6" className="text-center py-4"><span className="spinner-border text-secondary" /></td></tr>
                        : !data?.accounts.length ? <tr><td colSpan="6"><div className="dz-empty py-3"><i className="bi bi-search"></i>Sem contas.</div></td></tr>
                        : data.accounts.map((a) => <HoldRow key={`${a.type}-${a.id}-${a.payoutDaysOverride}`} a={a} defaultDays={data.defaultDays} reload={reload} />)}
                </tbody>
            </table></div>
        </div>
    );
}

function Transfers() {
    const { data, loading, reload } = useLoader("/admin/finance/payments?status=awaiting_transfer");
    const [busy, run] = useAction(reload);
    return (
        <div className="dz-panel overflow-hidden">
            <div className="dz-panel__body small text-muted">Procure no extracto bancário a <strong>referência</strong> e o valor. Confirme só quando o dinheiro tiver entrado.</div>
            <div className="table-responsive"><table className="dz-table">
                <thead><tr><th>Referência</th><th>Cliente</th><th>Pedidos</th><th className="text-end">Valor</th><th>Prazo</th><th></th></tr></thead>
                <tbody>
                    {loading && !data ? <tr><td colSpan="6" className="text-center py-4"><span className="spinner-border text-secondary" /></td></tr>
                        : !data?.length ? <tr><td colSpan="6"><div className="dz-empty py-3"><i className="bi bi-bank"></i>Sem transferências por confirmar.</div></td></tr>
                        : data.map((p) => (
                            <tr key={p.id}>
                                <td className="font-monospace fw-bold">{p.reference}</td>
                                <td className="small">{p.buyer?.name}<br /><span className="text-muted">{formatPhone(p.buyer?.phone)}</span></td>
                                <td className="small">{p.orders.map((o) => `#${o.id}`).join(", ")}</td>
                                <td className="text-end fw-semibold">{formatCurrency(p.amount)}</td>
                                <td className="small">{formatDateTime(p.expiresAt)}</td>
                                <td className="text-end text-nowrap">
                                    <button className="btn btn-sm btn-success me-1" disabled={busy === p.id} onClick={() => { const r = window.prompt("Referência do movimento no extracto:"); if (r) run(p.id, () => http.post(`/admin/finance/payments/${p.id}/confirm`, { bankRef: r }), "Pagamento confirmado. O vendedor foi avisado."); }}>Confirmar</button>
                                    <button className="btn btn-sm btn-outline-danger" disabled={busy === p.id} onClick={() => { const n = window.prompt("Motivo (o cliente vê):", "Transferência não encontrada"); if (n) run(p.id, () => http.post(`/admin/finance/payments/${p.id}/reject`, { note: n })); }}>Não recebido</button>
                                </td>
                            </tr>
                        ))}
                </tbody>
            </table></div>
        </div>
    );
}

function Remittances() {
    const { data, loading, reload } = useLoader("/admin/finance/remittances?status=submitted");
    const [busy, run] = useAction(reload);
    return (
        <div className="dz-panel overflow-hidden">
            <div className="dz-panel__body small text-muted">Depósitos do dinheiro recebido na entrega (total cobrado menos os portes da transportadora). Ao confirmar, as vendas desses pedidos ficam libertas para os vendedores.</div>
            <div className="table-responsive"><table className="dz-table">
                <thead><tr><th>Data</th><th>Transportadora</th><th>Como</th><th>Referência</th><th>Pedidos</th><th className="text-end">Valor</th><th></th></tr></thead>
                <tbody>
                    {loading && !data ? <tr><td colSpan="7" className="text-center py-4"><span className="spinner-border text-secondary" /></td></tr>
                        : !data?.length ? <tr><td colSpan="7"><div className="dz-empty py-3"><i className="bi bi-cash-coin"></i>Sem depósitos por confirmar.</div></td></tr>
                        : data.map((r) => (
                            <tr key={r.id}>
                                <td className="small">{formatDateTime(r.createdAt)}</td>
                                <td><Link to={`/admin/carriers/${r.carrierId}`}>{r.carrier}</Link></td>
                                <td className="small">{METHOD[r.method]}</td>
                                <td className="font-monospace small">{r.reference}</td>
                                <td className="small">{r.orderIds.map((id) => `#${id}`).join(", ")}</td>
                                <td className="text-end fw-semibold">{formatCurrency(r.amount)}</td>
                                <td className="text-end text-nowrap">
                                    <button className="btn btn-sm btn-success me-1" disabled={busy === r.id} onClick={() => window.confirm(`Confirmar a entrada de ${formatCurrency(r.amount)}?`) && run(r.id, () => http.post(`/admin/finance/remittances/${r.id}/confirm`), "Depósito confirmado.")}>Confirmar</button>
                                    <button className="btn btn-sm btn-outline-danger" disabled={busy === r.id} onClick={() => { const n = window.prompt("Motivo:", "Depósito não encontrado"); if (n) run(r.id, () => http.post(`/admin/finance/remittances/${r.id}/reject`, { note: n })); }}>Recusar</button>
                                </td>
                            </tr>
                        ))}
                </tbody>
            </table></div>
        </div>
    );
}

function Ledger() {
    const [filter, setFilter] = useState({ accountType: "", accountId: "" });
    const qs = new URLSearchParams(Object.entries(filter).filter(([, v]) => v)).toString();
    const { data, loading, reload } = useLoader(`/admin/finance/ledger${qs ? `?${qs}` : ""}`);
    const [adj, setAdj] = useState({ accountType: "store", accountId: "", amount: "", note: "" });
    const [busy, run] = useAction(reload);
    const csv = () => {
        const rows = [["data", "conta", "id", "movimento", "valor", "pedido", "nota"], ...(data || []).map((e) => [e.createdAt, e.accountType, e.accountId, e.kind, e.amount, e.orderId || "", (e.note || "").replace(/"/g, "'")])];
        const blob = new Blob(["﻿" + rows.map((r) => r.map((c) => `"${c}"`).join(";")).join("\n")], { type: "text/csv;charset=utf-8" });
        const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: `dubaning-livro-razao-${new Date().toISOString().slice(0, 10)}.csv` });
        a.click();
    };
    return (
        <div className="d-grid gap-3">
            <form className="dz-panel dz-panel__body d-flex flex-wrap gap-2 align-items-end" onSubmit={(e) => { e.preventDefault(); if (window.confirm(`Lançar ajuste de ${formatCurrency(adj.amount)}? Fica registado na auditoria.`)) run("adj", () => http.post("/admin/finance/adjust", adj), "Ajuste lançado."); }}>
                <strong className="w-100 small"><i className="bi bi-pencil-square me-1"></i>Ajuste manual (correcções, bónus, compensações)</strong>
                <select className="form-select form-select-sm" style={{ width: 140 }} value={adj.accountType} onChange={(e) => setAdj((a) => ({ ...a, accountType: e.target.value }))} aria-label="Conta"><option value="store">Loja</option><option value="carrier">Transportadora</option><option value="platform">DUBANING</option></select>
                <input className="form-control form-control-sm" style={{ width: 90 }} placeholder="ID" value={adj.accountId} onChange={(e) => setAdj((a) => ({ ...a, accountId: e.target.value }))} disabled={adj.accountType === "platform"} aria-label="ID da conta" />
                <input className="form-control form-control-sm" style={{ width: 120 }} placeholder="Valor (±)" value={adj.amount} onChange={(e) => setAdj((a) => ({ ...a, amount: e.target.value }))} aria-label="Valor" />
                <input className="form-control form-control-sm flex-grow-1" style={{ minWidth: 200 }} placeholder="Motivo (obrigatório)" value={adj.note} onChange={(e) => setAdj((a) => ({ ...a, note: e.target.value }))} aria-label="Motivo" />
                <button className="btn btn-sm btn-dz" disabled={busy === "adj"}>Lançar</button>
            </form>
            <div className="dz-panel overflow-hidden">
                <div className="dz-panel__head">
                    <div className="d-flex gap-2">
                        <select className="form-select form-select-sm" value={filter.accountType} onChange={(e) => setFilter((f) => ({ ...f, accountType: e.target.value }))} aria-label="Filtrar conta"><option value="">Todas as contas</option><option value="store">Lojas</option><option value="carrier">Transportadoras</option><option value="platform">DUBANING</option></select>
                        <input className="form-control form-control-sm" style={{ width: 90 }} placeholder="ID" value={filter.accountId} onChange={(e) => setFilter((f) => ({ ...f, accountId: e.target.value }))} aria-label="Filtrar ID" />
                    </div>
                    <div className="d-flex gap-2">
                        <button className="btn btn-sm btn-light" onClick={() => { const p = window.prompt("Emitir as faturas-recibo de comissões do mês (AAAA-MM):", new Date(new Date().getFullYear(), new Date().getMonth() - 1, 15).toISOString().slice(0, 7)); if (p) run("inv", async () => { const r = await http.post("/admin/finance/invoices/run", { period: p }); window.alert(`${r.issued} fatura(s) emitida(s) para ${r.period}.`); }); }} disabled={busy === "inv"}><i className="bi bi-receipt-cutoff me-1"></i>Faturar comissões</button>
                        <button className="btn btn-sm btn-light" onClick={csv} disabled={!data?.length}><i className="bi bi-download me-1"></i>CSV</button>
                    </div>
                </div>
                <div className="table-responsive"><table className="dz-table">
                    <thead><tr><th>Data</th><th>Conta</th><th>Movimento</th><th>Pedido</th><th className="text-end">Valor</th><th>Nota</th></tr></thead>
                    <tbody>
                        {loading && !data ? <tr><td colSpan="6" className="text-center py-4"><span className="spinner-border text-secondary" /></td></tr>
                            : !data?.length ? <tr><td colSpan="6"><div className="dz-empty py-3"><i className="bi bi-journal"></i>Sem movimentos.</div></td></tr>
                            : data.map((e) => (
                                <tr key={e.id}>
                                    <td className="small">{formatDateTime(e.createdAt)}</td>
                                    <td className="small">{e.accountType === "platform" ? "DUBANING" : `${e.accountType === "store" ? "Loja" : "Transp."} #${e.accountId}`}</td>
                                    <td className="small">{ENTRY_LABELS[e.kind] || e.kind}{e.holdReason && <span className="dz-status dz-tone-orange ms-1">retido</span>}</td>
                                    <td className="small">{e.orderId ? `#${e.orderId}` : "—"}</td>
                                    <td className={`text-end fw-semibold ${e.amount < 0 ? "text-danger" : "text-success"}`}>{formatCurrency(e.amount)}</td>
                                    <td className="small text-muted">{e.note}</td>
                                </tr>
                            ))}
                    </tbody>
                </table></div>
            </div>
        </div>
    );
}

export function AdminFinance() {
    const [tab, setTab] = useState("payouts");
    return (
        <div>
            <div className="dz-page-head"><div><h1>Finanças</h1><p>O dinheiro dos clientes fica retido até à entrega. Aqui aprova levantamentos, confirma transferências e depósitos, e consulta cada movimento.</p></div></div>
            <Summary />
            <ul className="nav nav-tabs mb-3">
                {TABS.map((t) => <li className="nav-item" key={t.id}><button className={`nav-link ${tab === t.id ? "active" : ""}`} onClick={() => setTab(t.id)}><i className={`bi ${t.icon} me-1`}></i>{t.label}</button></li>)}
            </ul>
            {tab === "payouts" && <Payouts />}
            {tab === "releases" && <Releases />}
            {tab === "accounts" && <Accounts />}
            {tab === "transfers" && <Transfers />}
            {tab === "remittances" && <Remittances />}
            {tab === "ledger" && <Ledger />}
        </div>
    );
}

export default AdminFinance;
