import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { http, errorMessage } from "../../services/api";
import { OrderStepper, OrderTimeline } from "../../components/OrderTracking";
import { StatusBadge } from "../../components/StatusBadge";
import { MapView } from "../../components/maps/MapView";
import { etaText } from "../../services/orders";
import { CARRIER_TYPES } from "../../constants/orders";

export function Track() {
    const { code } = useParams();
    const navigate = useNavigate();
    const [input, setInput] = useState(code || "");
    const [state, setState] = useState({ data: null, loading: !!code, error: "" });

    useEffect(() => {
        if (!code) return;
        let alive = true;
        const load = () =>
            http.get(`/shipping/track/${encodeURIComponent(code)}`)
                .then((data) => alive && setState({ data, loading: false, error: "" }))
                .catch((err) => alive && setState({ data: null, loading: false, error: errorMessage(err, "Código não encontrado.") }));
        load();
        const t = setInterval(load, 60000); // actualização automática
        return () => { alive = false; clearInterval(t); };
    }, [code]);

    const submit = (e) => {
        e.preventDefault();
        const c = input.trim().toUpperCase();
        if (c) {
            setState({ data: null, loading: true, error: "" });
            navigate(`/track/${c}`);
        }
    };

    const d = state.data;
    const ct = d && CARRIER_TYPES[d.carrier?.type];

    return (
        <div className="container py-4" style={{ maxWidth: 1080 }}>
            <section className="dz-track-hero mb-4">
                <div className="row align-items-center g-3">
                    <div className="col-lg-6">
                        <h1 className="h3 fw-bold mb-1"><i className="bi bi-geo-alt me-2" style={{ color: "#FDBA74" }}></i>Rastrear encomenda</h1>
                        <p className="opacity-75 mb-0">Introduza o código de rastreio (começa por <strong>DZ</strong>) que recebeu na confirmação do pedido.</p>
                    </div>
                    <form className="col-lg-6" onSubmit={submit}>
                        <label htmlFor="track-code" className="visually-hidden">Código de rastreio</label>
                        <div className="input-group">
                            <input id="track-code" className="form-control" placeholder="DZXXXXXXXXMZ" value={input} onChange={(e) => setInput(e.target.value)} autoComplete="off" />
                            <button className="btn btn-dz" type="submit">Rastrear</button>
                        </div>
                    </form>
                </div>
            </section>

            {state.loading && <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>}
            {state.error && (
                <div className="dz-section dz-empty"><i className="bi bi-search"></i>{state.error}<div className="small mt-2">Verifique se escreveu o código correctamente.</div></div>
            )}

            {d && (
                <div className="d-grid gap-3">
                    <section className="dz-section">
                        <div className="d-flex flex-wrap justify-content-between gap-2 mb-3">
                            <div>
                                <div className="small text-muted">Encomenda <span className="font-monospace fw-semibold">{d.trackingCode}</span> · {d.itemCount} artigo(s)</div>
                                <div className="fw-bold fs-5">{etaText(d)}</div>
                            </div>
                            <StatusBadge status={d.status} />
                        </div>
                        {d.status !== "cancelado" && <OrderStepper status={d.status} />}
                    </section>

                    <div className="row g-3">
                        <div className="col-lg-7">
                            <section className="dz-panel h-100">
                                <div className="dz-panel__head">
                                    <h2><i className="bi bi-map me-2"></i>{d.store.city} → {d.destination.city || d.destination.province}</h2>
                                    {d.route.current && d.status === "em_rota" && <span className="dz-status" style={{ color: "#15803D", background: "#F0FDF4" }}>Estafeta a caminho</span>}
                                </div>
                                <div className="p-2">
                                    <MapView
                                        size="lg"
                                        markers={[
                                            { position: d.route.origin, kind: "store", label: `Origem: ${d.store.name} (${d.store.city})` },
                                            { position: d.route.destination, kind: d.carrier?.type === "pickup" ? "pickup" : "home", label: `Destino: ${d.destination.city}` },
                                            ...(d.route.current && d.status === "em_rota" ? [{ position: d.route.current, kind: "rider", label: "Última posição do estafeta" }] : []),
                                        ]}
                                        route={[d.route.origin, d.status === "em_rota" ? d.route.current : null, d.route.destination]}
                                    />
                                    <small className="text-muted d-block mt-2 px-1">Por privacidade, o destino mostra apenas o centro da cidade.</small>
                                </div>
                            </section>
                        </div>
                        <div className="col-lg-5 d-grid gap-3 align-content-start">
                            <section className="dz-panel">
                                <div className="dz-panel__head"><h2>Envio</h2></div>
                                <div className="dz-panel__body small d-grid gap-2">
                                    <div className="d-flex justify-content-between"><span className="text-muted">Vendedor</span><Link to={`/store/${d.store.id}`} className="fw-semibold">{d.store.name}</Link></div>
                                    <div className="d-flex justify-content-between"><span className="text-muted">Transporte</span><strong>{ct && <i className={`bi ${ct.icon} me-1`}></i>}{d.carrier?.name || "—"}</strong></div>
                                    <div className="d-flex justify-content-between"><span className="text-muted">Origem</span><strong>{d.store.city}, {d.store.province}</strong></div>
                                    <div className="d-flex justify-content-between"><span className="text-muted">Destino</span><strong>{d.destination.city}, {d.destination.province}</strong></div>
                                </div>
                            </section>
                            <section className="dz-panel">
                                <div className="dz-panel__head"><h2><i className="bi bi-clock-history me-2"></i>Histórico</h2></div>
                                <div className="dz-panel__body"><OrderTimeline events={d.events} /></div>
                            </section>
                        </div>
                    </div>
                </div>
            )}

            {!code && (
                <div className="row g-3">
                    {[
                        { icon: "bi-receipt", t: "Onde está o código?", p: "Na página de confirmação do pedido e em «Os meus pedidos». Cada loja envia separadamente, com o seu próprio código." },
                        { icon: "bi-key", t: "Código de entrega", p: "Ao receber, mostre ao estafeta o código de 4 dígitos que aparece no detalhe do pedido. Só assim a entrega é confirmada." },
                        { icon: "bi-headset", t: "Atraso na entrega?", p: "Se passar a data prevista, fale com o vendedor pelo chat ou abra uma reclamação no apoio ao cliente." },
                    ].map((c) => (
                        <div className="col-md-4" key={c.t}>
                            <div className="dz-section h-100"><i className={`bi ${c.icon} fs-3`} style={{ color: "var(--dz-orange)" }}></i><h2 className="h6 fw-bold mt-2">{c.t}</h2><p className="small text-muted mb-0">{c.p}</p></div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default Track;
