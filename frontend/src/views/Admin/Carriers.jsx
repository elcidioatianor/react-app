import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { MapView } from "../../components/maps/MapView";
import { LocationPicker } from "../../components/maps/LocationPicker";
import { CARRIER_TYPES } from "../../constants/orders";
import { PROVINCES, PROVINCE_CITIES, cityCoords } from "../../constants/catalog";
import { EMPTY_CARRIER } from "../../constants/logistics";

const TIERS = [
    { key: "city", label: "Mesma cidade" },
    { key: "province", label: "Mesma província" },
    { key: "national", label: "Outra província" },
];



export function CarrierForm({ value, onChange }) {
    const set = (k, v) => onChange({ ...value, [k]: v });
    const setRate = (tier, field, v) => {
        const rates = { ...(value.rates || {}) };
        rates[tier] = { ...(rates[tier] || { fee: 0, minDays: 1, maxDays: 3 }), [field]: v === "" ? "" : Number(v) };
        set("rates", rates);
    };
    const toggleTier = (tier, on) => set("rates", { ...(value.rates || {}), [tier]: on ? { fee: 0, minDays: 1, maxDays: 3 } : null });
    const toggleProvince = (p) => {
        const list = value.provinces || [];
        set("provinces", list.includes(p) ? list.filter((x) => x !== p) : [...list, p]);
    };

    return (
        <div className="d-grid gap-3">
            <div className="row g-3">
                <div className="col-md-7"><label className="form-label small fw-semibold" htmlFor="cr-name">Nome</label><input id="cr-name" className="form-control" value={value.name} onChange={(e) => set("name", e.target.value)} /></div>
                <div className="col-md-5">
                    <label className="form-label small fw-semibold" htmlFor="cr-type">Tipo</label>
                    <select id="cr-type" className="form-select" value={value.type} onChange={(e) => set("type", e.target.value)}>
                        {Object.entries(CARRIER_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                    </select>
                </div>
                <div className="col-md-8"><label className="form-label small fw-semibold" htmlFor="cr-desc">Descrição (vista pelo cliente)</label><input id="cr-desc" className="form-control" value={value.description || ""} onChange={(e) => set("description", e.target.value)} /></div>
                <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="cr-phone">Telefone</label><input id="cr-phone" className="form-control" value={value.phone || ""} onChange={(e) => set("phone", e.target.value)} /></div>
            </div>

            <div>
                <div className="small fw-semibold mb-2">Tarifas por distância (loja → cliente)</div>
                <div className="table-responsive">
                    <table className="dz-table border rounded">
                        <thead><tr><th>Escalão</th><th>Activo</th><th>Preço (MT)</th><th>Prazo mín.</th><th>Prazo máx. (dias)</th></tr></thead>
                        <tbody>
                            {TIERS.map((t) => {
                                const r = value.rates?.[t.key];
                                return (
                                    <tr key={t.key}>
                                        <td className="fw-semibold small">{t.label}</td>
                                        <td><input type="checkbox" className="form-check-input" checked={!!r} onChange={(e) => toggleTier(t.key, e.target.checked)} aria-label={`Activar ${t.label}`} /></td>
                                        <td><input type="number" min="0" className="form-control form-control-sm" style={{ width: 100 }} disabled={!r} value={r?.fee ?? ""} onChange={(e) => setRate(t.key, "fee", e.target.value)} aria-label={`Preço ${t.label}`} /></td>
                                        <td><input type="number" min="0" className="form-control form-control-sm" style={{ width: 70 }} disabled={!r} value={r?.minDays ?? ""} onChange={(e) => setRate(t.key, "minDays", e.target.value)} aria-label={`Prazo mínimo ${t.label}`} /></td>
                                        <td><input type="number" min="0" className="form-control form-control-sm" style={{ width: 70 }} disabled={!r} value={r?.maxDays ?? ""} onChange={(e) => setRate(t.key, "maxDays", e.target.value)} aria-label={`Prazo máximo ${t.label}`} /></td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
                <small className="text-muted">Maputo Cidade e Maputo Província contam como a mesma área. Prazo 0 = entrega no mesmo dia.</small>
            </div>

            {value.type !== "pickup" ? (
                <div>
                    <div className="small fw-semibold mb-2">Cobertura <span className="text-muted fw-normal">(nenhuma seleccionada = todo o país)</span></div>
                    <div className="d-flex flex-wrap gap-2">
                        {PROVINCES.map((p) => (
                            <button type="button" key={p} className={`dz-pill-btn ${(value.provinces || []).includes(p) ? "active" : ""}`} onClick={() => toggleProvince(p)} aria-pressed={(value.provinces || []).includes(p)}>{p}</button>
                        ))}
                    </div>
                </div>
            ) : (
                <div className="row g-3">
                    <div className="col-md-6">
                        <label className="form-label small fw-semibold" htmlFor="cr-prov">Província</label>
                        <select id="cr-prov" className="form-select" value={value.province || ""} onChange={(e) => onChange({ ...value, province: e.target.value, city: (PROVINCE_CITIES[e.target.value] || [""])[0] })}>
                            {PROVINCES.map((p) => <option key={p}>{p}</option>)}
                        </select>
                    </div>
                    <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="cr-city">Cidade</label><input id="cr-city" className="form-control" value={value.city || ""} onChange={(e) => set("city", e.target.value)} /></div>
                    <div className="col-md-7"><label className="form-label small fw-semibold" htmlFor="cr-addr">Endereço do ponto</label><input id="cr-addr" className="form-control" value={value.address || ""} onChange={(e) => set("address", e.target.value)} /></div>
                    <div className="col-md-5"><label className="form-label small fw-semibold" htmlFor="cr-hours">Horário</label><input id="cr-hours" className="form-control" value={value.openingHours || ""} onChange={(e) => set("openingHours", e.target.value)} placeholder="Seg–Sáb, 08:00–18:00" /></div>
                    <div className="col-12"><LocationPicker kind="pickup" value={value.lat && value.lng ? [value.lat, value.lng] : null} fallbackCenter={cityCoords(value.city, value.province)} onChange={([lat, lng]) => onChange({ ...value, lat, lng })} height={220} /></div>
                </div>
            )}

            <div className="d-flex flex-wrap gap-4">
                <div className="form-check form-switch"><input className="form-check-input" type="checkbox" id="cr-cod" checked={!!value.cashOnDelivery} onChange={(e) => set("cashOnDelivery", e.target.checked)} /><label className="form-check-label small" htmlFor="cr-cod">Aceita pagamento na entrega</label></div>
                <div className="form-check form-switch"><input className="form-check-input" type="checkbox" id="cr-active" checked={!!value.isActive} onChange={(e) => set("isActive", e.target.checked)} /><label className="form-check-label small" htmlFor="cr-active">Activo (visível no checkout)</label></div>
            </div>
        </div>
    );
}

const STATUS = {
    active: ["Activo", "dz-tone-green"],
    pending: ["Candidatura", "dz-tone-orange"],
    suspended: ["Suspenso", "dz-tone-red"],
};

const TABS = [
    { key: "partners", label: "Parceiros activos", match: (c) => c.status !== "pending" && c.status !== "suspended" && c.type !== "pickup" },
    { key: "pickup", label: "Pontos de recolha", match: (c) => c.type === "pickup" && c.status !== "pending" },
    { key: "pending", label: "Candidaturas", match: (c) => c.status === "pending" },
    { key: "suspended", label: "Suspensos", match: (c) => c.status === "suspended" },
];

export function AdminCarriers() {
    const { data, loading } = useLoader("/admin/carriers");
    const { addNotification } = useNotification();
    const navigate = useNavigate();
    const [tab, setTab] = useState("partners");
    const [editing, setEditing] = useState(null);
    const [busy, setBusy] = useState(false);

    const create = async () => {
        setBusy(true);
        try {
            const body = { ...editing, provinces: editing.provinces?.length ? editing.provinces : null };
            const c = await http.post("/admin/carriers", body);
            addNotification("Transportadora criada", "success");
            setEditing(null);
            navigate(`/admin/carriers/${c.id}`);
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    const list = data || [];
    const t = TABS.find((x) => x.key === tab);
    const shown = list.filter(t.match);
    const pickups = list.filter((c) => c.type === "pickup" && c.lat && c.status === "active");
    const totals = {
        partners: list.filter((c) => c.status === "active" && c.type !== "pickup").length,
        couriers: list.reduce((a, c) => a + (c.courierCount || 0), 0),
        active: list.reduce((a, c) => a + (c.activeShipments || 0), 0),
        pending: list.filter((c) => c.status === "pending").length,
    };

    return (
        <div className="d-grid gap-3">
            <div className="dz-page-head mb-0">
                <div><h1>Logística e transportadoras</h1><p>Empresas parceiras, tarifas, cobertura e desempenho. Os parceiros activos aparecem no checkout.</p></div>
                <button className="btn btn-dz px-3" onClick={() => setEditing({ ...EMPTY_CARRIER })}><i className="bi bi-plus-lg me-1"></i>Adicionar parceiro</button>
            </div>

            <div className="row g-3">
                {[
                    ["bi-truck", "dz-tone-blue", totals.partners, "Transportadoras activas"],
                    ["bi-person-badge", "dz-tone-green", totals.couriers, "Estafetas registados"],
                    ["bi-box-seam", "dz-tone-orange", totals.active, "Envios em curso"],
                    ["bi-inbox", "dz-tone-purple", totals.pending, "Candidaturas por analisar"],
                ].map(([i, tone, v, l]) => (
                    <div className="col-6 col-xl-3" key={l}><div className="dz-kpi"><span className={`dz-kpi__icon ${tone}`}><i className={`bi ${i}`}></i></span><span><span className="dz-kpi__value d-block">{v}</span><span className="dz-kpi__label">{l}</span></span></div></div>
                ))}
            </div>

            <div className="dz-account__tabs">
                {TABS.map((x) => (
                    <button key={x.key} className={`dz-pill-btn ${tab === x.key ? "active" : ""}`} onClick={() => setTab(x.key)}>
                        {x.label} <span className={x.key === "pending" && list.filter(x.match).length ? "badge bg-danger rounded-pill ms-1" : "text-muted"}>{list.filter(x.match).length}</span>
                    </button>
                ))}
            </div>

            {loading && !data ? <div className="text-center py-5"><span className="spinner-border text-secondary" /></div> : shown.length === 0 ? (
                <div className="dz-section dz-empty"><i className="bi bi-truck"></i>{tab === "pending" ? "Sem candidaturas por analisar. As empresas candidatam-se em /partners/logistics." : "Nada nesta lista."}</div>
            ) : (
                <div className="row g-3">
                    {shown.map((c) => {
                        const ct = CARRIER_TYPES[c.type];
                        const [label, tone] = STATUS[c.status || "active"];
                        return (
                            <div className="col-md-6 col-xl-4" key={c.id}>
                                <Link to={`/admin/carriers/${c.id}`} className="dz-panel h-100 d-flex flex-column text-decoration-none text-body dz-hover-lift">
                                    <div className="dz-panel__body flex-grow-1">
                                        <div className="d-flex align-items-start gap-2 mb-3">
                                            {c.logoUrl ? <img src={c.logoUrl} alt="" className="rounded-3" style={{ width: 44, height: 44, objectFit: "cover" }} /> : <span className={`dz-kpi__icon ${ct.tone}`} style={{ width: 44, height: 44, fontSize: "1.1rem" }}><i className={`bi ${ct.icon}`}></i></span>}
                                            <div className="min-w-0 flex-grow-1">
                                                <div className="fw-bold text-truncate">{c.name}</div>
                                                <small className="text-muted">{ct.label}{c.type === "pickup" ? ` · ${c.city}` : c.provinces?.length ? ` · ${c.provinces.length} províncias` : " · Todo o país"}</small>
                                            </div>
                                            <span className={`dz-status ${tone}`}>{label}</span>
                                        </div>
                                        {c.status === "pending" ? (
                                            <div className="small text-muted">
                                                <div><i className="bi bi-person me-1"></i>{c.contactName} · {c.phone}</div>
                                                {c.applicationNote && <div className="mt-1 text-truncate">“{c.applicationNote}”</div>}
                                            </div>
                                        ) : (
                                            <div className="d-flex gap-3 small">
                                                <span><strong>{c.activeShipments || 0}</strong> <span className="text-muted">em curso</span></span>
                                                {c.type !== "pickup" && <span><strong>{c.courierCount}</strong> <span className="text-muted">estafetas</span></span>}
                                                <span className="text-muted">{c.cashOnDelivery ? "Aceita pagamento na entrega" : "Só pagamento móvel"}</span>
                                            </div>
                                        )}
                                    </div>
                                    <div className="px-3 pb-3 small fw-semibold" style={{ color: "var(--dz-orange)" }}>{c.status === "pending" ? "Analisar candidatura" : "Ver ficha"} <i className="bi bi-arrow-right"></i></div>
                                </Link>
                            </div>
                        );
                    })}
                </div>
            )}

            {tab === "pickup" && pickups.length > 0 && (
                <section className="dz-panel">
                    <div className="dz-panel__head"><h2><i className="bi bi-pin-map me-2"></i>Mapa dos pontos de recolha</h2></div>
                    <div className="p-2"><MapView markers={pickups.map((p) => ({ position: [p.lat, p.lng], kind: "pickup", label: `${p.name} — ${p.address}` }))} /></div>
                </section>
            )}

            <Modal show={!!editing} onHide={() => setEditing(null)} size="lg" centered scrollable>
                <Modal.Header closeButton><Modal.Title className="h5">Novo parceiro de entrega</Modal.Title></Modal.Header>
                <Modal.Body>{editing && <CarrierForm value={editing} onChange={setEditing} />}</Modal.Body>
                <Modal.Footer>
                    <button className="btn btn-light" onClick={() => setEditing(null)}>Cancelar</button>
                    <button className="btn btn-dz px-4" disabled={busy} onClick={create}>Criar e abrir ficha</button>
                </Modal.Footer>
            </Modal>
        </div>
    );
}

export default AdminCarriers;
