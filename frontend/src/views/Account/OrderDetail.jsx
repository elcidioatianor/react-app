import { useState } from "react";
import { PaymentStatus } from "../../components/PaymentStatus";
import { Link, useParams } from "react-router-dom";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { StatusBadge } from "../../components/StatusBadge";
import { OrderDocuments } from "../../components/FiscalDocuments";
import { OrderStepper, OrderTimeline } from "../../components/OrderTracking";
import { MapView } from "../../components/maps/MapView";
import { formatCurrency, formatPhone } from "../../services/format";
import { etaText, formatDateTime } from "../../services/orders";
import { PAYMENT_LABELS, PAYMENT_STATUS, CARRIER_TYPES } from "../../constants/orders";
import { PLACEHOLDER_IMG, cityCoords } from "../../constants/catalog";

const CANCEL_REASONS = ["Já não preciso do produto", "Encontrei mais barato", "Escolhi o endereço errado", "O vendedor demora a responder", "Outro motivo"];

export function OrderDetail() {
    const { id } = useParams();
    const { data: order, loading, error, reload } = useLoader(`/orders/${id}`);
    const { addNotification } = useNotification();
    const [cancelOpen, setCancelOpen] = useState(false);
    const [reason, setReason] = useState(CANCEL_REASONS[0]);
    const [busy, setBusy] = useState(false);

    if (loading && !order) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (error || !order) {
        return (
            <div className="dz-section dz-empty">
                <i className="bi bi-exclamation-circle"></i>{error || "Pedido não encontrado."}
                <div className="mt-3"><Link to="/account/orders" className="btn btn-dz px-4">Voltar aos pedidos</Link></div>
            </div>
        );
    }

    const act = async (fn, ok) => {
        setBusy(true);
        try {
            await fn();
            addNotification(ok, "success");
            window.dispatchEvent(new Event("notifications:changed"));
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    const ct = CARRIER_TYPES[order.carrier?.type] || CARRIER_TYPES.motoboy;
    const storePos = order.store?.lat ? [order.store.lat, order.store.lng] : cityCoords(order.store?.city, order.store?.province);
    const destPos = order.deliveryLat ? [order.deliveryLat, order.deliveryLng] : cityCoords(order.deliveryCity, order.deliveryProvince);
    const riderEvent = [...(order.events || [])].reverse().find((e) => e.lat && e.lng);
    const riderPos = order.status === "em_rota" && riderEvent ? [riderEvent.lat, riderEvent.lng] : null;
    const active = !["entregue", "cancelado"].includes(order.status);
    const pay = PAYMENT_STATUS[order.paymentStatus];

    return (
        <div className="d-grid gap-3">
            <div className="d-flex flex-wrap align-items-center gap-2">
                <Link to="/account/orders" className="btn btn-sm btn-light"><i className="bi bi-arrow-left"></i></Link>
                <h1 className="h5 fw-bold mb-0">Pedido #{order.id}</h1>
                <StatusBadge status={order.status} />
                <span className="text-muted small ms-auto">Feito a {formatDateTime(order.createdAt)}</span>
            </div>

            {/* Progresso */}
            <section className="dz-section">
                <div className="d-flex flex-wrap justify-content-between gap-2 mb-3">
                    <div>
                        <div className="fw-bold fs-5">{etaText(order)}</div>
                        {order.status === "cancelado" && order.cancelReason && <div className="text-muted small">Motivo: {order.cancelReason}</div>}
                    </div>
                    {order.trackingCode && (
                        <div className="text-end">
                            <small className="text-muted d-block">Código de rastreio</small>
                            <button type="button" className="btn btn-link p-0 fw-bold text-decoration-none font-monospace" style={{ color: "var(--dz-orange)" }}
                                onClick={() => { navigator.clipboard?.writeText(order.trackingCode); addNotification("Código copiado", "success"); }}
                                title="Copiar código">
                                {order.trackingCode} <i className="bi bi-copy small"></i>
                            </button>
                        </div>
                    )}
                </div>
                {order.status !== "cancelado" && <OrderStepper status={order.status} />}
            </section>

            <div className="row g-3">
                <div className="col-lg-7 d-grid gap-3 align-content-start">
                    {active && order.deliveryCode && (
                        <section className="dz-code-box">
                            <div className="small fw-semibold mb-1"><i className="bi bi-key me-1"></i>Código de entrega</div>
                            <strong>{order.deliveryCode}</strong>
                            <div className="small text-muted mt-1">Mostre este código ao estafeta <u>apenas</u> quando receber a encomenda.</div>
                        </section>
                    )}

                    <section className="dz-panel">
                        <div className="dz-panel__head"><h2><i className="bi bi-map me-2"></i>Rota da entrega</h2>{riderPos && <span className="dz-status" style={{ color: "#15803D", background: "#F0FDF4" }}>Estafeta a caminho</span>}</div>
                        <div className="p-2">
                            <MapView
                                markers={[
                                    { position: storePos, kind: "store", label: `Loja: ${order.store?.name}` },
                                    { position: destPos, kind: order.carrier?.type === "pickup" ? "pickup" : "home", label: order.carrier?.type === "pickup" ? order.carrier.name : "Entrega" },
                                    ...(riderPos ? [{ position: riderPos, kind: "rider", label: "Estafeta" }] : []),
                                ]}
                                route={[storePos, riderPos, destPos]}
                            />
                        </div>
                    </section>

                    <section className="dz-panel">
                        <div className="dz-panel__head"><h2><i className="bi bi-clock-history me-2"></i>Histórico</h2></div>
                        <div className="dz-panel__body"><OrderTimeline events={order.events} /></div>
                    </section>
                </div>

                <div className="col-lg-5 d-grid gap-3 align-content-start">
                    <section className="dz-panel">
                        <div className="dz-panel__head">
                            <h2>Produtos</h2>
                            <Link to={`/store/${order.store?.id}`} className="small text-decoration-none"><i className="bi bi-shop me-1"></i>{order.store?.name}</Link>
                        </div>
                        {order.items.map((i) => (
                            <div className="dz-order__item border-bottom" key={i.id}>
                                <img src={i.product?.images?.[0] || PLACEHOLDER_IMG} alt="" />
                                <div className="flex-grow-1 min-w-0">
                                    <Link to={`/product/${i.productId}`} className="fw-semibold text-body text-decoration-none d-block text-truncate">{i.productName}</Link>
                                    <small className="text-muted">{formatCurrency(i.price)} × {i.quantity}</small>
                                </div>
                                {order.status === "entregue" && <Link to={`/product/${i.productId}#reviews`} className="btn btn-sm btn-outline-secondary">Avaliar</Link>}
                            </div>
                        ))}
                        <div className="dz-panel__body small">
                            <div className="d-flex justify-content-between mb-1"><span>Subtotal</span><span>{formatCurrency(order.subtotal ?? order.total - (order.shippingFee || 0))}</span></div>
                            <div className="d-flex justify-content-between mb-2"><span>Envio ({order.carrier?.name || "—"})</span><span>{order.shippingFee ? formatCurrency(order.shippingFee) : "Grátis"}</span></div>
                            {order.discount > 0 && <div className="d-flex justify-content-between mb-2 text-success"><span>Cupão {order.couponCode}</span><span>−{formatCurrency(order.discount)}</span></div>}
                            <div className="d-flex justify-content-between fw-bold fs-6 border-top pt-2"><span>Total</span><span style={{ color: "var(--dz-orange)" }}>{formatCurrency(order.total)}</span></div>
                            <div className="d-flex justify-content-between mt-2 text-muted">
                                <span>{PAYMENT_LABELS[order.paymentMethod] || order.paymentMethod}</span>
                                {pay && <span style={{ color: pay.color }} className="fw-semibold">{pay.label}</span>}
                            </div>
                            {order.payment && order.paymentStatus === "pendente" && order.status !== "cancelado" && (
                                <div className="mt-3"><PaymentStatus payment={order.payment} onChange={(p) => p.status === "succeeded" && reload?.()} /></div>
                            )}
                        </div>
                    </section>

                    <section className="dz-panel">
                        <div className="dz-panel__head"><h2><i className={`bi ${ct.icon} me-2`}></i>Entrega</h2></div>
                        <div className="dz-panel__body small d-grid gap-2">
                            <div><span className="text-muted">Serviço:</span> <strong>{order.carrier?.name || "—"}</strong> <span className="text-muted">({ct.label})</span></div>
                            {order.carrier?.type === "pickup" ? (
                                <div><span className="text-muted">Levantar em:</span> {order.carrier.address}, {order.carrier.city}<br /><span className="text-muted">{order.carrier.openingHours}</span></div>
                            ) : (
                                <div>
                                    <span className="text-muted">Para:</span> {order.customerName} · {formatPhone(order.customerPhone)}<br />
                                    {order.customerAddress}
                                    {order.deliveryReference && <><br /><span className="text-muted">Ref.:</span> {order.deliveryReference}</>}
                                </div>
                            )}
                            {order.courier && (
                                <div className="d-flex align-items-center gap-2 p-2 rounded" style={{ background: "#F0FDF4" }}>
                                    <i className="bi bi-person-badge fs-4 text-success"></i>
                                    <div className="flex-grow-1"><div className="fw-semibold">{order.courier.name}</div><div className="text-muted">Estafeta</div></div>
                                    <a href={`tel:+258${order.courier.phone}`} className="btn btn-sm btn-success"><i className="bi bi-telephone"></i> Ligar</a>
                                </div>
                            )}
                        </div>
                    </section>

                    <OrderDocuments orderId={order.id} />

                    <section className="dz-section d-grid gap-2">
                        {["enviado", "em_rota"].includes(order.status) && (
                            <button className="btn btn-success" disabled={busy} onClick={() => act(() => http.post(`/orders/${order.id}/confirm-receipt`), "Obrigado! Recepção confirmada.")}>
                                <i className="bi bi-check2-circle me-1"></i>Confirmar que recebi
                            </button>
                        )}
                        <Link to={`/chat/${order.store?.ownerId}`} className="btn btn-outline-secondary"><i className="bi bi-chat-dots me-1"></i>Falar com o vendedor</Link>
                        <Link to={`/track/${order.trackingCode}`} className="btn btn-outline-secondary"><i className="bi bi-share me-1"></i>Link de rastreio</Link>
                        {["novo", "confirmado"].includes(order.status) && (
                            <button className="btn btn-link text-danger text-decoration-none" onClick={() => setCancelOpen(true)}>Cancelar pedido</button>
                        )}
                    </section>
                </div>
            </div>

            <Modal show={cancelOpen} onHide={() => setCancelOpen(false)} centered>
                <Modal.Header closeButton><Modal.Title className="h5">Cancelar pedido #{order.id}</Modal.Title></Modal.Header>
                <Modal.Body>
                    <p className="small text-muted">O stock é devolvido à loja e, se já pagou, o valor é reembolsado para a mesma carteira.</p>
                    {CANCEL_REASONS.map((r) => (
                        <div className="form-check mb-2" key={r}>
                            <input className="form-check-input" type="radio" name="reason" id={`r-${r}`} checked={reason === r} onChange={() => setReason(r)} />
                            <label className="form-check-label" htmlFor={`r-${r}`}>{r}</label>
                        </div>
                    ))}
                </Modal.Body>
                <Modal.Footer>
                    <button className="btn btn-light" onClick={() => setCancelOpen(false)}>Manter pedido</button>
                    <button className="btn btn-danger" disabled={busy} onClick={() => act(() => http.post(`/orders/${order.id}/cancel`, { reason }), "Pedido cancelado.").then(() => setCancelOpen(false))}>Cancelar pedido</button>
                </Modal.Footer>
            </Modal>
        </div>
    );
}

export default OrderDetail;
