import { useState } from "react";
import { Offcanvas, Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { StatusBadge } from "../../components/StatusBadge";
import { OrderStepper, OrderTimeline } from "../../components/OrderTracking";
import { MapView } from "../../components/maps/MapView";
import { formatCurrency, formatPhone } from "../../services/format";
import { formatDateTime, directionsUrl } from "../../services/orders";
import { ORDER_STATUS, SELLER_ACTIONS, PAYMENT_LABELS, PAYMENT_STATUS, CARRIER_TYPES } from "../../constants/orders";
import { PLACEHOLDER_IMG, cityCoords } from "../../constants/catalog";

const FILTERS = [
    { key: "all", label: "Todos" },
    { key: "novo", label: "Novos" },
    { key: "progress", label: "Em curso", match: ["confirmado", "preparacao"] },
    { key: "shipping", label: "Em envio", match: ["enviado", "em_rota"] },
    { key: "entregue", label: "Entregues" },
    { key: "cancelado", label: "Cancelados" },
];

function ShippingLabel({ order }) {
    return (
        <div className="dz-print">
            <div className="dz-label">
                <div className="d-flex justify-content-between align-items-start">
                    <strong style={{ fontSize: "1.3rem" }}>DUBANING</strong>
                    <div className="text-end small">{order.carrier?.name}<br />Pedido #{order.id}</div>
                </div>
                <div className="dz-label__code">{order.trackingCode}</div>
                <div className="small"><strong>DE:</strong> {order.store?.name} — {order.store?.address || order.store?.city}, {order.store?.province}</div>
                <hr className="my-2" style={{ borderColor: "#000", opacity: 1 }} />
                <div><strong>PARA:</strong> {order.customerName}</div>
                <div>{formatPhone(order.customerPhone)}</div>
                <div>{order.customerAddress}</div>
                {order.deliveryReference && <div>Ref.: {order.deliveryReference}</div>}
                <hr className="my-2" style={{ borderColor: "#000", opacity: 1 }} />
                <div className="d-flex justify-content-between small">
                    <span>{order.items.reduce((a, i) => a + i.quantity, 0)} artigo(s)</span>
                    <span>{order.paymentMethod === "cash" && order.paymentStatus !== "pago" ? <strong>COBRAR: {formatCurrency(order.total)}</strong> : "PAGO"}</span>
                </div>
            </div>
        </div>
    );
}

function OrderPanel({ id, onClose, onChanged }) {
    const { data: order, loading, reload } = useLoader(id ? `/orders/${id}` : null);
    const { data: couriers } = useLoader(id ? `/orders/${id}/couriers` : null);
    const { addNotification } = useNotification();
    const [busy, setBusy] = useState(false);
    const [update, setUpdate] = useState({ title: "", location: "" });
    const [confirm, setConfirm] = useState(null);
    const [cancelNote, setCancelNote] = useState("");
    const [showLabel, setShowLabel] = useState(false);

    const run = async (fn, ok) => {
        setBusy(true);
        try {
            await fn();
            addNotification(ok, "success");
            reload();
            onChanged();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    const setStatus = (status, note) => run(() => http.patch(`/orders/${id}/status`, { status, note }), `Pedido: ${ORDER_STATUS[status].label}`);

    const storePos = order?.store?.lat ? [order.store.lat, order.store.lng] : cityCoords(order?.store?.city, order?.store?.province);
    const destPos = order?.deliveryLat ? [order.deliveryLat, order.deliveryLng] : null;

    return (
        <Offcanvas show={!!id} onHide={onClose} placement="end" style={{ width: "min(640px, 100vw)" }}>
            <Offcanvas.Header closeButton className="border-bottom">
                <Offcanvas.Title className="h5 d-flex align-items-center gap-2">
                    Pedido #{id} {order && <StatusBadge status={order.status} />}
                </Offcanvas.Title>
            </Offcanvas.Header>
            <Offcanvas.Body className="bg-light">
                {loading && !order ? (
                    <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>
                ) : order ? (
                    <div className="d-grid gap-3">
                        {order.status !== "cancelado" && <div className="dz-section py-3"><OrderStepper status={order.status} /></div>}

                        {/* Acções */}
                        {order.allowedTransitions?.length > 0 && (
                            <div className="dz-section d-flex flex-wrap gap-2">
                                {order.allowedTransitions.map((s) => {
                                    const a = SELLER_ACTIONS[s];
                                    return (
                                        <button key={s} className={`btn ${a.variant} ${s === "cancelado" ? "ms-auto" : ""}`} disabled={busy}
                                            onClick={() => (s === "cancelado" ? setConfirm("cancel") : setStatus(s))}>
                                            <i className={`bi ${a.icon} me-1`}></i>{a.label}
                                        </button>
                                    );
                                })}
                            </div>
                        )}

                        {/* Cliente e entrega */}
                        <div className="dz-panel">
                            <div className="dz-panel__head">
                                <h2><i className={`bi ${CARRIER_TYPES[order.carrier?.type]?.icon || "bi-truck"} me-2`}></i>{order.carrier?.name || "Entrega"}</h2>
                                <button className="btn btn-sm btn-outline-secondary" onClick={() => setShowLabel(true)}><i className="bi bi-printer me-1"></i>Etiqueta</button>
                            </div>
                            <div className="dz-panel__body small d-grid gap-2">
                                <div><span className="text-muted">Cliente:</span> <strong>{order.customerName}</strong> · <a href={`tel:+258${order.customerPhone}`}>{formatPhone(order.customerPhone)}</a></div>
                                <div><span className="text-muted">Endereço:</span> {order.customerAddress}</div>
                                {order.deliveryReference && <div><span className="text-muted">Referência:</span> {order.deliveryReference}</div>}
                                <div><span className="text-muted">Rastreio:</span> <span className="font-monospace fw-semibold">{order.trackingCode}</span></div>
                                <div><span className="text-muted">Previsão:</span> {formatDateTime(order.estimatedDelivery)}</div>
                                {destPos && <a href={directionsUrl({ lat: destPos[0], lng: destPos[1] })} target="_blank" rel="noreferrer"><i className="bi bi-signpost-split me-1"></i>Abrir direcções no Google Maps</a>}
                            </div>
                            <div className="px-3 pb-3">
                                <MapView size="sm" markers={[{ position: storePos, kind: "store", label: "A sua loja" }, { position: destPos || cityCoords(order.deliveryCity, order.deliveryProvince), kind: order.carrier?.type === "pickup" ? "pickup" : "home", label: order.customerName }]} route={[storePos, destPos || cityCoords(order.deliveryCity, order.deliveryProvince)]} />
                            </div>
                        </div>

                        {/* Estafeta */}
                        {order.carrier?.type !== "pickup" && !["entregue", "cancelado"].includes(order.status) && (
                            <div className="dz-panel">
                                <div className="dz-panel__head"><h2><i className="bi bi-person-badge me-2"></i>Estafeta</h2></div>
                                <div className="dz-panel__body">
                                    {order.courier && <div className="small mb-2">Atribuído: <strong>{order.courier.name}</strong> · {formatPhone(order.courier.phone)}</div>}
                                    {couriers?.length ? (
                                        <div className="d-flex gap-2">
                                            <select className="form-select form-select-sm" defaultValue={order.courier?.id || ""} id="courier-select" aria-label="Escolher estafeta">
                                                <option value="" disabled>Escolher estafeta…</option>
                                                {couriers.map((c) => <option key={c.id} value={c.id}>{c.name} · {formatPhone(c.phone)}</option>)}
                                            </select>
                                            <button className="btn btn-sm btn-dz px-3" disabled={busy} onClick={() => {
                                                const v = document.getElementById("courier-select").value;
                                                if (v) run(() => http.patch(`/orders/${id}/courier`, { courierId: Number(v) }), "Estafeta atribuído e notificado");
                                            }}>Atribuir</button>
                                        </div>
                                    ) : (
                                        <small className="text-muted">Sem estafetas registados para {order.carrier?.name}. Pode entregar por conta própria e actualizar o estado aqui.</small>
                                    )}
                                </div>
                            </div>
                        )}

                        {/* Produtos */}
                        <div className="dz-panel">
                            <div className="dz-panel__head"><h2>Produtos</h2><span className="small text-muted">{PAYMENT_LABELS[order.paymentMethod]} · <span style={{ color: PAYMENT_STATUS[order.paymentStatus]?.color }}>{PAYMENT_STATUS[order.paymentStatus]?.label}</span></span></div>
                            {order.items.map((i) => (
                                <div className="dz-order__item border-bottom" key={i.id}>
                                    <img src={i.product?.images?.[0] || PLACEHOLDER_IMG} alt="" />
                                    <div className="flex-grow-1 min-w-0"><div className="fw-semibold text-truncate">{i.productName}</div><small className="text-muted">{formatCurrency(i.price)} × {i.quantity}</small></div>
                                    <strong className="small">{formatCurrency(i.price * i.quantity)}</strong>
                                </div>
                            ))}
                            <div className="dz-panel__body small">
                                <div className="d-flex justify-content-between"><span>Envio</span><span>{formatCurrency(order.shippingFee || 0)}</span></div>
                                <div className="d-flex justify-content-between fw-bold"><span>Total</span><span>{formatCurrency(order.total)}</span></div>
                            </div>
                        </div>

                        {/* Tracking */}
                        <div className="dz-panel">
                            <div className="dz-panel__head"><h2><i className="bi bi-clock-history me-2"></i>Tracking</h2></div>
                            <div className="dz-panel__body">
                                {!["entregue", "cancelado"].includes(order.status) && (
                                    <form className="d-flex flex-wrap gap-2 mb-3" onSubmit={(e) => {
                                        e.preventDefault();
                                        if (update.title.trim().length < 3) return;
                                        run(() => http.post(`/orders/${id}/events`, update), "Actualização enviada ao cliente").then(() => setUpdate({ title: "", location: "" }));
                                    }}>
                                        <input className="form-control form-control-sm flex-grow-1" style={{ minWidth: 200 }} placeholder="Ex.: Embalado e pronto para recolha" value={update.title} onChange={(e) => setUpdate((u) => ({ ...u, title: e.target.value }))} aria-label="Actualização" />
                                        <input className="form-control form-control-sm" style={{ width: 140 }} placeholder="Local (opcional)" value={update.location} onChange={(e) => setUpdate((u) => ({ ...u, location: e.target.value }))} aria-label="Local" />
                                        <button className="btn btn-sm btn-outline-secondary" disabled={busy}>Adicionar</button>
                                    </form>
                                )}
                                <OrderTimeline events={order.events} />
                            </div>
                        </div>
                    </div>
                ) : null}

                <Modal show={confirm === "cancel"} onHide={() => setConfirm(null)} centered>
                    <Modal.Header closeButton><Modal.Title className="h5">Cancelar pedido #{id}?</Modal.Title></Modal.Header>
                    <Modal.Body>
                        <p className="small text-muted">O stock é reposto e o cliente é notificado. Cancelamentos frequentes afectam a reputação da loja.</p>
                        <label className="form-label small fw-semibold" htmlFor="cancel-note">Motivo</label>
                        <input id="cancel-note" className="form-control" value={cancelNote} onChange={(e) => setCancelNote(e.target.value)} placeholder="Ex.: Produto esgotado" />
                    </Modal.Body>
                    <Modal.Footer>
                        <button className="btn btn-light" onClick={() => setConfirm(null)}>Voltar</button>
                        <button className="btn btn-danger" disabled={busy || cancelNote.trim().length < 3} onClick={() => { setStatus("cancelado", cancelNote.trim()); setConfirm(null); }}>Cancelar pedido</button>
                    </Modal.Footer>
                </Modal>

                <Modal show={showLabel} onHide={() => setShowLabel(false)} centered>
                    <Modal.Header closeButton><Modal.Title className="h5">Etiqueta de envio</Modal.Title></Modal.Header>
                    <Modal.Body className="d-flex justify-content-center">{order && <ShippingLabel order={order} />}</Modal.Body>
                    <Modal.Footer><button className="btn btn-dz px-4" onClick={() => window.print()}><i className="bi bi-printer me-1"></i>Imprimir</button></Modal.Footer>
                </Modal>
            </Offcanvas.Body>
        </Offcanvas>
    );
}

/** Exporta os pedidos visíveis para CSV (abre no Excel com acentos correctos). */
function exportCsv(orders) {
    const head = ["Pedido", "Data", "Estado", "Cliente", "Telemóvel", "Cidade", "Produtos", "Subtotal", "Desconto", "Portes", "Total", "Pagamento", "Estado pagamento", "Rastreio"];
    const rows = orders.map((o) => [o.id, new Date(o.createdAt).toLocaleString("pt-PT"), o.status, o.customerName, o.customerPhone, o.deliveryCity, (o.items || []).map((i) => `${i.quantity}x ${i.productName}`).join(" | "), o.subtotal, o.discount || 0, o.shippingFee, o.total, o.paymentMethod, o.paymentStatus, o.trackingCode]);
    const csv = [head, ...rows].map((r) => r.map((c) => `"${String(c ?? "").replace(/"/g, '""')}"`).join(";")).join("\n");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" })), download: `pedidos-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    URL.revokeObjectURL(a.href);
}

export function OrderManager() {
    const { data, loading, error, reload } = useLoader("/orders/store");
    const [filter, setFilter] = useState("all");
    const [q, setQ] = useState("");
    const [openId, setOpenId] = useState(null);

    const f = FILTERS.find((x) => x.key === filter);
    const matches = (o) => filter === "all" || (f.match ? f.match.includes(o.status) : o.status === filter);
    const orders = (data || []).filter(matches).filter((o) => !q || String(o.id).includes(q) || (o.customerName || "").toLowerCase().includes(q.toLowerCase()) || (o.trackingCode || "").includes(q.toUpperCase()));
    const count = (x) => (data || []).filter((o) => x.key === "all" || (x.match ? x.match.includes(o.status) : o.status === x.key)).length;

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Pedidos</h1><p>Confirme, prepare e envie as encomendas dos seus clientes.</p></div>
                <div className="d-flex gap-2">
                    <input type="search" className="form-control" style={{ maxWidth: 280 }} placeholder="Nº, cliente ou código de rastreio" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar pedidos" />
                    <button className="btn btn-light border text-nowrap" onClick={() => exportCsv(orders)} disabled={!orders.length} title="Abre no Excel"><i className="bi bi-download me-1"></i>Exportar</button>
                </div>
            </div>

            <div className="dz-account__tabs mb-3">
                {FILTERS.map((x) => (
                    <button key={x.key} className={`dz-pill-btn ${filter === x.key ? "active" : ""}`} onClick={() => setFilter(x.key)}>
                        {x.label} {data && <span className={x.key === "novo" && count(x) ? "badge bg-danger rounded-pill ms-1" : "text-muted"}>{count(x)}</span>}
                    </button>
                ))}
            </div>

            {error && <div className="alert alert-danger">{error}</div>}
            <div className="dz-panel overflow-hidden">
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead>
                            <tr><th>Pedido</th><th>Cliente</th><th>Produtos</th><th>Entrega</th><th className="text-end">Total</th><th>Estado</th><th></th></tr>
                        </thead>
                        <tbody>
                            {loading && !data ? (
                                <tr><td colSpan="7" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                            ) : orders.length === 0 ? (
                                <tr><td colSpan="7"><div className="dz-empty"><i className="bi bi-inbox"></i>Nenhum pedido encontrado.</div></td></tr>
                            ) : (
                                orders.map((o) => (
                                    <tr key={o.id} style={{ cursor: "pointer" }} onClick={() => setOpenId(o.id)}>
                                        <td><div className="fw-bold">#{o.id}</div><small className="text-muted">{formatDateTime(o.createdAt)}</small></td>
                                        <td><div className="fw-semibold">{o.customerName}</div><small className="text-muted">{o.deliveryCity}</small></td>
                                        <td>
                                            <div className="d-flex align-items-center gap-2">
                                                <img src={o.items[0]?.product?.images?.[0] || PLACEHOLDER_IMG} alt="" className="dz-thumb" style={{ width: 36, height: 36 }} />
                                                <small className="text-truncate d-inline-block" style={{ maxWidth: 180 }}>{o.items[0]?.productName}{o.items.length > 1 ? ` +${o.items.length - 1}` : ""}</small>
                                            </div>
                                        </td>
                                        <td><small><i className={`bi ${CARRIER_TYPES[o.carrier?.type]?.icon || "bi-truck"} me-1`}></i>{o.carrier?.name || o.deliveryMethod}</small>{o.courier && <small className="d-block text-muted">{o.courier.name}</small>}</td>
                                        <td className="text-end fw-bold">{formatCurrency(o.total)}</td>
                                        <td><StatusBadge status={o.status} short /></td>
                                        <td className="text-end"><button className="btn btn-sm btn-light" aria-label={`Abrir pedido ${o.id}`}><i className="bi bi-chevron-right"></i></button></td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <OrderPanel id={openId} onClose={() => setOpenId(null)} onChanged={reload} />
        </div>
    );
}

export default OrderManager;
