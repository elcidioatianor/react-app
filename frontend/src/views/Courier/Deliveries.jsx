import { useState } from "react";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { StatusBadge } from "../../components/StatusBadge";
import { MapView } from "../../components/maps/MapView";
import { formatCurrency, formatPhone } from "../../services/format";
import { directionsUrl, formatDateTime } from "../../services/orders";
import { cityCoords } from "../../constants/catalog";

function getPosition() {
    return new Promise((resolve) => {
        if (!navigator.geolocation) return resolve({});
        navigator.geolocation.getCurrentPosition(
            (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude }),
            () => resolve({}),
            { enableHighAccuracy: true, timeout: 8000 }
        );
    });
}

function DeliveryCard({ o, onChanged }) {
    const { addNotification } = useNotification();
    const [busy, setBusy] = useState(false);
    const [showMap, setShowMap] = useState(false);
    const [modal, setModal] = useState(null); // 'deliver' | 'fail'
    const [code, setCode] = useState("");
    const [reason, setReason] = useState("Cliente ausente");

    const storePos = o.store?.lat ? [o.store.lat, o.store.lng] : cityCoords(o.store?.city, o.store?.province);
    const destPos = o.deliveryLat ? [o.deliveryLat, o.deliveryLng] : cityCoords(o.deliveryCity, o.deliveryProvince);
    const collect = o.paymentMethod === "cash" && o.paymentStatus !== "pago";

    const run = async (fn, ok) => {
        setBusy(true);
        try {
            await fn(await getPosition());
            addNotification(ok, "success");
            setModal(null);
            onChanged();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    return (
        <article className="dz-delivery">
            <header className="d-flex justify-content-between align-items-center px-3 pt-3">
                <div><strong>#{o.id}</strong> <small className="text-muted font-monospace">{o.trackingCode}</small></div>
                <StatusBadge status={o.status} short />
            </header>
            <div className="dz-delivery__route small">
                <i className="bi bi-shop" style={{ color: "var(--dz-orange)" }}></i>
                <div>
                    <div className="fw-bold">Recolha: {o.store?.name}</div>
                    <div className="text-muted">{o.store?.address || o.store?.city}</div>
                    <div className="d-flex gap-3 mt-1">
                        {o.store?.phone && <a href={`tel:+258${o.store.phone}`}><i className="bi bi-telephone me-1"></i>Ligar</a>}
                        <a href={directionsUrl({ lat: storePos?.[0], lng: storePos?.[1], address: o.store?.address })} target="_blank" rel="noreferrer"><i className="bi bi-signpost-split me-1"></i>Direcções</a>
                    </div>
                </div>
                <i className="bi bi-three-dots-vertical text-muted"></i><div></div>
                <i className="bi bi-house-door-fill text-primary"></i>
                <div>
                    <div className="fw-bold">Entrega: {o.customerName}</div>
                    <div className="text-muted">{o.customerAddress}</div>
                    {o.deliveryReference && <div className="text-muted">Ref.: {o.deliveryReference}</div>}
                    <div className="d-flex gap-3 mt-1">
                        <a href={`tel:+258${o.customerPhone}`}><i className="bi bi-telephone me-1"></i>{formatPhone(o.customerPhone)}</a>
                        <a href={directionsUrl({ lat: destPos?.[0], lng: destPos?.[1], address: o.customerAddress })} target="_blank" rel="noreferrer"><i className="bi bi-signpost-split me-1"></i>Direcções</a>
                    </div>
                </div>
            </div>
            <div className="px-3 pb-2 small text-muted">
                {o.items.map((i) => `${i.quantity}× ${i.productName}`).join(" · ")}
            </div>
            {collect && (
                <div className="mx-3 mb-3 p-2 rounded-3 d-flex justify-content-between align-items-center" style={{ background: "#FEF3C7" }}>
                    <span className="small fw-semibold"><i className="bi bi-cash-coin me-1"></i>Cobrar ao cliente</span>
                    <strong>{formatCurrency(o.total)}</strong>
                </div>
            )}
            <div className="px-3 pb-2">
                <button className="btn btn-link btn-sm p-0 text-decoration-none" onClick={() => setShowMap((v) => !v)}>
                    <i className={`bi ${showMap ? "bi-chevron-up" : "bi-map"} me-1`}></i>{showMap ? "Esconder mapa" : "Ver no mapa"}
                </button>
                {showMap && <div className="mt-2"><MapView size="sm" markers={[{ position: storePos, kind: "store", label: o.store?.name }, { position: destPos, kind: "home", label: o.customerName }]} route={[storePos, destPos]} /></div>}
            </div>

            {o.status === "confirmado" && <div className="px-3 pb-3"><div className="alert alert-light small mb-0"><i className="bi bi-hourglass-split me-1"></i>A loja ainda está a preparar a encomenda.</div></div>}
            {["preparacao", "enviado"].includes(o.status) && (
                <div className="px-3 pb-3">
                    <button className="btn btn-dz btn-lg w-100" disabled={busy} onClick={() => run((pos) => http.post(`/courier/orders/${o.id}/pickup`, pos), "Boa viagem! O cliente foi avisado.")}>
                        <i className="bi bi-box-arrow-up me-1"></i>Recolhi — iniciar entrega
                    </button>
                </div>
            )}
            {o.status === "em_rota" && (
                <>
                    <div className="dz-delivery__actions">
                        <button className="btn btn-outline-secondary" disabled={busy} onClick={() => run(async (pos) => {
                            if (!pos.lat) throw Object.assign(new Error("gps"), { response: { message: "Active a localização do telemóvel." } });
                            return http.post(`/courier/orders/${o.id}/location`, pos);
                        }, "Localização partilhada com o cliente")}>
                            <i className="bi bi-broadcast me-1"></i>Partilhar posição
                        </button>
                        <button className="btn btn-outline-danger" onClick={() => setModal("fail")}><i className="bi bi-exclamation-triangle me-1"></i>Não entregue</button>
                    </div>
                    <div className="px-3 pb-3">
                        <button className="btn btn-success btn-lg w-100 fw-bold" onClick={() => { setCode(""); setModal("deliver"); }}>
                            <i className="bi bi-check2-circle me-1"></i>Confirmar entrega
                        </button>
                    </div>
                </>
            )}
            {o.status === "entregue" && <div className="px-3 pb-3 small text-success"><i className="bi bi-check-circle me-1"></i>Entregue {formatDateTime(o.deliveredAt)}</div>}

            <Modal show={modal === "deliver"} onHide={() => setModal(null)} centered>
                <form onSubmit={(e) => { e.preventDefault(); run((pos) => http.post(`/courier/orders/${o.id}/deliver`, { code, ...pos }), "Entrega confirmada!"); }}>
                    <Modal.Header closeButton><Modal.Title className="h5">Confirmar entrega #{o.id}</Modal.Title></Modal.Header>
                    <Modal.Body>
                        {collect && <div className="alert alert-warning small"><i className="bi bi-cash-coin me-1"></i>Confirme que recebeu <strong>{formatCurrency(o.total)}</strong>.</div>}
                        <label className="form-label fw-semibold" htmlFor={`code-${o.id}`}>Código de entrega do cliente</label>
                        <input id={`code-${o.id}`} className="form-control form-control-lg text-center fw-bold" style={{ letterSpacing: ".5em", fontSize: "1.6rem" }} inputMode="numeric" maxLength={4} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
                        <small className="text-muted">O cliente vê este código de 4 dígitos no detalhe do pedido.</small>
                    </Modal.Body>
                    <Modal.Footer><button type="button" className="btn btn-light" onClick={() => setModal(null)}>Voltar</button><button className="btn btn-success px-4" disabled={busy || code.length !== 4}>Confirmar</button></Modal.Footer>
                </form>
            </Modal>

            <Modal show={modal === "fail"} onHide={() => setModal(null)} centered>
                <Modal.Header closeButton><Modal.Title className="h5">Tentativa sem sucesso</Modal.Title></Modal.Header>
                <Modal.Body>
                    {["Cliente ausente", "Cliente não atende o telefone", "Endereço não encontrado", "Cliente recusou a encomenda", "Sem dinheiro para pagar"].map((r) => (
                        <div className="form-check mb-2" key={r}>
                            <input className="form-check-input" type="radio" id={`f-${o.id}-${r}`} checked={reason === r} onChange={() => setReason(r)} />
                            <label className="form-check-label" htmlFor={`f-${o.id}-${r}`}>{r}</label>
                        </div>
                    ))}
                </Modal.Body>
                <Modal.Footer><button className="btn btn-light" onClick={() => setModal(null)}>Voltar</button><button className="btn btn-danger" disabled={busy} onClick={() => run((pos) => http.post(`/courier/orders/${o.id}/fail`, { reason, ...pos }), "Registado. O cliente foi avisado.")}>Registar</button></Modal.Footer>
            </Modal>
        </article>
    );
}

export function CourierDeliveries({ scope = "active" }) {
    const { data, loading, error, reload } = useLoader(`/courier/orders?scope=${scope}`);
    const { data: summary, reload: reloadSummary } = useLoader("/courier/summary");
    const refresh = () => { reload(); reloadSummary(); };

    return (
        <div className="dz-courier">
            {scope === "active" && summary && (
                <div className="row g-2 mb-3">
                    {[["Em curso", summary.active, "dz-tone-orange", "bi-bicycle"], ["Hoje", summary.today, "dz-tone-green", "bi-check2-circle"], ["Total", summary.total, "dz-tone-blue", "bi-trophy"]].map(([l, v, t, i]) => (
                        <div className="col-4" key={l}>
                            <div className="dz-kpi flex-column text-center gap-1 py-3">
                                <span className={`dz-kpi__icon ${t}`} style={{ width: 36, height: 36, fontSize: "1rem" }}><i className={`bi ${i}`}></i></span>
                                <span className="dz-kpi__value">{v}</span><span className="dz-kpi__label">{l}</span>
                            </div>
                        </div>
                    ))}
                </div>
            )}
            <div className="d-flex justify-content-between align-items-center mb-2">
                <h1 className="h5 fw-bold mb-0">{scope === "active" ? "Entregas em curso" : "Entregas concluídas"}</h1>
                <button className="btn btn-sm btn-light" onClick={refresh} aria-label="Actualizar"><i className="bi bi-arrow-clockwise"></i></button>
            </div>
            {error && <div className="alert alert-danger">{error}</div>}
            {loading && !data ? (
                <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>
            ) : !data?.length ? (
                <div className="dz-section dz-empty"><i className="bi bi-bicycle"></i>{scope === "active" ? "Sem entregas atribuídas de momento." : "Ainda não concluiu entregas."}</div>
            ) : (
                data.map((o) => <DeliveryCard key={o.id} o={o} onChanged={refresh} />)
            )}
        </div>
    );
}

export default CourierDeliveries;

export const CourierActive = () => <CourierDeliveries scope="active" />;
export const CourierDone = () => <CourierDeliveries key="done" scope="done" />;
