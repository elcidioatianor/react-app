import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { formatCurrency } from "../../services/format";
import { QuoteBadge, QuotationTable, Timeline } from "../Account/Quotes";
import { useOpenDocument } from "../../services/documents";

const date = (d) => (d ? new Date(d).toLocaleDateString("pt-PT") : "—");

export function SellerQuotes() {
    const [tab, setTab] = useState("open");
    const { data, loading } = useLoader(`/quotes?as=seller${tab ? `&status=${tab}` : ""}`);
    const c = data?.counts || {};
    return (
        <div className="dz-panel">
            <div className="dz-panel__head d-flex flex-wrap gap-2 align-items-center">
                <h2 className="mb-0 flex-grow-1"><i className="bi bi-file-earmark-text me-2"></i>Pedidos de cotação</h2>
                <div className="btn-group btn-group-sm">
                    {[["open", `Por responder (${(c.open || 0) + (c.revision || 0)})`], ["quoted", `Enviadas (${c.quoted || 0})`], ["accepted", `Aceites (${c.accepted || 0})`], ["", "Todas"]].map(([k, l]) => (
                        <button key={k} type="button" className={`btn ${tab === k ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setTab(k)}>{l}</button>
                    ))}
                </div>
            </div>
            <div className="dz-panel__body">
                {loading && !data ? <div className="text-center py-4"><span className="spinner-border text-secondary" /></div>
                    : !data?.quotes?.length ? <div className="dz-empty"><i className="bi bi-inbox"></i>Sem pedidos nesta lista.<div className="small text-muted mt-1">Os clientes pedem cotação na página dos seus produtos. Pode desligar esta opção nas definições da loja.</div></div>
                        : (
                            <div className="list-group">
                                {(tab === "open" ? data.quotes.filter((q) => q.status !== "quoted") : data.quotes).map((q) => (
                                    <Link key={q.id} to={`/seller/quotes/${q.id}`} className="list-group-item list-group-item-action d-flex gap-3 align-items-center">
                                        <div className="flex-grow-1 min-w-0">
                                            <div className="fw-semibold text-truncate">{q.items.map((i) => `${i.quantity}× ${i.name}`).join(", ")}</div>
                                            <small className="text-muted">{q.reference} · {q.buyer?.name}{q.billing?.nuit ? ` · ${q.billing.name}` : ""} · {date(q.createdAt)}{q.neededBy ? ` · precisa até ${date(q.neededBy)}` : ""}</small>
                                        </div>
                                        {q.current && <strong className="small text-nowrap">{formatCurrency(q.current.total)}</strong>}
                                        <QuoteBadge status={q.status} />
                                    </Link>
                                ))}
                            </div>
                        )}
            </div>
        </div>
    );
}

/** Editor da proposta: linhas com preço/desconto, portes, validade e condições. */
function QuotationEditor({ q, onSent }) {
    const { addNotification } = useNotification();
    const prev = q.current || q.quotations[0];
    const [lines, setLines] = useState(() => (prev?.lines || q.items).map((l) => ({ productId: l.productId, name: l.name, quantity: l.quantity, unitPrice: l.unitPrice ?? l.listPrice ?? "", discountPct: l.discountPct || 0 })));
    const [shipMode, setShipMode] = useState(prev?.shippingFee == null ? "checkout" : "fixed");
    const [shippingFee, setShippingFee] = useState(prev?.shippingFee ?? 0);
    const [validDays, setValidDays] = useState(7);
    const [deliveryDays, setDeliveryDays] = useState(prev?.deliveryDays || "");
    const [paymentTerms, setPaymentTerms] = useState(prev?.paymentTerms || "Pagamento na DUBANING antes do envio");
    const [notes, setNotes] = useState(prev?.notes || "");
    const [busy, setBusy] = useState(false);
    const setLine = (i, k, v) => setLines((ls) => ls.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
    const lineTotal = (l) => (Number(l.unitPrice) || 0) * (Number(l.quantity) || 0) * (1 - (Number(l.discountPct) || 0) / 100);
    const total = lines.reduce((a, l) => a + lineTotal(l), 0) + (shipMode === "fixed" ? Number(shippingFee) || 0 : 0);

    const send = async () => {
        setBusy(true);
        try {
            await http.post(`/quotes/${q.id}/quotation`, {
                lines: lines.map((l) => ({ ...l, quantity: Number(l.quantity), unitPrice: Number(l.unitPrice), discountPct: Number(l.discountPct) || 0 })),
                shippingFee: shipMode === "fixed" ? Number(shippingFee) || 0 : null, validDays, deliveryDays: Number(deliveryDays) || null, paymentTerms, notes,
            });
            addNotification("Cotação enviada ao cliente (PDF incluído).", "success");
            onSent();
        } catch (e) {
            addNotification(errorMessage(e), "error");
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="dz-panel">
            <div className="dz-panel__head"><h2>{q.quotations.length ? "Nova versão da proposta" : "Responder com cotação"}</h2></div>
            <div className="dz-panel__body d-grid gap-3">
                <div className="table-responsive">
                    <table className="table table-sm align-middle small mb-0">
                        <thead><tr><th>Produto</th><th style={{ width: 90 }}>Qtd.</th><th style={{ width: 130 }}>Preço unit. (MT)</th><th style={{ width: 90 }}>Desc. %</th><th className="text-end">Total</th></tr></thead>
                        <tbody>
                            {lines.map((l, i) => (
                                <tr key={l.productId}>
                                    <td>{l.name}</td>
                                    <td><input type="number" min="1" className="form-control form-control-sm" value={l.quantity} onChange={(e) => setLine(i, "quantity", e.target.value)} aria-label="Quantidade" /></td>
                                    <td><input type="number" min="0" step="0.01" className="form-control form-control-sm" value={l.unitPrice} onChange={(e) => setLine(i, "unitPrice", e.target.value)} aria-label="Preço unitário" /></td>
                                    <td><input type="number" min="0" max="90" className="form-control form-control-sm" value={l.discountPct} onChange={(e) => setLine(i, "discountPct", e.target.value)} aria-label="Desconto" /></td>
                                    <td className="text-end">{formatCurrency(lineTotal(l))}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                <div className="row g-2 small">
                    <div className="col-md-6">
                        <label className="form-label fw-semibold">Portes</label>
                        <div className="d-flex gap-2 align-items-center">
                            <select className="form-select form-select-sm" style={{ maxWidth: 200 }} value={shipMode} onChange={(e) => setShipMode(e.target.value)} aria-label="Portes">
                                <option value="checkout">Calculados no checkout</option>
                                <option value="fixed">Valor fixo acordado</option>
                            </select>
                            {shipMode === "fixed" && <input type="number" min="0" className="form-control form-control-sm" style={{ maxWidth: 120 }} value={shippingFee} onChange={(e) => setShippingFee(e.target.value)} aria-label="Valor dos portes" />}
                        </div>
                    </div>
                    <div className="col-6 col-md-3">
                        <label className="form-label fw-semibold" htmlFor="qe-valid">Validade (dias)</label>
                        <input id="qe-valid" type="number" min="1" max="60" className="form-control form-control-sm" value={validDays} onChange={(e) => setValidDays(e.target.value)} />
                    </div>
                    <div className="col-6 col-md-3">
                        <label className="form-label fw-semibold" htmlFor="qe-days">Prazo de entrega (dias)</label>
                        <input id="qe-days" type="number" min="0" className="form-control form-control-sm" value={deliveryDays} onChange={(e) => setDeliveryDays(e.target.value)} />
                    </div>
                    <div className="col-md-6">
                        <label className="form-label fw-semibold" htmlFor="qe-terms">Condições de pagamento</label>
                        <input id="qe-terms" className="form-control form-control-sm" maxLength={200} value={paymentTerms} onChange={(e) => setPaymentTerms(e.target.value)} />
                    </div>
                    <div className="col-md-6">
                        <label className="form-label fw-semibold" htmlFor="qe-notes">Observações</label>
                        <input id="qe-notes" className="form-control form-control-sm" maxLength={1000} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Garantia, marca, alternativas…" />
                    </div>
                </div>
                <div className="d-flex flex-wrap align-items-center gap-3">
                    <div className="fw-bold">Total: <span style={{ color: "var(--dz-orange)" }}>{formatCurrency(total)}</span></div>
                    <small className="text-muted flex-grow-1">Os preços são finais para o cliente{q.store ? "" : ""}. A DUBANING retém a comissão habitual sobre os produtos.</small>
                    <button type="button" className="btn btn-dz px-4" disabled={busy || lines.some((l) => !(Number(l.unitPrice) > 0))} onClick={send}>{busy ? <span className="spinner-border spinner-border-sm" /> : <><i className="bi bi-send me-1"></i>Enviar cotação</>}</button>
                </div>
            </div>
        </section>
    );
}

export function SellerQuoteDetail() {
    const { id } = useParams();
    const { addNotification } = useNotification();
    const { data, loading, error, reload } = useLoader(`/quotes/${id}`);
    const { open, opening } = useOpenDocument();
    const [decline, setDecline] = useState(null);
    const [busy, setBusy] = useState(false);

    if (loading && !data) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (error || !data) return <div className="dz-empty"><i className="bi bi-exclamation-circle"></i>{error || "Não encontrado."}</div>;
    const q = data.quote;
    const canRespond = ["open", "revision", "quoted"].includes(q.status);
    const lastRevision = [...(q.events || [])].reverse().find((e) => e.type === "revision");

    const doDecline = async () => {
        setBusy(true);
        try { await http.post(`/quotes/${q.id}/decline`, { reason: decline }); addNotification("Pedido recusado.", "success"); setDecline(null); reload(); } catch (e) { addNotification(errorMessage(e), "error"); } finally { setBusy(false); }
    };

    return (
        <div className="d-grid gap-3">
            <div className="d-flex flex-wrap align-items-center gap-2">
                <Link to="/seller/quotes" className="btn btn-sm btn-light"><i className="bi bi-arrow-left"></i></Link>
                <h1 className="h5 fw-bold mb-0">{q.reference}</h1>
                <QuoteBadge status={q.status} />
                {canRespond && q.status !== "quoted" && <button type="button" className="btn btn-sm btn-outline-danger ms-auto" onClick={() => setDecline("")}>Recusar</button>}
            </div>
            <div className="row g-3">
                <div className="col-lg-8 d-grid gap-3 align-content-start">
                    <section className="dz-panel">
                        <div className="dz-panel__head"><h2>Pedido do cliente</h2></div>
                        <div className="dz-panel__body small">
                            <ul className="mb-2">{q.items.map((i) => <li key={i.productId}><strong>{i.quantity}×</strong> {i.name} <span className="text-muted">(catálogo {formatCurrency(i.listPrice)}/un.)</span>{i.notes ? ` — ${i.notes}` : ""}</li>)}</ul>
                            <div className="text-muted">
                                Cliente: {q.buyer?.name}{q.billing?.nuit ? <> · <strong>{q.billing.name}</strong> (NUIT {q.billing.nuit})</> : " · consumidor final"}
                                {q.deliveryCity || q.deliveryProvince ? <> · entrega em {[q.deliveryCity, q.deliveryProvince].filter(Boolean).join(", ")}</> : null}
                                {q.neededBy ? <> · precisa até {date(q.neededBy)}</> : null}
                            </div>
                            {q.message && <p className="mt-2 mb-0 p-2 rounded bg-light">{q.message}</p>}
                            {q.status === "revision" && lastRevision?.note && <div className="alert alert-info mt-2 mb-0 py-2"><strong>Revisão pedida:</strong> {lastRevision.note}</div>}
                        </div>
                    </section>
                    {q.current && (
                        <section className="dz-panel">
                            <div className="dz-panel__head"><h2>Proposta enviada (versão {q.current.version})</h2></div>
                            <div className="dz-panel__body"><QuotationTable q={q.current} /></div>
                        </section>
                    )}
                    {canRespond && <QuotationEditor q={q} onSent={reload} />}
                    {q.orderId && <div className="alert alert-success small mb-0">O cliente aceitou e criou o pedido <Link to="/seller/orders">#{q.orderId}</Link>.</div>}
                </div>
                <div className="col-lg-4 d-grid gap-3 align-content-start">
                    {q.quotations.length > 0 && (
                        <section className="dz-panel">
                            <div className="dz-panel__head"><h2>Versões</h2></div>
                            <div className="dz-panel__body small">
                                {q.quotations.map((x) => (
                                    <div key={x.id} className="d-flex align-items-center gap-2 py-1 border-bottom">
                                        <span className="flex-grow-1">v{x.version} · {formatCurrency(x.total)} · <span className="text-muted">{x.status === "sent" ? (x.expired ? "expirada" : "activa") : x.status === "superseded" ? "substituída" : x.status}</span></span>
                                        {x.documentId && <button type="button" className="btn btn-sm btn-outline-secondary" disabled={opening === x.documentId} onClick={() => open({ id: x.documentId })}><i className="bi bi-file-earmark-pdf"></i></button>}
                                    </div>
                                ))}
                            </div>
                        </section>
                    )}
                    <section className="dz-panel">
                        <div className="dz-panel__head"><h2>Histórico</h2></div>
                        <div className="dz-panel__body"><Timeline events={q.events} /></div>
                    </section>
                </div>
            </div>
            <Modal show={decline != null} onHide={() => setDecline(null)} centered>
                <Modal.Header closeButton><Modal.Title className="h5">Recusar pedido</Modal.Title></Modal.Header>
                <Modal.Body>
                    <label className="form-label small" htmlFor="dec-reason">Motivo (o cliente vai ver)</label>
                    <input id="dec-reason" className="form-control" maxLength={300} value={decline || ""} onChange={(e) => setDecline(e.target.value)} placeholder="Ex.: sem stock para esta quantidade." />
                </Modal.Body>
                <Modal.Footer>
                    <button type="button" className="btn btn-light" onClick={() => setDecline(null)}>Voltar</button>
                    <button type="button" className="btn btn-danger" disabled={busy} onClick={doDecline}>Recusar</button>
                </Modal.Footer>
            </Modal>
        </div>
    );
}
