import { useState } from "react";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { formatCurrency } from "../../services/format";
import { formatDate } from "../../services/orders";
import { FinancePanel } from "../../components/FinancePanel";

const REMIT_STATUS = { submitted: ["A confirmar", "orange"], confirmed: ["Confirmado", "green"], rejected: ["Recusado", "red"] };
const METHODS = { mpesa: "M-Pesa", emola: "e-Mola", mkesh: "mKesh", bank: "Transferência bancária", cash: "Numerário no escritório" };

/** Dinheiro recebido na entrega: o que cada estafeta tem em mão e o depósito à DUBANING. */
function CashOnDelivery() {
    const { data, loading, reload } = useLoader("/finance/cod");
    const { addNotification } = useNotification();
    const [picked, setPicked] = useState(null);
    const [form, setForm] = useState({ method: "mpesa", reference: "" });
    const [busy, setBusy] = useState(false);
    if (loading && !data) return <div className="text-center py-4"><span className="spinner-border text-secondary" /></div>;
    if (!data) return null;
    const selected = picked ?? new Set(data.orders.map((o) => o.id));
    const total = data.orders.filter((o) => selected.has(o.id)).reduce((a, o) => a + o.toDeposit, 0);
    const toggle = (id) => { const s = new Set(selected); s.has(id) ? s.delete(id) : s.add(id); setPicked(s); };

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            await http.post("/finance/cod/remittances", { orderIds: [...selected], ...form });
            addNotification("Depósito registado. A DUBANING vai confirmar a entrada do valor.", "success");
            setPicked(null);
            setForm({ method: "mpesa", reference: "" });
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="dz-panel overflow-hidden">
            <div className="dz-panel__head">
                <h2><i className="bi bi-cash-coin me-2"></i>Pagamentos na entrega por depositar</h2>
                {data.limit > 0 && <small className={data.outstanding >= data.limit ? "text-danger fw-semibold" : "text-muted"}>Em dívida {formatCurrency(data.outstanding)} de {formatCurrency(data.limit)} permitidos{data.outstanding >= data.limit ? " — pagamento na entrega suspenso" : ""}</small>}
            </div>
            <div className="dz-panel__body small">
                Deposite diariamente o dinheiro recebido, <strong>menos os seus portes</strong>, na conta DUBANING{data.bank?.nib ? <> ({data.bank.name} · NIB <span className="font-monospace">{data.bank.nib}</span>)</> : ""} ou por carteira móvel, e registe aqui a referência. As vendas dos lojistas só são libertadas depois do depósito.
            </div>
            {data.byCourier.length > 0 && (
                <div className="px-3 pb-2 d-flex flex-wrap gap-2">
                    {data.byCourier.map((c) => <span key={c.courier} className="dz-chip"><i className="bi bi-person-badge me-1"></i>{c.courier}: {formatCurrency(c.cash)} ({c.orders})</span>)}
                </div>
            )}
            <div className="table-responsive">
                <table className="dz-table">
                    <thead><tr><th></th><th>Pedido</th><th>Entregue</th><th>Estafeta</th><th className="text-end">Cobrado</th><th className="text-end">Portes</th><th className="text-end">A depositar</th></tr></thead>
                    <tbody>
                        {!data.orders.length ? <tr><td colSpan="7"><div className="dz-empty py-3"><i className="bi bi-check2-circle"></i>Nada por depositar.</div></td></tr>
                            : data.orders.map((o) => (
                                <tr key={o.id}>
                                    <td><input type="checkbox" className="form-check-input" checked={selected.has(o.id)} onChange={() => toggle(o.id)} aria-label={`Incluir pedido ${o.id}`} /></td>
                                    <td>#{o.id}</td>
                                    <td className="small">{formatDate(o.deliveredAt)}</td>
                                    <td className="small">{o.courier}</td>
                                    <td className="text-end">{formatCurrency(o.total)}</td>
                                    <td className="text-end text-muted">−{formatCurrency(o.shippingFee)}</td>
                                    <td className="text-end fw-semibold">{formatCurrency(o.toDeposit)}</td>
                                </tr>
                            ))}
                    </tbody>
                </table>
            </div>
            {data.orders.length > 0 && (
                <form className="dz-panel__body border-top d-flex flex-wrap gap-2 align-items-end" onSubmit={submit}>
                    <div><label className="form-label small fw-semibold" htmlFor="rm-m">Como depositou</label>
                        <select id="rm-m" className="form-select form-select-sm" value={form.method} onChange={(e) => setForm((f) => ({ ...f, method: e.target.value }))}>{Object.entries(METHODS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
                    <div className="flex-grow-1"><label className="form-label small fw-semibold" htmlFor="rm-r">Referência da transferência / talão</label>
                        <input id="rm-r" className="form-control form-control-sm" required minLength={3} value={form.reference} onChange={(e) => setForm((f) => ({ ...f, reference: e.target.value }))} /></div>
                    <button className="btn btn-dz btn-sm px-3" disabled={busy || !selected.size}>Registar depósito de {formatCurrency(total)}</button>
                </form>
            )}
            {data.remittances.length > 0 && (
                <div className="table-responsive border-top">
                    <table className="dz-table">
                        <thead><tr><th>Data</th><th>Referência</th><th className="text-end">Valor</th><th>Pedidos</th><th>Estado</th></tr></thead>
                        <tbody>{data.remittances.map((r) => (
                            <tr key={r.id}><td className="small">{formatDate(r.createdAt)}</td><td className="small font-monospace">{r.reference}</td><td className="text-end">{formatCurrency(r.amount)}</td><td>{r.orders}</td>
                                <td><span className={`dz-status dz-tone-${REMIT_STATUS[r.status][1]}`}>{REMIT_STATUS[r.status][0]}</span>{r.note && r.status === "rejected" && <div className="small text-muted">{r.note}</div>}</td></tr>
                        ))}</tbody>
                    </table>
                </div>
            )}
        </section>
    );
}

export function LogisticsFinance() {
    return (
        <div className="d-grid gap-3">
            <div className="dz-page-head"><div><h1>Finanças</h1><p>Os portes de cada envio entregue entram no seu saldo e ficam disponíveis após o prazo de reclamação. O dinheiro recebido na entrega é depositado à DUBANING.</p></div></div>
            <CashOnDelivery />
            <FinancePanel owner="carrier" />
        </div>
    );
}

export default LogisticsFinance;
