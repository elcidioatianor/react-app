import { useState } from "react";
import { Modal } from "react-bootstrap";
import { useLoader } from "../hooks/useLoader";
import { http, errorMessage } from "../services/api";
import { useNotification } from "../contexts/NotificationContext";
import { formatCurrency } from "../services/format";
import { formatDate } from "../services/orders";
import { CATEGORIES } from "../constants/catalog";

const EMPTY = { code: "", description: "", type: "percent", value: "", minSubtotal: "", maxDiscount: "", categories: [], startsAt: "", endsAt: "", usageLimit: "", perUserLimit: 1, isActive: true };
const toInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

/**
 * Lista e edição de cupões.
 *  base = "/admin/coupons" (cupões DUBANING, pagos pela plataforma) ou "/coupons/store" (cupões da loja)
 */
export function CouponManager({ base, fundedBy }) {
    const { data, loading, reload } = useLoader(base);
    const { addNotification } = useNotification();
    const [form, setForm] = useState(null);
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        const body = { ...form, startsAt: form.startsAt || null, endsAt: form.endsAt ? `${form.endsAt}T23:59:59` : null };
        try {
            if (form.id) await http.put(`${base}/${form.id}`, body);
            else await http.post(base, body);
            addNotification("Cupão guardado.", "success");
            setForm(null);
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };
    const toggle = async (c) => {
        try { await http.put(`${base}/${c.id}`, { isActive: !c.isActive }); reload(); } catch (err) { addNotification(errorMessage(err), "error"); }
    };

    return (
        <>
            <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
                <small className="text-muted"><i className="bi bi-info-circle me-1"></i>{fundedBy}</small>
                <button className="btn btn-dz px-3" onClick={() => setForm({ ...EMPTY })}><i className="bi bi-plus-lg me-1"></i>Novo cupão</button>
            </div>
            <div className="dz-panel overflow-hidden">
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Código</th><th>Desconto</th><th>Condições</th><th>Validade</th><th className="text-end">Usos</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan="7" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                                : !data?.length ? <tr><td colSpan="7"><div className="dz-empty"><i className="bi bi-ticket-perforated"></i>Ainda não há cupões.</div></td></tr>
                                : data.map((c) => (
                                    <tr key={c.id}>
                                        <td><strong className="font-monospace">{c.code}</strong>{c.description && <div className="small text-muted">{c.description}</div>}{c.storeId && base.startsWith("/admin") && <div className="small text-muted">Loja #{c.storeId}</div>}</td>
                                        <td>{c.type === "percent" ? `${Number(c.value)}%` : formatCurrency(c.value)}{c.maxDiscount ? <div className="small text-muted">máx. {formatCurrency(c.maxDiscount)}</div> : null}</td>
                                        <td className="small">{Number(c.minSubtotal) > 0 ? `Mín. ${formatCurrency(c.minSubtotal)}` : "Sem mínimo"}{c.categories?.length ? <div className="text-muted">{c.categories.join(", ")}</div> : null}</td>
                                        <td className="small">{c.startsAt ? formatDate(c.startsAt) : "Já"} → {c.endsAt ? formatDate(c.endsAt) : "sem fim"}</td>
                                        <td className="text-end">{c.usedCount}{c.usageLimit ? ` / ${c.usageLimit}` : ""}</td>
                                        <td>{c.isActive ? <span className="dz-status dz-tone-green">Activo</span> : <span className="dz-status dz-tone-slate">Pausado</span>}</td>
                                        <td className="text-end text-nowrap">
                                            <button className="btn btn-sm btn-light me-1" onClick={() => setForm({ ...EMPTY, ...c, startsAt: toInput(c.startsAt), endsAt: toInput(c.endsAt), minSubtotal: c.minSubtotal ?? "", maxDiscount: c.maxDiscount ?? "", usageLimit: c.usageLimit ?? "" })} aria-label="Editar"><i className="bi bi-pencil"></i></button>
                                            <button className="btn btn-sm btn-light" onClick={() => toggle(c)} aria-label={c.isActive ? "Pausar" : "Activar"}><i className={`bi ${c.isActive ? "bi-pause" : "bi-play"}`}></i></button>
                                        </td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
            </div>
            <Modal show={!!form} onHide={() => setForm(null)} centered size="lg">
                {form && (
                    <form onSubmit={save}>
                        <Modal.Header closeButton><Modal.Title className="h5">{form.id ? "Editar cupão" : "Novo cupão"}</Modal.Title></Modal.Header>
                        <Modal.Body className="row g-3">
                            <div className="col-md-4"><label className="form-label small fw-semibold" htmlFor="cp-c">Código</label><input id="cp-c" className="form-control font-monospace text-uppercase" required minLength={3} maxLength={30} value={form.code} onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase().replace(/[^A-Z0-9_-]/g, "") }))} placeholder="NATAL10" /></div>
                            <div className="col-md-8"><label className="form-label small fw-semibold" htmlFor="cp-d">Descrição (o cliente vê)</label><input id="cp-d" className="form-control" maxLength={160} value={form.description || ""} onChange={set("description")} placeholder="10% em toda a loja" /></div>
                            <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-t">Tipo</label><select id="cp-t" className="form-select" value={form.type} onChange={set("type")}><option value="percent">Percentagem</option><option value="fixed">Valor fixo (MT)</option></select></div>
                            <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-v">{form.type === "percent" ? "Desconto (%)" : "Desconto (MT)"}</label><input id="cp-v" type="number" min="1" max={form.type === "percent" ? 90 : undefined} step="any" className="form-control" required value={form.value} onChange={set("value")} /></div>
                            <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-m">Compra mínima (MT)</label><input id="cp-m" type="number" min="0" className="form-control" value={form.minSubtotal} onChange={set("minSubtotal")} /></div>
                            <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-x">Desconto máximo (MT)</label><input id="cp-x" type="number" min="0" className="form-control" value={form.maxDiscount} onChange={set("maxDiscount")} disabled={form.type === "fixed"} /></div>
                            <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-s">Início</label><input id="cp-s" type="date" className="form-control" value={form.startsAt} onChange={set("startsAt")} /></div>
                            <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-e">Fim</label><input id="cp-e" type="date" className="form-control" value={form.endsAt} onChange={set("endsAt")} /></div>
                            <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-l">Usos no total</label><input id="cp-l" type="number" min="1" className="form-control" value={form.usageLimit} onChange={set("usageLimit")} placeholder="Sem limite" /></div>
                            <div className="col-6 col-md-3"><label className="form-label small fw-semibold" htmlFor="cp-u">Usos por cliente</label><input id="cp-u" type="number" min="1" className="form-control" value={form.perUserLimit} onChange={set("perUserLimit")} /></div>
                            <div className="col-12">
                                <label className="form-label small fw-semibold">Categorias (vazio = todas)</label>
                                <div className="d-flex flex-wrap gap-2">
                                    {CATEGORIES.map((c) => {
                                        const on = form.categories?.includes(c.name);
                                        return <button type="button" key={c.slug} className={`btn btn-sm ${on ? "btn-dz" : "btn-outline-secondary"}`} onClick={() => setForm((f) => ({ ...f, categories: on ? f.categories.filter((x) => x !== c.name) : [...(f.categories || []), c.name] }))}>{c.name}</button>;
                                    })}
                                </div>
                            </div>
                            <div className="col-12 form-check ms-2"><input id="cp-a" type="checkbox" className="form-check-input" checked={!!form.isActive} onChange={set("isActive")} /><label className="form-check-label small" htmlFor="cp-a">Activo</label></div>
                        </Modal.Body>
                        <Modal.Footer><button type="button" className="btn btn-light" onClick={() => setForm(null)}>Cancelar</button><button className="btn btn-dz px-4" disabled={busy}>Guardar</button></Modal.Footer>
                    </form>
                )}
            </Modal>
        </>
    );
}

export default CouponManager;
