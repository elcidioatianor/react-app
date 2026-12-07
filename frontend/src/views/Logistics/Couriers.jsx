import { useState } from "react";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { formatPhone } from "../../services/format";
import { formatDate } from "../../services/orders";

export function LogisticsCouriers() {
    const { data, loading, reload } = useLoader("/logistics/couriers");
    const { addNotification } = useNotification();
    const [form, setForm] = useState(null);
    const [busy, setBusy] = useState(false);

    const create = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            await http.post("/logistics/couriers", form);
            addNotification("Estafeta criado. Já pode entrar com o telemóvel e a senha.", "success");
            setForm(null);
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    const toggle = async (u) => {
        if (!window.confirm(`${u.isSuspended ? "Reactivar" : "Suspender"} ${u.name}?`)) return;
        try {
            await http.patch(`/logistics/couriers/${u.id}`, { isSuspended: !u.isSuspended });
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        }
    };

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Estafetas</h1><p>A sua equipa de entregas. Cada estafeta usa o painel no telemóvel para recolher, partilhar a posição e confirmar entregas com o código do cliente.</p></div>
                <button className="btn btn-dz px-3" onClick={() => setForm({ name: "", phone: "", password: "" })}><i className="bi bi-person-plus me-1"></i>Novo estafeta</button>
            </div>
            <div className="dz-panel overflow-hidden">
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Estafeta</th><th className="text-end">Em curso</th><th className="text-end">Entregues</th><th>Último acesso</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan="6" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                                : !data?.length ? <tr><td colSpan="6"><div className="dz-empty"><i className="bi bi-person-badge"></i>Ainda não tem estafetas.</div></td></tr>
                                : data.map((u) => (
                                    <tr key={u.id}>
                                        <td><div className="d-flex align-items-center gap-2"><span className="dz-avatar-sm" style={{ width: 36, height: 36, fontSize: ".8rem" }}>{u.name[0]}</span><div><div className="fw-semibold">{u.name}</div><small className="text-muted">{formatPhone(u.phone)}</small></div></div></td>
                                        <td className="text-end fw-semibold">{u.active}</td>
                                        <td className="text-end">{u.delivered}</td>
                                        <td className="small">{u.lastLoginAt ? formatDate(u.lastLoginAt) : "Nunca"}</td>
                                        <td>{u.isSuspended ? <span className="dz-status dz-tone-red">Suspenso</span> : <span className="dz-status dz-tone-green">Activo</span>}</td>
                                        <td className="text-end"><button className={`btn btn-sm ${u.isSuspended ? "btn-outline-success" : "btn-outline-danger"}`} onClick={() => toggle(u)}>{u.isSuspended ? "Reactivar" : "Suspender"}</button></td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
            </div>
            <Modal show={!!form} onHide={() => setForm(null)} centered>
                <form onSubmit={create}>
                    <Modal.Header closeButton><Modal.Title className="h5">Novo estafeta</Modal.Title></Modal.Header>
                    <Modal.Body className="d-grid gap-3">
                        {form && (
                            <>
                                <div><label className="form-label small fw-semibold" htmlFor="lc-n">Nome completo</label><input id="lc-n" className="form-control" required value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} /></div>
                                <div><label className="form-label small fw-semibold" htmlFor="lc-p">Telemóvel (login)</label><input id="lc-p" className="form-control" required value={form.phone} onChange={(e) => setForm((f) => ({ ...f, phone: e.target.value }))} placeholder="84 123 4567" /></div>
                                <div><label className="form-label small fw-semibold" htmlFor="lc-s">Senha inicial</label><input id="lc-s" className="form-control" required minLength={8} value={form.password} onChange={(e) => setForm((f) => ({ ...f, password: e.target.value }))} placeholder="Mín. 8 caracteres, letras e números" /></div>
                            </>
                        )}
                    </Modal.Body>
                    <Modal.Footer><button type="button" className="btn btn-light" onClick={() => setForm(null)}>Cancelar</button><button className="btn btn-dz px-4" disabled={busy}>Criar estafeta</button></Modal.Footer>
                </form>
            </Modal>
        </div>
    );
}

export default LogisticsCouriers;
