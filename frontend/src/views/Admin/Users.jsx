import { useState } from "react";
import { Modal } from "react-bootstrap";
import { useAdminList } from "./useAdminList";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { Pager } from "../../components/Pager";
import { formatPhone } from "../../services/format";
import { formatDate, formatDateTime } from "../../services/orders";
import { ROLE_LABELS } from "../../services/roles";

const ROLE_TONES = { client: "dz-tone-slate", seller: "dz-tone-orange", admin: "dz-tone-purple", courier: "dz-tone-green" };

export function AdminUsers() {
    const { data, loading, reload, params, setParam } = useAdminList("/admin/users");
    const { data: carriers } = useLoader("/admin/carriers");
    const { addNotification } = useNotification();
    const [creating, setCreating] = useState(null);
    const [q, setQ] = useState(params.get("q") || "");

    const patch = async (u, body, msg) => {
        try {
            await http.patch(`/admin/users/${u.id}`, body);
            addNotification(msg, "success");
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        }
    };

    const createCourier = async (e) => {
        e.preventDefault();
        try {
            await http.post("/admin/couriers", creating);
            addNotification("Estafeta criado", "success");
            setCreating(null);
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        }
    };

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Utilizadores</h1><p>Clientes, vendedores, estafetas e administradores.</p></div>
                <button className="btn btn-dz px-3" onClick={() => setCreating({ name: "", phone: "", password: "", carrierId: carriers?.find((c) => c.type !== "pickup")?.id || "" })}><i className="bi bi-person-plus me-1"></i>Novo estafeta</button>
            </div>
            <div className="dz-panel overflow-hidden">
                <div className="dz-panel__head">
                    <form className="d-flex gap-2" onSubmit={(e) => { e.preventDefault(); setParam("q", q.trim()); }}>
                        <input type="search" className="form-control form-control-sm" placeholder="Nome, telefone ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar utilizadores" />
                        <button className="btn btn-sm btn-outline-secondary"><i className="bi bi-search"></i></button>
                    </form>
                    <div className="d-flex gap-2">
                        <select className="form-select form-select-sm" value={params.get("role") || ""} onChange={(e) => setParam("role", e.target.value)} aria-label="Filtrar por perfil">
                            <option value="">Todos os perfis</option>
                            {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                        </select>
                        <button className={`dz-pill-btn ${params.get("suspended") ? "active" : ""}`} onClick={() => setParam("suspended", params.get("suspended") ? "" : "1")}>Suspensos</button>
                    </div>
                </div>
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Utilizador</th><th>Contacto</th><th>Perfil</th><th>Último acesso</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan="6" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                                : !data?.items.length ? <tr><td colSpan="6"><div className="dz-empty"><i className="bi bi-people"></i>Nenhum utilizador.</div></td></tr>
                                : data.items.map((u) => (
                                    <tr key={u.id}>
                                        <td><div className="fw-semibold">{u.name}</div><small className="text-muted">#{u.id} · desde {formatDate(u.createdAt)}</small></td>
                                        <td><div>{formatPhone(u.phone)}</div><small className="text-muted">{u.email || "—"}</small></td>
                                        <td>
                                            <span className={`dz-status ${ROLE_TONES[u.role]}`}>{ROLE_LABELS[u.role]}</span>
                                            {u.carrier && <small className="d-block text-muted mt-1">{u.carrier.name}</small>}
                                        </td>
                                        <td><small>{formatDateTime(u.lastLoginAt)}</small></td>
                                        <td>{u.isSuspended ? <span className="dz-status dz-tone-red">Suspenso</span> : <span className="dz-status dz-tone-green">Activo</span>}</td>
                                        <td className="text-end">
                                            <div className="d-flex gap-1 justify-content-end">
                                                <select className="form-select form-select-sm" style={{ width: 130 }} value={u.role} onChange={(e) => window.confirm(`Mudar ${u.name} para ${ROLE_LABELS[e.target.value]}?`) && patch(u, { role: e.target.value }, "Perfil actualizado")} aria-label={`Perfil de ${u.name}`}>
                                                    {Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                                                </select>
                                                <button className={`btn btn-sm ${u.isSuspended ? "btn-outline-success" : "btn-outline-danger"}`} title={u.isSuspended ? "Reactivar" : "Suspender"}
                                                    onClick={() => window.confirm(`${u.isSuspended ? "Reactivar" : "Suspender"} ${u.name}?`) && patch(u, { isSuspended: !u.isSuspended }, u.isSuspended ? "Conta reactivada" : "Conta suspensa")}>
                                                    <i className={`bi ${u.isSuspended ? "bi-unlock" : "bi-slash-circle"}`}></i>
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
                {data && <Pager page={data.page} pages={data.pages} onPage={(p) => setParam("page", String(p))} />}
            </div>

            <Modal show={!!creating} onHide={() => setCreating(null)} centered>
                <form onSubmit={createCourier}>
                    <Modal.Header closeButton><Modal.Title className="h5">Novo estafeta</Modal.Title></Modal.Header>
                    <Modal.Body className="d-grid gap-3">
                        {creating && (
                            <>
                                <div><label className="form-label small fw-semibold" htmlFor="c-name">Nome</label><input id="c-name" className="form-control" required value={creating.name} onChange={(e) => setCreating((c) => ({ ...c, name: e.target.value }))} /></div>
                                <div><label className="form-label small fw-semibold" htmlFor="c-phone">Telemóvel</label><input id="c-phone" className="form-control" required value={creating.phone} onChange={(e) => setCreating((c) => ({ ...c, phone: e.target.value }))} placeholder="84 123 4567" /></div>
                                <div><label className="form-label small fw-semibold" htmlFor="c-pwd">Senha inicial</label><input id="c-pwd" className="form-control" required minLength={8} value={creating.password} onChange={(e) => setCreating((c) => ({ ...c, password: e.target.value }))} placeholder="Mín. 8 caracteres, letras e números" /></div>
                                <div>
                                    <label className="form-label small fw-semibold" htmlFor="c-carrier">Transportadora</label>
                                    <select id="c-carrier" className="form-select" value={creating.carrierId} onChange={(e) => setCreating((c) => ({ ...c, carrierId: Number(e.target.value) }))}>
                                        {carriers?.filter((c) => c.type !== "pickup").map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                                    </select>
                                </div>
                                <small className="text-muted">O estafeta entra com o telemóvel e esta senha em /login e é levado para o painel de entregas.</small>
                            </>
                        )}
                    </Modal.Body>
                    <Modal.Footer><button type="button" className="btn btn-light" onClick={() => setCreating(null)}>Cancelar</button><button className="btn btn-dz px-4">Criar estafeta</button></Modal.Footer>
                </form>
            </Modal>
        </div>
    );
}

export default AdminUsers;
