import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { CarrierForm } from "./Carriers";
import { StatusBadge } from "../../components/StatusBadge";
import { ImageUploader } from "../../components/ImageUploader";
import { formatCurrency, formatPhone } from "../../services/format";
import { formatDate, formatDateTime } from "../../services/orders";
import { CARRIER_TYPES } from "../../constants/orders";

const STATUS = { active: ["Parceiro activo", "dz-tone-green"], pending: ["Candidatura pendente", "dz-tone-orange"], suspended: ["Suspenso", "dz-tone-red"] };
const TABS = [
    { key: "overview", label: "Desempenho", icon: "bi-graph-up" },
    { key: "company", label: "Empresa e contrato", icon: "bi-building" },
    { key: "rates", label: "Tarifas e cobertura", icon: "bi-cash-coin" },
    { key: "team", label: "Equipa", icon: "bi-people" },
];

function Kpi({ icon, tone, value, label, hint }) {
    return (
        <div className="col-6 col-xl-3">
            <div className="dz-kpi">
                <span className={`dz-kpi__icon ${tone}`}><i className={`bi ${icon}`}></i></span>
                <span><span className="dz-kpi__value d-block">{value}</span><span className="dz-kpi__label">{label}</span>{hint && <small className="d-block text-muted" style={{ fontSize: ".7rem" }}>{hint}</small>}</span>
            </div>
        </div>
    );
}

function CompanyForm({ carrier, onSaved }) {
    const { addNotification } = useNotification();
    const [f, setF] = useState({
        name: carrier.name || "", legalName: carrier.legalName || "", nuit: carrier.nuit || "", contactName: carrier.contactName || "",
        contactEmail: carrier.contactEmail || "", phone: carrier.phone || "", website: carrier.website || "", fleetSize: carrier.fleetSize || "",
        contractStart: carrier.contractStart || "", description: carrier.description || "", logoUrl: carrier.logoUrl || "",
    });
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            await http.put(`/admin/carriers/${carrier.id}`, { ...f, fleetSize: f.fleetSize ? Number(f.fleetSize) : null, contractStart: f.contractStart || null });
            addNotification("Dados da empresa guardados", "success");
            onSaved();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };
    const field = (k, label, props = {}) => (
        <div className={props.col || "col-md-6"}>
            <label className="form-label small fw-semibold" htmlFor={`cf-${k}`}>{label}</label>
            <input id={`cf-${k}`} className="form-control" value={f[k]} onChange={set(k)} {...props} col={undefined} />
        </div>
    );
    return (
        <form className="dz-panel" onSubmit={save}>
            <div className="dz-panel__body row g-3">
                <div className="col-12 d-flex gap-3 align-items-center">
                    <div style={{ width: 110 }}><ImageUploader single folder="stores" value={f.logoUrl ? [f.logoUrl] : []} onChange={(u) => setF((x) => ({ ...x, logoUrl: u[0] || "" }))} /></div>
                    <small className="text-muted">Logótipo mostrado na página pública de parceiros de entrega.</small>
                </div>
                {field("name", "Nome comercial *")}
                {field("legalName", "Denominação social")}
                {field("nuit", "NUIT", { inputMode: "numeric", maxLength: 9, col: "col-md-4" })}
                {field("fleetSize", "Frota (nº de veículos)", { type: "number", min: 0, col: "col-md-4" })}
                {field("contractStart", "Início do contrato", { type: "date", col: "col-md-4" })}
                {field("contactName", "Pessoa de contacto")}
                {field("phone", "Telefone")}
                {field("contactEmail", "E-mail", { type: "email" })}
                {field("website", "Website")}
                <div className="col-12"><label className="form-label small fw-semibold" htmlFor="cf-desc">Descrição pública</label><input id="cf-desc" className="form-control" value={f.description} onChange={set("description")} /></div>
            </div>
            <div className="text-end px-4 pb-4"><button className="btn btn-dz px-4" disabled={busy}>Guardar</button></div>
        </form>
    );
}

export function AdminCarrierDetail() {
    const { id } = useParams();
    const { data, loading, error, reload } = useLoader(`/admin/carriers/${id}`);
    const { addNotification } = useNotification();
    const [tab, setTab] = useState("overview");
    const [rates, setRates] = useState(null);
    const [manager, setManager] = useState(null);
    const [busy, setBusy] = useState(false);

    if (loading && !data) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (error || !data) return <div className="alert alert-danger">{error || "Não encontrado"}</div>;
    const { carrier: c, stats: s, couriers, managers, recent } = data;
    const ct = CARRIER_TYPES[c.type];
    const [label, tone] = STATUS[c.status || "active"];

    const setStatus = async (status) => {
        const msg = { active: "Activar este parceiro? Passa a aparecer no checkout (precisa de tarifas).", suspended: "Suspender? Deixa de aparecer no checkout.", pending: "Voltar a pendente?" }[status];
        if (!window.confirm(msg)) return;
        try {
            await http.put(`/admin/carriers/${c.id}`, { status, isActive: status === "active" });
            addNotification(status === "active" ? "Parceiro activado" : "Estado actualizado", "success");
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
            if (status === "active") setTab("rates");
        }
    };

    const saveRates = async () => {
        setBusy(true);
        try {
            await http.put(`/admin/carriers/${c.id}`, { ...rates, provinces: rates.provinces?.length ? rates.provinces : null });
            addNotification("Tarifas e cobertura guardadas", "success");
            setRates(null);
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    const createManager = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            await http.post(`/admin/carriers/${c.id}/managers`, manager);
            addNotification("Conta de gestor criada. Entra em /login e é levado para o Portal da Transportadora.", "success");
            setManager(null);
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="d-grid gap-3">
            <Link to="/admin/carriers" className="small text-decoration-none"><i className="bi bi-arrow-left me-1"></i>Logística e transportadoras</Link>

            <section className="dz-panel">
                <div className="dz-panel__body d-flex flex-wrap align-items-center gap-3">
                    {c.logoUrl ? <img src={c.logoUrl} alt="" className="rounded-3" style={{ width: 64, height: 64, objectFit: "cover" }} /> : <span className={`dz-kpi__icon ${ct.tone}`} style={{ width: 64, height: 64, fontSize: "1.6rem" }}><i className={`bi ${ct.icon}`}></i></span>}
                    <div className="flex-grow-1 min-w-0">
                        <h1 className="h4 fw-bold mb-1">{c.name}</h1>
                        <div className="d-flex flex-wrap gap-2 align-items-center small text-muted">
                            <span className={`dz-status ${tone}`}>{label}</span>
                            <span>{ct.label}</span>
                            {c.legalName && <span>· {c.legalName}</span>}
                            {c.nuit && <span>· NUIT {c.nuit}</span>}
                            {c.contractStart && <span>· Contrato desde {formatDate(c.contractStart)}</span>}
                        </div>
                    </div>
                    <div className="d-flex gap-2">
                        {c.status !== "active" && <button className="btn btn-success" onClick={() => setStatus("active")}><i className="bi bi-check2-circle me-1"></i>{c.status === "pending" ? "Aprovar parceiro" : "Reactivar"}</button>}
                        {c.status !== "suspended" && <button className="btn btn-outline-danger" onClick={() => setStatus("suspended")}><i className="bi bi-slash-circle me-1"></i>{c.status === "pending" ? "Rejeitar" : "Suspender"}</button>}
                    </div>
                </div>
                {c.status === "pending" && c.applicationNote && (
                    <div className="mx-3 mb-3 p-3 rounded-3 small" style={{ background: "var(--dz-orange-50)" }}>
                        <strong><i className="bi bi-chat-quote me-1"></i>Mensagem da candidatura</strong><div className="mt-1">{c.applicationNote}</div>
                        <div className="mt-2 text-muted">Contacto: {c.contactName} · {formatPhone(c.phone)} {c.contactEmail && `· ${c.contactEmail}`} {c.fleetSize && `· frota de ${c.fleetSize}`}</div>
                        <div className="mt-2">Para aprovar: defina as tarifas em <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => setTab("rates")}>Tarifas e cobertura</button>, crie a conta do gestor em <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => setTab("team")}>Equipa</button> e carregue em “Aprovar parceiro”.</div>
                    </div>
                )}
                <div className="dz-account__tabs px-3 pb-3">
                    {TABS.filter((t) => c.type !== "pickup" || t.key !== "team").map((t) => (
                        <button key={t.key} className={`dz-pill-btn ${tab === t.key ? "active" : ""}`} onClick={() => setTab(t.key)}><i className={`bi ${t.icon} me-1`}></i>{t.label}</button>
                    ))}
                </div>
            </section>

            {tab === "overview" && (
                <>
                    <div className="row g-3">
                        <Kpi icon="bi-box-seam" tone="dz-tone-orange" value={s.active} label="Envios em curso" />
                        <Kpi icon="bi-house-check" tone="dz-tone-green" value={s.delivered30} label="Entregues (30 dias)" hint={`${s.deliveredToday} hoje`} />
                        <Kpi icon="bi-stopwatch" tone="dz-tone-blue" value={s.onTimeRate != null ? `${s.onTimeRate}%` : "—"} label="Dentro do prazo" hint="entregues até à data prevista" />
                        <Kpi icon="bi-exclamation-triangle" tone="dz-tone-red" value={s.failed30} label="Tentativas falhadas (30 d)" hint={`${s.cancelled30} cancelados`} />
                    </div>
                    <div className="row g-3">
                        <Kpi icon="bi-cash-stack" tone="dz-tone-purple" value={formatCurrency(s.revenue30)} label="Portes faturados (30 d)" />
                        <Kpi icon="bi-person-badge" tone="dz-tone-slate" value={s.couriers} label="Estafetas activos" />
                    </div>
                    <section className="dz-panel overflow-hidden">
                        <div className="dz-panel__head"><h2>Últimos envios</h2></div>
                        <div className="table-responsive">
                            <table className="dz-table">
                                <thead><tr><th>Envio</th><th>Loja → destino</th><th>Estafeta</th><th>Previsto</th><th className="text-end">Portes</th><th>Estado</th></tr></thead>
                                <tbody>
                                    {recent.length === 0 ? <tr><td colSpan="6"><div className="dz-empty"><i className="bi bi-inbox"></i>Ainda sem envios.</div></td></tr> : recent.map((o) => (
                                        <tr key={o.id}>
                                            <td><Link to={`/track/${o.trackingCode}`} className="font-monospace small fw-semibold">{o.trackingCode}</Link><small className="d-block text-muted">#{o.id} · {formatDateTime(o.createdAt)}</small></td>
                                            <td className="small">{o.store?.city} → {o.deliveryCity}<small className="d-block text-muted">{o.store?.name}</small></td>
                                            <td className="small">{o.courier?.name || <span className="text-muted">—</span>}</td>
                                            <td className="small">{formatDate(o.estimatedDelivery)}</td>
                                            <td className="text-end small">{formatCurrency(o.shippingFee)}</td>
                                            <td><StatusBadge status={o.status} short /></td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </>
            )}

            {tab === "company" && <CompanyForm key={c.updatedAt} carrier={c} onSaved={reload} />}

            {tab === "rates" && (
                <section className="dz-panel">
                    <div className="dz-panel__body">
                        <CarrierForm value={rates || { ...c, provinces: c.provinces || [], rates: c.rates || {} }} onChange={setRates} />
                    </div>
                    <div className="d-flex justify-content-end gap-2 px-4 pb-4">
                        {rates && <button className="btn btn-light" onClick={() => setRates(null)}>Descartar</button>}
                        <button className="btn btn-dz px-4" disabled={!rates || busy} onClick={saveRates}>Guardar tarifas e cobertura</button>
                    </div>
                </section>
            )}

            {tab === "team" && (
                <div className="row g-3">
                    <div className="col-lg-6">
                        <section className="dz-panel h-100">
                            <div className="dz-panel__head">
                                <h2><i className="bi bi-person-gear me-2"></i>Gestores da empresa</h2>
                                <button className="btn btn-sm btn-dz px-3" onClick={() => setManager({ name: c.contactName || "", phone: c.phone || "", email: c.contactEmail || "", password: "" })}><i className="bi bi-plus-lg me-1"></i>Criar acesso</button>
                            </div>
                            <div className="dz-panel__body small text-muted pb-0">Os gestores entram no <strong>Portal da Transportadora</strong>: vêem os envios da empresa, atribuem estafetas e gerem a equipa.</div>
                            {managers.length === 0 ? <div className="dz-empty py-4"><i className="bi bi-person-x"></i>Sem gestores.</div> : managers.map((m) => (
                                <div key={m.id} className="dz-acc-row">
                                    <span className="dz-avatar-sm" style={{ width: 36, height: 36, fontSize: ".8rem" }}>{m.name[0]}</span>
                                    <div className="flex-grow-1"><div className="fw-semibold">{m.name}</div><small className="text-muted">{formatPhone(m.phone)} {m.email && `· ${m.email}`}</small></div>
                                    <small className="text-muted">{m.lastLoginAt ? `Último acesso ${formatDate(m.lastLoginAt)}` : "Nunca entrou"}</small>
                                </div>
                            ))}
                        </section>
                    </div>
                    <div className="col-lg-6">
                        <section className="dz-panel h-100">
                            <div className="dz-panel__head"><h2><i className="bi bi-bicycle me-2"></i>Estafetas ({couriers.length})</h2></div>
                            <div className="dz-panel__body small text-muted pb-0">Os estafetas são criados pelo gestor da transportadora (ou em Utilizadores → Novo estafeta).</div>
                            {couriers.length === 0 ? <div className="dz-empty py-4"><i className="bi bi-person-x"></i>Sem estafetas.</div> : couriers.map((u) => (
                                <div key={u.id} className="dz-acc-row">
                                    <span className="dz-avatar-sm" style={{ width: 36, height: 36, fontSize: ".8rem", background: u.isSuspended ? "#94A3B8" : undefined }}>{u.name[0]}</span>
                                    <div className="flex-grow-1"><div className="fw-semibold">{u.name}</div><small className="text-muted">{formatPhone(u.phone)}</small></div>
                                    {u.isSuspended ? <span className="dz-status dz-tone-red">Suspenso</span> : <span className="dz-status dz-tone-green">Activo</span>}
                                </div>
                            ))}
                        </section>
                    </div>
                </div>
            )}

            <Modal show={!!manager} onHide={() => setManager(null)} centered>
                <form onSubmit={createManager}>
                    <Modal.Header closeButton><Modal.Title className="h5">Acesso de gestor — {c.name}</Modal.Title></Modal.Header>
                    <Modal.Body className="d-grid gap-3">
                        {manager && (
                            <>
                                <div><label className="form-label small fw-semibold" htmlFor="mg-n">Nome</label><input id="mg-n" className="form-control" required value={manager.name} onChange={(e) => setManager((m) => ({ ...m, name: e.target.value }))} /></div>
                                <div><label className="form-label small fw-semibold" htmlFor="mg-p">Telemóvel (login)</label><input id="mg-p" className="form-control" required value={manager.phone} onChange={(e) => setManager((m) => ({ ...m, phone: e.target.value }))} /></div>
                                <div><label className="form-label small fw-semibold" htmlFor="mg-e">E-mail (opcional)</label><input id="mg-e" type="email" className="form-control" value={manager.email} onChange={(e) => setManager((m) => ({ ...m, email: e.target.value }))} /></div>
                                <div><label className="form-label small fw-semibold" htmlFor="mg-s">Senha inicial</label><input id="mg-s" className="form-control" required minLength={8} value={manager.password} onChange={(e) => setManager((m) => ({ ...m, password: e.target.value }))} placeholder="Mín. 8 caracteres, letras e números" /></div>
                                <small className="text-muted">Partilhe a senha por um canal seguro. O gestor pode alterá-la em Segurança.</small>
                            </>
                        )}
                    </Modal.Body>
                    <Modal.Footer><button type="button" className="btn btn-light" onClick={() => setManager(null)}>Cancelar</button><button className="btn btn-dz px-4" disabled={busy}>Criar acesso</button></Modal.Footer>
                </form>
            </Modal>
        </div>
    );
}

export default AdminCarrierDetail;
