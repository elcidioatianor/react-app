import { useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { ImageUploader } from "../../components/ImageUploader";
import { formatDate } from "../../services/orders";
import { CATEGORIES } from "../../constants/catalog";

const STATES = { live: ["A decorrer", "dz-tone-green"], scheduled: ["Agendada", "dz-tone-blue"], ended: ["Terminada", "dz-tone-slate"], inactive: ["Inactiva", "dz-tone-red"] };
const toInput = (d) => (d ? new Date(d).toISOString().slice(0, 16) : "");
const EMPTY = { name: "", slug: "", tagline: "", description: "", bannerUrl: "", color: "#0F172A", accent: "#EA580C", startsAt: "", endsAt: "", minDiscountPct: 10, categories: [], productIds: "", featured: true, isActive: true };

const TEMPLATES = [
    { label: "Black November", name: "Black November DUBANING", tagline: "O maior evento de descontos de Moçambique", color: "#0F172A", accent: "#EA580C", minDiscountPct: 15 },
    { label: "Natal", name: "Natal DUBANING", tagline: "Presentes para toda a família", color: "#7F1D1D", accent: "#F59E0B", minDiscountPct: 10 },
    { label: "Regresso às aulas", name: "Regresso às Aulas", tagline: "Tudo para a escola com desconto", color: "#1E3A8A", accent: "#22C55E", minDiscountPct: 10 },
    { label: "Dia da Independência", name: "25 de Junho DUBANING", tagline: "Celebre o que é feito em Moçambique", color: "#065F46", accent: "#FACC15", minDiscountPct: 10 },
];

export function AdminCampaigns() {
    const { data, loading, reload } = useLoader("/admin/campaigns");
    const { addNotification } = useNotification();
    const [editing, setEditing] = useState(null);
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setEditing((c) => ({ ...c, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));
    const toggleCat = (name) => setEditing((c) => ({ ...c, categories: c.categories.includes(name) ? c.categories.filter((x) => x !== name) : [...c.categories, name] }));

    const save = async () => {
        setBusy(true);
        try {
            const body = {
                ...editing,
                minDiscountPct: Number(editing.minDiscountPct) || 0,
                productIds: String(editing.productIds || "").split(/[\s,;]+/).map(Number).filter(Boolean),
                startsAt: editing.startsAt ? new Date(editing.startsAt).toISOString() : null,
                endsAt: editing.endsAt ? new Date(editing.endsAt).toISOString() : null,
            };
            if (editing.id) await http.put(`/admin/campaigns/${editing.id}`, body);
            else await http.post("/admin/campaigns", body);
            addNotification("Campanha guardada", "success");
            setEditing(null);
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    const remove = async (c) => {
        if (!window.confirm(`Apagar a campanha "${c.name}"?`)) return;
        await http.del(`/admin/campaigns/${c.id}`).catch(() => {});
        reload();
    };

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Campanhas</h1><p>Eventos promocionais como Black November, Natal ou 25 de Junho. A campanha em destaque aparece na página inicial com contagem decrescente.</p></div>
                <button className="btn btn-dz px-3" onClick={() => setEditing({ ...EMPTY })}><i className="bi bi-plus-lg me-1"></i>Nova campanha</button>
            </div>

            <div className="dz-panel overflow-hidden">
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Campanha</th><th>Período</th><th>Regra</th><th className="text-end">Produtos</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan="6" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                                : !data?.length ? <tr><td colSpan="6"><div className="dz-empty"><i className="bi bi-megaphone"></i>Sem campanhas.</div></td></tr>
                                : data.map((c) => {
                                    const [label, tone] = STATES[c.state] || STATES.inactive;
                                    return (
                                        <tr key={c.id}>
                                            <td>
                                                <div className="d-flex align-items-center gap-2">
                                                    <span className="rounded-3 flex-shrink-0" style={{ width: 36, height: 36, background: `linear-gradient(135deg, ${c.color}, ${c.accent})` }} />
                                                    <div><Link to={`/campaign/${c.slug}`} className="fw-semibold text-body">{c.name}</Link>{c.featured && <i className="bi bi-star-fill text-warning ms-1" title="Em destaque na página inicial"></i>}<small className="d-block text-muted">/campaign/{c.slug}</small></div>
                                                </div>
                                            </td>
                                            <td className="small">{formatDate(c.startsAt)} → {formatDate(c.endsAt)}</td>
                                            <td className="small">≥ {c.minDiscountPct}% desconto{c.categories?.length ? ` · ${c.categories.length} categoria(s)` : " · todas"}{c.productIds?.length ? ` + ${c.productIds.length} escolhidos` : ""}</td>
                                            <td className="text-end fw-semibold">{c.productCount}</td>
                                            <td><span className={`dz-status ${tone}`}>{label}</span></td>
                                            <td className="text-end text-nowrap">
                                                <button className="btn btn-sm btn-outline-secondary me-1" onClick={() => setEditing({ ...EMPTY, ...c, startsAt: toInput(c.startsAt), endsAt: toInput(c.endsAt), productIds: (c.productIds || []).join(", ") })} aria-label={`Editar ${c.name}`}><i className="bi bi-pencil"></i></button>
                                                <button className="btn btn-sm btn-link text-danger" onClick={() => remove(c)} aria-label={`Apagar ${c.name}`}><i className="bi bi-trash"></i></button>
                                            </td>
                                        </tr>
                                    );
                                })}
                        </tbody>
                    </table>
                </div>
            </div>

            <Modal show={!!editing} onHide={() => setEditing(null)} size="lg" centered scrollable>
                <Modal.Header closeButton><Modal.Title className="h5">{editing?.id ? `Editar ${editing.name}` : "Nova campanha"}</Modal.Title></Modal.Header>
                <Modal.Body>
                    {editing && (
                        <div className="d-grid gap-3">
                            {!editing.id && (
                                <div>
                                    <div className="small fw-semibold mb-2">Começar a partir de um modelo</div>
                                    <div className="d-flex flex-wrap gap-2">
                                        {TEMPLATES.map((t) => <button type="button" key={t.label} className="dz-pill-btn" onClick={() => setEditing((c) => ({ ...c, ...t, label: undefined }))}>{t.label}</button>)}
                                    </div>
                                </div>
                            )}
                            <div className="rounded-3 p-3 text-white" style={{ background: `radial-gradient(120% 120% at 100% 0%, ${editing.accent} 0%, ${editing.color} 60%)` }}>
                                <small className="text-uppercase fw-bold" style={{ color: editing.accent, letterSpacing: ".08em" }}>Pré-visualização</small>
                                <div className="fs-4 fw-bold">{editing.name || "Nome da campanha"}</div>
                                <div className="opacity-75 small">{editing.tagline || "Frase de destaque"}</div>
                            </div>
                            <div className="row g-3">
                                <div className="col-md-7"><label className="form-label small fw-semibold" htmlFor="cp-n">Nome *</label><input id="cp-n" className="form-control" value={editing.name} onChange={set("name")} /></div>
                                <div className="col-md-5"><label className="form-label small fw-semibold" htmlFor="cp-s">Endereço (slug)</label><div className="input-group"><span className="input-group-text small">/campaign/</span><input id="cp-s" className="form-control" value={editing.slug} onChange={set("slug")} placeholder="automático" /></div></div>
                                <div className="col-12"><label className="form-label small fw-semibold" htmlFor="cp-t">Frase de destaque</label><input id="cp-t" className="form-control" value={editing.tagline || ""} onChange={set("tagline")} maxLength={160} /></div>
                                <div className="col-12"><label className="form-label small fw-semibold" htmlFor="cp-d">Descrição</label><textarea id="cp-d" rows={2} className="form-control" value={editing.description || ""} onChange={set("description")} /></div>
                                <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="cp-a">Início *</label><input id="cp-a" type="datetime-local" className="form-control" value={editing.startsAt} onChange={set("startsAt")} /></div>
                                <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="cp-b">Fim *</label><input id="cp-b" type="datetime-local" className="form-control" value={editing.endsAt} onChange={set("endsAt")} /></div>
                                <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-c1">Cor de fundo</label><input id="cp-c1" type="color" className="form-control form-control-color w-100" value={editing.color} onChange={set("color")} /></div>
                                <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-c2">Cor de destaque</label><input id="cp-c2" type="color" className="form-control form-control-color w-100" value={editing.accent} onChange={set("accent")} /></div>
                                <div className="col-md-6">
                                    <div className="form-label small fw-semibold">Imagem de fundo (opcional)</div>
                                    <div style={{ maxWidth: 140 }}><ImageUploader single folder="stores" value={editing.bannerUrl ? [editing.bannerUrl] : []} onChange={(u) => setEditing((c) => ({ ...c, bannerUrl: u[0] || "" }))} /></div>
                                </div>
                            </div>
                            <div className="dz-form-section mb-0 pb-0 border-0">
                                <h3>Produtos elegíveis</h3>
                                <div className="row g-3">
                                    <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="cp-m">Desconto mínimo (%)</label><input id="cp-m" type="number" min="0" max="90" className="form-control" value={editing.minDiscountPct} onChange={set("minDiscountPct")} /></div>
                                    <div className="col-md-8"><label className="form-label small fw-semibold" htmlFor="cp-p">Produtos escolhidos (IDs, opcional)</label><input id="cp-p" className="form-control" value={editing.productIds} onChange={set("productIds")} placeholder="Ex.: 5, 12, 33" /></div>
                                    <div className="col-12">
                                        <div className="small fw-semibold mb-2">Categorias <span className="text-muted fw-normal">(nenhuma = todas)</span></div>
                                        <div className="d-flex flex-wrap gap-2">{CATEGORIES.map((c) => <button type="button" key={c.slug} className={`dz-pill-btn ${editing.categories.includes(c.name) ? "active" : ""}`} onClick={() => toggleCat(c.name)} aria-pressed={editing.categories.includes(c.name)}>{c.name}</button>)}</div>
                                    </div>
                                </div>
                            </div>
                            <div className="d-flex flex-wrap gap-4">
                                <div className="form-check form-switch"><input className="form-check-input" type="checkbox" id="cp-f" checked={!!editing.featured} onChange={set("featured")} /><label className="form-check-label small" htmlFor="cp-f">Destaque na página inicial</label></div>
                                <div className="form-check form-switch"><input className="form-check-input" type="checkbox" id="cp-i" checked={!!editing.isActive} onChange={set("isActive")} /><label className="form-check-label small" htmlFor="cp-i">Activa</label></div>
                            </div>
                        </div>
                    )}
                </Modal.Body>
                <Modal.Footer><button className="btn btn-light" onClick={() => setEditing(null)}>Cancelar</button><button className="btn btn-dz px-4" disabled={busy} onClick={save}>Guardar campanha</button></Modal.Footer>
            </Modal>
        </div>
    );
}

export default AdminCampaigns;
