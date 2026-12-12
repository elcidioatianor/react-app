import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { formatCurrency } from "../../services/format";
import { DocRow } from "../../components/FiscalDocuments";
import { useOpenDocument } from "../../services/documents";

const QUOTE_STATUS = {
    open: ["Aguarda resposta", "bg-warning text-dark"],
    quoted: ["Cotação recebida", "bg-primary"],
    revision: ["Revisão pedida", "bg-info text-dark"],
    accepted: ["Aceite", "bg-success"],
    declined: ["Recusado", "bg-danger"],
    cancelled: ["Cancelado", "bg-secondary"],
    expired: ["Expirado", "bg-secondary"],
};
const date = (d) => (d ? new Date(d).toLocaleDateString("pt-PT") : "—");
export const QuoteBadge = ({ status }) => <span className={`badge ${QUOTE_STATUS[status]?.[1] || "bg-secondary"}`}>{QUOTE_STATUS[status]?.[0] || status}</span>;

/** Tabela das linhas de uma cotação. */
export function QuotationTable({ q }) {
    return (
        <div className="table-responsive">
            <table className="table table-sm align-middle mb-2 small">
                <thead><tr><th>Produto</th><th className="text-end">Qtd.</th><th className="text-end">Preço</th><th className="text-end">Desc.</th><th className="text-end">Total</th></tr></thead>
                <tbody>
                    {q.lines.map((l) => (
                        <tr key={l.productId}>
                            <td>{l.name}</td><td className="text-end">{l.quantity}</td><td className="text-end">{formatCurrency(l.unitPrice)}</td>
                            <td className="text-end">{l.discountPct ? `${l.discountPct}%` : ""}</td>
                            <td className="text-end">{formatCurrency(l.unitPrice * l.quantity * (1 - (l.discountPct || 0) / 100))}</td>
                        </tr>
                    ))}
                    <tr><td colSpan={4} className="text-end text-muted">Portes</td><td className="text-end">{q.shippingFee == null ? <span className="text-muted">no checkout</span> : formatCurrency(q.shippingFee)}</td></tr>
                    <tr className="fw-bold"><td colSpan={4} className="text-end">Total</td><td className="text-end" style={{ color: "var(--dz-orange)" }}>{formatCurrency(q.total)}</td></tr>
                </tbody>
            </table>
            <div className="small text-muted d-flex flex-wrap gap-3">
                <span><i className="bi bi-calendar-check me-1"></i>Válida até {date(q.validUntil)}</span>
                {q.deliveryDays ? <span><i className="bi bi-truck me-1"></i>Entrega em {q.deliveryDays} dia(s) após pagamento</span> : null}
                {q.paymentTerms && <span><i className="bi bi-cash-coin me-1"></i>{q.paymentTerms}</span>}
            </div>
            {q.notes && <p className="small mt-2 mb-0 p-2 rounded bg-light">{q.notes}</p>}
        </div>
    );
}

export function Timeline({ events }) {
    const LABEL = { open: "Pedido enviado", quoted: "Cotação enviada", revision: "Revisão pedida", accepted: "Cotação aceite", declined: "Recusado pela loja", cancelled: "Cancelado", expired: "Expirou" };
    return (
        <ul className="list-unstyled small mb-0">
            {[...(events || [])].reverse().map((e, i) => (
                <li key={i} className="mb-2"><strong>{LABEL[e.type] || e.type}</strong> <span className="text-muted">· {new Date(e.at).toLocaleString("pt-PT")}</span>{e.note && <div className="text-muted">{e.note}</div>}</li>
            ))}
        </ul>
    );
}

export function AccountQuotes() {
    const [tab, setTab] = useState("open");
    const { data, loading } = useLoader(`/quotes?as=buyer${tab ? `&status=${tab}` : ""}`);
    return (
        <div className="dz-section">
            <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
                <h1 className="h5 fw-bold mb-0"><i className="bi bi-file-earmark-text me-2"></i>Cotações</h1>
                <div className="btn-group btn-group-sm">
                    {[["open", "Em curso"], ["accepted", "Aceites"], ["", "Todas"]].map(([k, l]) => <button key={k} type="button" className={`btn ${tab === k ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setTab(k)}>{l}</button>)}
                </div>
            </div>
            {loading && !data ? <div className="text-center py-4"><span className="spinner-border text-secondary" /></div>
                : !data?.quotes?.length ? (
                    <div className="dz-empty"><i className="bi bi-file-earmark-text"></i>Sem pedidos de cotação.<div className="small text-muted mt-1">Na página de um produto, use "Pedir cotação" para comprar em quantidade ou em nome de empresa.</div></div>
                ) : (
                    <div className="list-group">
                        {data.quotes.map((q) => (
                            <Link key={q.id} to={`/account/quotes/${q.id}`} className="list-group-item list-group-item-action d-flex gap-3 align-items-center">
                                <div className="flex-grow-1 min-w-0">
                                    <div className="fw-semibold text-truncate">{q.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</div>
                                    <small className="text-muted">{q.reference} · {q.store?.name} · {date(q.createdAt)}</small>
                                </div>
                                {q.current && <strong className="small text-nowrap">{formatCurrency(q.current.total)}</strong>}
                                <QuoteBadge status={q.status} />
                            </Link>
                        ))}
                    </div>
                )}
        </div>
    );
}

export function AccountQuoteDetail() {
    const { id } = useParams();
    const navigate = useNavigate();
    const { addNotification } = useNotification();
    const { data, loading, error, reload } = useLoader(`/quotes/${id}`);
    const { open, opening } = useOpenDocument();
    const [revision, setRevision] = useState(null);
    const [busy, setBusy] = useState(false);

    if (loading && !data) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (error || !data) return <div className="dz-section dz-empty"><i className="bi bi-exclamation-circle"></i>{error || "Não encontrado."}</div>;
    const q = data.quote;
    const cur = q.current;
    const act = async (fn, ok) => {
        setBusy(true);
        try { await fn(); addNotification(ok, "success"); reload(); } catch (e) { addNotification(errorMessage(e), "error"); } finally { setBusy(false); }
    };

    return (
        <div className="d-grid gap-3">
            <div className="d-flex flex-wrap align-items-center gap-2">
                <Link to="/account/quotes" className="btn btn-sm btn-light"><i className="bi bi-arrow-left"></i></Link>
                <h1 className="h5 fw-bold mb-0">Cotação {q.reference}</h1>
                <QuoteBadge status={q.status} />
                <span className="ms-auto small text-muted"><i className="bi bi-shop me-1"></i><Link to={`/store/${q.store?.id}`}>{q.store?.name}</Link></span>
            </div>

            <div className="row g-3">
                <div className="col-lg-8 d-grid gap-3 align-content-start">
                    <section className="dz-section">
                        <h2 className="h6 fw-bold">O que pediu</h2>
                        <ul className="small mb-2">{q.items.map((i) => <li key={i.productId}>{i.quantity}× <Link to={`/product/${i.productId}`}>{i.name}</Link>{i.notes ? ` — ${i.notes}` : ""}</li>)}</ul>
                        <div className="small text-muted">
                            {q.deliveryCity || q.deliveryProvince ? <>Entrega: {[q.deliveryCity, q.deliveryProvince].filter(Boolean).join(", ")} · </> : null}
                            {q.neededBy ? <>Precisa até {date(q.neededBy)} · </> : null}
                            {q.billing?.nuit ? <>Empresa: {q.billing.name} (NUIT {q.billing.nuit})</> : "Consumidor final"}
                        </div>
                        {q.message && <p className="small mt-2 mb-0 p-2 rounded bg-light">{q.message}</p>}
                    </section>

                    {cur ? (
                        <section className="dz-section">
                            <div className="d-flex align-items-center mb-2">
                                <h2 className="h6 fw-bold mb-0 flex-grow-1">Proposta da loja (versão {cur.version})</h2>
                                {cur.expired && <span className="badge bg-secondary">Expirada</span>}
                            </div>
                            <QuotationTable q={cur} />
                            {q.status === "quoted" && !cur.expired && (
                                <div className="d-flex flex-wrap gap-2 mt-3">
                                    <button type="button" className="btn btn-dz px-4" onClick={() => navigate(`/checkout?quotation=${cur.id}`)}><i className="bi bi-check2-circle me-1"></i>Aceitar e pagar</button>
                                    <button type="button" className="btn btn-outline-secondary" onClick={() => setRevision("")}>Pedir revisão</button>
                                </div>
                            )}
                        </section>
                    ) : q.status === "declined" ? (
                        <section className="dz-section"><div className="alert alert-danger mb-0 small"><strong>A loja recusou o pedido.</strong> {q.declineReason}</div></section>
                    ) : ["open", "revision"].includes(q.status) && (
                        <section className="dz-section small text-muted"><i className="bi bi-hourglass-split me-1"></i>À espera da resposta da loja. Recebe uma notificação e SMS quando a cotação chegar.</section>
                    )}
                    {q.status === "expired" && q.quotations.length > 0 && (
                        <section className="dz-section small">A cotação expirou. <button type="button" className="btn btn-link btn-sm p-0" onClick={() => setRevision("")}>Pedir uma nova proposta</button></section>
                    )}
                    {q.orderId && <section className="dz-section small"><i className="bi bi-bag-check me-1 text-success"></i>Convertida no <Link to={`/account/orders/${q.orderId}`}>pedido #{q.orderId}</Link>.</section>}
                </div>

                <div className="col-lg-4 d-grid gap-3 align-content-start">
                    {q.quotations.some((x) => x.documentId) && (
                        <section className="dz-section">
                            <h2 className="h6 fw-bold">Documentos</h2>
                            {q.quotations.filter((x) => x.documentId).map((x) => (
                                <DocRow key={x.id} doc={{ id: x.documentId, type: "QT", fullNumber: `v${x.version}${x.status === "superseded" ? " (substituída)" : ""}`, issuedAt: x.createdAt, total: x.total, taxTotal: 0 }} onOpen={open} opening={opening} />
                            ))}
                        </section>
                    )}
                    <section className="dz-section">
                        <h2 className="h6 fw-bold">Histórico</h2>
                        <Timeline events={q.events} />
                    </section>
                    {["open", "quoted", "revision"].includes(q.status) && (
                        <button type="button" className="btn btn-link text-danger text-decoration-none" disabled={busy} onClick={() => act(() => http.post(`/quotes/${q.id}/cancel`, {}), "Pedido cancelado.")}>Cancelar pedido de cotação</button>
                    )}
                </div>
            </div>

            <Modal show={revision != null} onHide={() => setRevision(null)} centered>
                <Modal.Header closeButton><Modal.Title className="h5">Pedir revisão</Modal.Title></Modal.Header>
                <Modal.Body>
                    <label className="form-label small" htmlFor="rev-msg">O que pretende alterar? (quantidades, preço, prazo, portes…)</label>
                    <textarea id="rev-msg" className="form-control" rows={4} maxLength={1000} value={revision || ""} onChange={(e) => setRevision(e.target.value)} />
                </Modal.Body>
                <Modal.Footer>
                    <button type="button" className="btn btn-light" onClick={() => setRevision(null)}>Cancelar</button>
                    <button type="button" className="btn btn-dz" disabled={busy || !revision?.trim()} onClick={() => act(() => http.post(`/quotes/${q.id}/revision`, { message: revision }), "Pedido de revisão enviado.").then(() => setRevision(null))}>Enviar</button>
                </Modal.Footer>
            </Modal>
        </div>
    );
}
