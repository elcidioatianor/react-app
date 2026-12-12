import { useState } from "react";
import { Link } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { MapView } from "../../components/maps/MapView";
import { formatCurrency } from "../../services/format";
import { CARRIER_TYPES } from "../../constants/orders";
import { PROVINCES } from "../../constants/catalog";

const BENEFITS = [
    { icon: "bi-graph-up-arrow", title: "Volume de envios", text: "Receba encomendas de centenas de lojas em todo o país, sem custos de angariação." },
    { icon: "bi-phone", title: "Portal e app para estafetas", text: "Atribua envios, acompanhe a equipa e confirme entregas com código do cliente." },
    { icon: "bi-cash-coin", title: "Pagamentos previsíveis", text: "Portes faturados por entrega concluída, com relatórios mensais." },
    { icon: "bi-geo-alt", title: "Rastreio integrado", text: "Os clientes acompanham o envio em tempo real, o que reduz chamadas e reclamações." },
];

const EMPTY = { companyName: "", legalName: "", nuit: "", contactName: "", phone: "", email: "", website: "", type: "transportadora", fleetSize: "", provinces: [], message: "", accept: false };

export function LogisticsPartners() {
    const { data: partners } = useLoader("/shipping/partners");
    const [f, setF] = useState(EMPTY);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const [done, setDone] = useState(null);
    const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
    const toggleProv = (p) => setF((x) => ({ ...x, provinces: x.provinces.includes(p) ? x.provinces.filter((y) => y !== p) : [...x.provinces, p] }));

    const submit = async (e) => {
        e.preventDefault();
        if (!f.accept) return setError("Aceite o tratamento dos dados para continuar.");
        setBusy(true);
        setError("");
        try {
            const res = await http.post("/shipping/partners/apply", { ...f, fleetSize: f.fleetSize ? Number(f.fleetSize) : null });
            setDone(res.message);
            setF(EMPTY);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const companies = (partners || []).filter((p) => p.type !== "pickup");
    const pickups = (partners || []).filter((p) => p.type === "pickup" && p.lat);

    return (
        <div className="container py-3 d-grid gap-4">
            <section className="dz-campaign-hero" style={{ "--c-bg": "#0F172A", "--c-accent": "#EA580C" }}>
                <span className="dz-campaign-strip__kicker">Logística DUBANING</span>
                <h1>Entregamos Moçambique, juntos</h1>
                <p className="lead opacity-75 mb-4" style={{ maxWidth: 640 }}>Uma rede de transportadoras, motoboys e pontos de recolha que leva as encomendas das lojas DUBANING a todas as 11 províncias.</p>
                <div className="d-flex flex-wrap gap-2">
                    <a href="#candidatura" className="btn btn-dz btn-lg px-4"><i className="bi bi-truck me-2"></i>Seja parceiro de entregas</a>
                    <Link to="/track" className="btn btn-outline-light btn-lg px-4">Rastrear encomenda</Link>
                </div>
            </section>

            <section>
                <h2 className="dz-section__title mb-3">Parceiros de entrega</h2>
                <div className="row g-3">
                    {companies.map((c) => {
                        const ct = CARRIER_TYPES[c.type];
                        const from = Math.min(...Object.values(c.rates || {}).filter(Boolean).map((r) => r.fee));
                        return (
                            <div className="col-md-6 col-xl-4" key={c.id}>
                                <div className="dz-panel h-100 dz-panel__body">
                                    <div className="d-flex align-items-center gap-3 mb-2">
                                        {c.logoUrl ? <img src={c.logoUrl} alt="" className="rounded-3" style={{ width: 52, height: 52, objectFit: "cover" }} /> : <span className={`dz-kpi__icon ${ct.tone}`} style={{ width: 52, height: 52 }}><i className={`bi ${ct.icon}`}></i></span>}
                                        <div><div className="fw-bold">{c.name}</div><small className="text-muted">{ct.label}</small></div>
                                    </div>
                                    {c.description && <p className="small text-muted mb-2">{c.description}</p>}
                                    <div className="small d-grid gap-1">
                                        <div><i className="bi bi-geo me-1 text-muted"></i>{c.provinces?.length ? c.provinces.join(", ") : "Todas as províncias"}</div>
                                        {Number.isFinite(from) && <div><i className="bi bi-tag me-1 text-muted"></i>A partir de <strong>{formatCurrency(from)}</strong></div>}
                                        <div><i className={`bi ${c.cashOnDelivery ? "bi-cash" : "bi-phone"} me-1 text-muted`}></i>{c.cashOnDelivery ? "Aceita pagamento na entrega" : "Pagamento móvel"}</div>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </section>

            {pickups.length > 0 && (
                <section className="dz-panel">
                    <div className="dz-panel__head"><h2><i className="bi bi-shop-window me-2"></i>Pontos de recolha</h2><small className="text-muted">{pickups.length} pontos</small></div>
                    <div className="row g-0">
                        <div className="col-lg-8 p-2"><MapView markers={pickups.map((p) => ({ position: [p.lat, p.lng], kind: "pickup", label: `${p.name} — ${p.address} (${p.openingHours || ""})` }))} size="lg" /></div>
                        <div className="col-lg-4" style={{ maxHeight: 476, overflowY: "auto" }}>
                            {pickups.map((p) => (
                                <div key={p.id} className="dz-acc-row">
                                    <span className="dz-kpi__icon dz-tone-purple" style={{ width: 36, height: 36, fontSize: "1rem" }}><i className="bi bi-box-seam"></i></span>
                                    <div className="min-w-0"><div className="fw-semibold small">{p.name.replace("Ponto DUBANING — ", "")}</div><small className="text-muted d-block">{p.address}, {p.city}</small><small className="text-muted">{p.openingHours}</small></div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>
            )}

            <section>
                <h2 className="dz-section__title mb-3">Porquê ser parceiro</h2>
                <div className="row g-3">
                    {BENEFITS.map((b) => (
                        <div className="col-sm-6 col-xl-3" key={b.title}>
                            <div className="dz-section h-100"><span className="dz-kpi__icon dz-tone-orange mb-2"><i className={`bi ${b.icon}`}></i></span><h3 className="h6 fw-bold">{b.title}</h3><p className="small text-muted mb-0">{b.text}</p></div>
                        </div>
                    ))}
                </div>
            </section>

            <section id="candidatura" className="dz-panel">
                <div className="dz-panel__head"><h2><i className="bi bi-file-earmark-text me-2"></i>Candidatura de parceiro de entregas</h2></div>
                {done ? (
                    <div className="dz-panel__body text-center py-5">
                        <i className="bi bi-check-circle text-success display-5"></i>
                        <h3 className="h5 fw-bold mt-3">Obrigado!</h3>
                        <p className="text-muted">{done}</p>
                        <button className="btn btn-dz-outline px-4" onClick={() => setDone(null)}>Enviar outra candidatura</button>
                    </div>
                ) : (
                    <form className="dz-panel__body row g-3" onSubmit={submit} noValidate>
                        {error && <div className="col-12"><div className="alert alert-danger small py-2 mb-0">{error}</div></div>}
                        <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="ap-c">Nome da empresa *</label><input id="ap-c" className="form-control" value={f.companyName} onChange={set("companyName")} required /></div>
                        <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="ap-l">Denominação social</label><input id="ap-l" className="form-control" value={f.legalName} onChange={set("legalName")} placeholder="Ex.: Transportes Rovuma, Lda" /></div>
                        <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="ap-n">NUIT</label><input id="ap-n" className="form-control" inputMode="numeric" maxLength={9} value={f.nuit} onChange={set("nuit")} /></div>
                        <div className="col-md-4">
                            <label className="form-label small fw-semibold" htmlFor="ap-t">Tipo de serviço</label>
                            <select id="ap-t" className="form-select" value={f.type} onChange={set("type")}>
                                <option value="transportadora">Transportadora (camião/carrinha)</option>
                                <option value="motoboy">Motoboy / entregas urbanas</option>
                                <option value="pickup">Ponto de recolha (loja/agente)</option>
                            </select>
                        </div>
                        <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="ap-f">Frota (nº de veículos)</label><input id="ap-f" type="number" min="0" className="form-control" value={f.fleetSize} onChange={set("fleetSize")} /></div>
                        <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="ap-cn">Pessoa de contacto *</label><input id="ap-cn" className="form-control" value={f.contactName} onChange={set("contactName")} required /></div>
                        <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="ap-p">Telemóvel *</label><input id="ap-p" type="tel" className="form-control" value={f.phone} onChange={set("phone")} placeholder="84 123 4567" required /></div>
                        <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="ap-e">E-mail</label><input id="ap-e" type="email" className="form-control" value={f.email} onChange={set("email")} /></div>
                        <div className="col-12">
                            <div className="form-label small fw-semibold">Províncias onde opera</div>
                            <div className="d-flex flex-wrap gap-2">{PROVINCES.map((p) => <button type="button" key={p} className={`dz-pill-btn ${f.provinces.includes(p) ? "active" : ""}`} onClick={() => toggleProv(p)} aria-pressed={f.provinces.includes(p)}>{p}</button>)}</div>
                        </div>
                        <div className="col-12"><label className="form-label small fw-semibold" htmlFor="ap-m">Fale-nos da sua operação</label><textarea id="ap-m" rows={3} className="form-control" value={f.message} onChange={set("message")} placeholder="Rotas, armazéns, horários, experiência com comércio electrónico…" maxLength={1000} /></div>
                        <div className="col-12"><div className="form-check"><input className="form-check-input" type="checkbox" id="ap-a" checked={f.accept} onChange={set("accept")} /><label className="form-check-label small" htmlFor="ap-a">Autorizo a DUBANING a usar estes dados para analisar a candidatura (<Link to="/legal/privacy">Privacidade</Link>).</label></div></div>
                        <div className="col-12 text-end"><button className="btn btn-dz btn-lg px-5" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Enviar candidatura</button></div>
                    </form>
                )}
            </section>
        </div>
    );
}

export default LogisticsPartners;
