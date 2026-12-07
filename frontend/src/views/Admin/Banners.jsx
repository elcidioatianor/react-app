import { useState } from "react";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { ImageUploader } from "../../components/ImageUploader";
import { formatDate } from "../../services/orders";

const EMPTY = { kicker: "", title: "", text: "", imageUrl: "", ctaLabel: "Ver mais", link: "/", position: 0, startsAt: "", endsAt: "", isActive: true };
const toInput = (d) => (d ? new Date(d).toISOString().slice(0, 16) : "");
const state = (b) => {
    const now = Date.now();
    if (!b.isActive) return ["Inactivo", "dz-tone-slate"];
    if (b.startsAt && new Date(b.startsAt) > now) return ["Agendado", "dz-tone-blue"];
    if (b.endsAt && new Date(b.endsAt) < now) return ["Expirado", "dz-tone-red"];
    return ["Visível", "dz-tone-green"];
};

export function AdminBanners() {
    const { data, loading, reload } = useLoader("/admin/banners");
    const { addNotification } = useNotification();
    const [editing, setEditing] = useState(null);
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setEditing((b) => ({ ...b, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

    const save = async () => {
        setBusy(true);
        try {
            const body = { ...editing, position: Number(editing.position) || 0, startsAt: editing.startsAt || null, endsAt: editing.endsAt || null };
            if (editing.id) await http.put(`/admin/banners/${editing.id}`, body);
            else await http.post("/admin/banners", body);
            addNotification("Banner guardado", "success");
            setEditing(null);
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    const remove = async (b) => {
        if (!window.confirm(`Apagar o banner "${b.title}"?`)) return;
        await http.del(`/admin/banners/${b.id}`).catch(() => {});
        reload();
    };

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Banners da página inicial</h1><p>O carrossel que os clientes vêem primeiro. Ordene pela posição e agende datas para promoções.</p></div>
                <button className="btn btn-dz px-3" onClick={() => setEditing({ ...EMPTY, position: (data?.length || 0) + 1 })}><i className="bi bi-plus-lg me-1"></i>Novo banner</button>
            </div>
            {loading && !data ? <div className="text-center py-5"><span className="spinner-border text-secondary" /></div> : !data?.length ? (
                <div className="dz-section dz-empty"><i className="bi bi-images"></i>Sem banners. A página inicial usa os banners padrão.</div>
            ) : (
                <div className="row g-3">
                    {data.map((b) => {
                        const [label, tone] = state(b);
                        return (
                            <div className="col-md-6 col-xl-4" key={b.id}>
                                <div className="dz-panel h-100 overflow-hidden d-flex flex-column">
                                    <div className="position-relative" style={{ aspectRatio: "16/7", background: "#0F172A" }}>
                                        <img src={b.imageUrl} alt="" className="w-100 h-100" style={{ objectFit: "cover", opacity: 0.6 }} />
                                        <div className="position-absolute bottom-0 start-0 p-3 text-white">
                                            {b.kicker && <span className="badge mb-1" style={{ background: "var(--dz-orange)" }}>{b.kicker}</span>}
                                            <div className="fw-bold">{b.title}</div>
                                        </div>
                                        <span className="badge bg-dark position-absolute top-0 start-0 m-2">#{b.position}</span>
                                    </div>
                                    <div className="dz-panel__body small flex-grow-1 d-grid gap-1">
                                        <div className="d-flex justify-content-between"><span className={`dz-status ${tone}`}>{label}</span><span className="text-muted"><i className="bi bi-cursor me-1"></i>{b.clicks} clique(s)</span></div>
                                        <div className="text-muted text-truncate"><i className="bi bi-link-45deg me-1"></i>{b.link}</div>
                                        {(b.startsAt || b.endsAt) && <div className="text-muted"><i className="bi bi-calendar-range me-1"></i>{b.startsAt ? formatDate(b.startsAt) : "…"} → {b.endsAt ? formatDate(b.endsAt) : "…"}</div>}
                                    </div>
                                    <div className="d-flex gap-2 px-3 pb-3">
                                        <button className="btn btn-sm btn-outline-secondary flex-fill" onClick={() => setEditing({ ...EMPTY, ...b, startsAt: toInput(b.startsAt), endsAt: toInput(b.endsAt) })}><i className="bi bi-pencil me-1"></i>Editar</button>
                                        <button className="btn btn-sm btn-link text-danger" onClick={() => remove(b)} aria-label={`Apagar ${b.title}`}><i className="bi bi-trash"></i></button>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            <Modal show={!!editing} onHide={() => setEditing(null)} size="lg" centered scrollable>
                <Modal.Header closeButton><Modal.Title className="h5">{editing?.id ? "Editar banner" : "Novo banner"}</Modal.Title></Modal.Header>
                <Modal.Body>
                    {editing && (
                        <div className="row g-3">
                            <div className="col-12">
                                <div className="form-label small fw-semibold">Imagem (recomendado 1600×700)</div>
                                <div style={{ maxWidth: 220 }}><ImageUploader single folder="stores" value={editing.imageUrl ? [editing.imageUrl] : []} onChange={(u) => setEditing((b) => ({ ...b, imageUrl: u[0] || "" }))} /></div>
                            </div>
                            <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="bn-k">Etiqueta</label><input id="bn-k" className="form-control" value={editing.kicker || ""} onChange={set("kicker")} placeholder="Ex.: Black November" /></div>
                            <div className="col-md-8"><label className="form-label small fw-semibold" htmlFor="bn-t">Título *</label><input id="bn-t" className="form-control" value={editing.title} onChange={set("title")} maxLength={120} /></div>
                            <div className="col-12"><label className="form-label small fw-semibold" htmlFor="bn-x">Texto</label><input id="bn-x" className="form-control" value={editing.text || ""} onChange={set("text")} maxLength={200} /></div>
                            <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="bn-c">Texto do botão</label><input id="bn-c" className="form-control" value={editing.ctaLabel || ""} onChange={set("ctaLabel")} /></div>
                            <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="bn-l">Link</label><input id="bn-l" className="form-control" value={editing.link || ""} onChange={set("link")} placeholder="/campaign/black-november ou /search?deals=1" /></div>
                            <div className="col-md-2"><label className="form-label small fw-semibold" htmlFor="bn-p">Posição</label><input id="bn-p" type="number" className="form-control" value={editing.position} onChange={set("position")} /></div>
                            <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="bn-s">Início (opcional)</label><input id="bn-s" type="datetime-local" className="form-control" value={editing.startsAt || ""} onChange={set("startsAt")} /></div>
                            <div className="col-md-6"><label className="form-label small fw-semibold" htmlFor="bn-e">Fim (opcional)</label><input id="bn-e" type="datetime-local" className="form-control" value={editing.endsAt || ""} onChange={set("endsAt")} /></div>
                            <div className="col-12"><div className="form-check form-switch"><input className="form-check-input" type="checkbox" id="bn-a" checked={!!editing.isActive} onChange={set("isActive")} /><label className="form-check-label" htmlFor="bn-a">Activo</label></div></div>
                        </div>
                    )}
                </Modal.Body>
                <Modal.Footer><button className="btn btn-light" onClick={() => setEditing(null)}>Cancelar</button><button className="btn btn-dz px-4" disabled={busy || !editing?.title || !editing?.imageUrl} onClick={save}>Guardar</button></Modal.Footer>
            </Modal>
        </div>
    );
}

export default AdminBanners;
