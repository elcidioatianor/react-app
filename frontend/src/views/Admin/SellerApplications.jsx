import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { openPrivateFile, privateFileUrl } from "../../services/privateFile";
import { useNotification } from "../../contexts/NotificationContext";
import { formatPhone } from "../../services/format";

const TABS = [["submitted", "Por analisar"], ["changes_requested", "Correcções pedidas"], ["approved", "Aprovadas"], ["rejected", "Recusadas"], ["", "Todas"]];
const TONE = { draft: "slate", submitted: "blue", changes_requested: "orange", approved: "green", rejected: "red" };
const CHECK = {
    pass: ["bi-check-circle-fill", "text-success", "OK"],
    warn: ["bi-exclamation-triangle-fill", "text-warning", "Atenção"],
    fail: ["bi-x-circle-fill", "text-danger", "Falhou"],
    manual: ["bi-eye", "text-primary", "Verificar à mão"],
    not_integrated: ["bi-plug", "text-secondary", "Por integrar"],
    simulated: ["bi-cone-striped", "text-info", "Simulado"],
};
const ID_TYPES = { bi: "BI", passaporte: "Passaporte", dire: "DIRE" };
const when = (d) => (d ? new Date(d).toLocaleString("pt-PT") : "—");

/** Pré-visualização de um documento privado (imagem) ou botão para abrir (PDF). */
function DocPreview({ appId, req, doc }) {
    const path = `/admin/seller-applications/${appId}/documents/${req.key}`;
    const isImage = doc?.mime?.startsWith("image/");
    const [url, setUrl] = useState(null);
    useEffect(() => {
        if (!doc || !isImage) return undefined;
        let alive = true;
        let made = null;
        privateFileUrl(path).then((u) => { made = u; if (alive) setUrl(u); }).catch(() => {});
        return () => { alive = false; if (made) URL.revokeObjectURL(made); };
    }, [path, doc, isImage]);

    return (
        <div className="border rounded-3 p-2 h-100 d-flex flex-column">
            <div className="small fw-semibold mb-1">{req.label}{req.required && <span className="text-danger"> *</span>}</div>
            {!doc ? <div className="text-muted small flex-grow-1 d-flex align-items-center justify-content-center bg-light rounded py-4">Não anexado</div>
                : isImage ? (
                    <button type="button" className="border-0 p-0 bg-light rounded flex-grow-1" onClick={() => openPrivateFile(path)} title="Abrir em tamanho real">
                        {url ? <img src={url} alt={req.label} className="w-100 rounded" style={{ maxHeight: 220, objectFit: "contain" }} /> : <span className="spinner-border spinner-border-sm my-5" />}
                    </button>
                ) : (
                    <button type="button" className="btn btn-outline-secondary flex-grow-1" onClick={() => openPrivateFile(path)}><i className="bi bi-file-earmark-pdf fs-3 d-block"></i>Abrir PDF</button>
                )}
        </div>
    );
}

/** Contrato assinado e termos aceites pelo candidato. */
function SignedContracts({ userId }) {
    const { addNotification } = useNotification();
    const { data } = useLoader(`/admin/legal/user/${userId}`);
    if (!data) return null;
    const contract = data.find((a) => a.slug === "seller_agreement");
    return (
        <section>
            <h3 className="h6">Contrato e termos</h3>
            {contract ? (
                <div className="d-flex align-items-center gap-2 border rounded-3 p-2 small">
                    <i className="bi bi-pen fs-5 text-success"></i>
                    <div className="flex-grow-1">Contrato de vendedor v{contract.version} assinado por <strong>{contract.signerName}</strong>{contract.signerCapacity ? ` (${contract.signerCapacity})` : ""} a {new Date(contract.acceptedAt).toLocaleString("pt-PT")} · IP {contract.ip || "—"}</div>
                    <button className="btn btn-sm btn-light" onClick={() => openPrivateFile(`/legal/acceptances/${contract.id}/pdf`).catch((e) => addNotification(errorMessage(e), "error"))}><i className="bi bi-file-earmark-pdf me-1"></i>PDF</button>
                </div>
            ) : <div className="small text-warning">Ainda sem contrato assinado.</div>}
            <div className="small text-muted mt-1">{data.filter((a) => a.slug !== "seller_agreement").map((a) => `${a.title} v${a.version}`).join(" · ") || "Termos ainda não aceites."}</div>
        </section>
    );
}

function Detail({ id, onClose, onChanged }) {
    const { addNotification } = useNotification();
    const { data: app, loading, setData } = useLoader(`/admin/seller-applications/${id}`);
    const [action, setAction] = useState(null); // approve | changes | reject
    const [note, setNote] = useState("");
    const [docs, setDocs] = useState([]);
    const [busy, setBusy] = useState(false);

    const run = async () => {
        setBusy(true);
        try {
            if (action === "approve") await http.post(`/admin/seller-applications/${id}/approve`, { note });
            if (action === "changes") await http.post(`/admin/seller-applications/${id}/request-changes`, { note, docs });
            if (action === "reject") await http.post(`/admin/seller-applications/${id}/reject`, { note });
            addNotification({ approve: "Candidatura aprovada. A loja foi criada.", changes: "Pedido de correcções enviado.", reject: "Candidatura recusada." }[action], "success");
            onChanged();
            onClose();
        } catch (e) {
            addNotification(errorMessage(e), "error");
        } finally {
            setBusy(false);
        }
    };
    const recheck = async () => {
        try { setData(await http.post(`/admin/seller-applications/${id}/checks`)); addNotification("Verificações actualizadas.", "success"); } catch (e) { addNotification(errorMessage(e), "error"); }
    };

    const decidable = app && ["submitted", "changes_requested"].includes(app.status);
    const failed = (app?.checks || []).filter((c) => c.status === "fail").length;

    return (
        <Modal show onHide={onClose} size="xl" scrollable>
            <Modal.Header closeButton>
                <Modal.Title className="h5">Candidatura #{id}{app && <> · {app.storeName} <span className={`dz-status dz-tone-${TONE[app.status]} ms-2 align-middle`}>{app.statusLabel}</span></>}</Modal.Title>
            </Modal.Header>
            <Modal.Body>
                {loading && !app ? <div className="text-center py-5"><span className="spinner-border text-secondary" /></div> : app && (
                    <div className="d-grid gap-3">
                        <div className="row g-3 small">
                            <div className="col-md-4"><div className="border rounded-3 p-3 h-100">
                                <div className="fw-semibold mb-2"><i className="bi bi-person me-1"></i>Conta</div>
                                {app.user?.name}<br />{formatPhone(app.user?.phone)} {app.user?.phoneVerifiedAt ? <i className="bi bi-patch-check-fill text-success" title="Telemóvel confirmado"></i> : <span className="text-danger">(por confirmar)</span>}<br />
                                {app.user?.email || "sem e-mail"}<br /><span className="text-muted">Conta desde {when(app.user?.createdAt)}</span>
                            </div></div>
                            <div className="col-md-4"><div className="border rounded-3 p-3 h-100">
                                <div className="fw-semibold mb-2"><i className="bi bi-shop me-1"></i>Loja</div>
                                <strong>{app.storeName}</strong> · {app.category}<br />{app.type === "pme" ? "Empresa / PME" : "Individual"}<br />
                                {app.address}, {app.city}, {app.province}<br />{app.phone && <>Tel. {formatPhone(app.phone)}<br /></>}
                                {app.description && <span className="text-muted">{app.description}</span>}
                            </div></div>
                            <div className="col-md-4"><div className="border rounded-3 p-3 h-100">
                                <div className="fw-semibold mb-2"><i className="bi bi-person-vcard me-1"></i>Identificação</div>
                                {app.legalName}<br />{ID_TYPES[app.idType]} <strong>{app.idNumber}</strong> · válido até {app.idExpiry || "—"}<br />
                                NUIT {app.nuit || "—"}
                                {app.type === "pme" && <><br />{app.companyName}<br />NUEL {app.companyRegistration || "—"}</>}
                                <div className="text-muted mt-1">Enviada {when(app.submittedAt)}</div>
                            </div></div>
                        </div>

                        <section>
                            <div className="d-flex justify-content-between align-items-center mb-2">
                                <h3 className="h6 mb-0">Verificações automáticas {failed > 0 && <span className="badge text-bg-danger ms-1">{failed} falhada(s)</span>}</h3>
                                <button className="btn btn-sm btn-outline-secondary" onClick={recheck}><i className="bi bi-arrow-repeat me-1"></i>Correr de novo</button>
                            </div>
                            <div className="table-responsive"><table className="dz-table small">
                                <tbody>
                                    {(app.checks || []).map((c) => {
                                        const [icon, color, label] = CHECK[c.status] || CHECK.manual;
                                        return (
                                            <tr key={c.key}>
                                                <td style={{ width: 28 }}><i className={`bi ${icon} ${color}`}></i></td>
                                                <td className="fw-semibold">{c.label}</td>
                                                <td><span className={color}>{label}</span></td>
                                                <td className="text-muted">{c.detail}</td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table></div>
                            <small className="text-muted">"Por integrar" = depende de um serviço externo ainda sem contrato (ver docs/KYC.md). Confirme esses pontos com os documentos.</small>
                        </section>

                        {app.user?.id && <SignedContracts userId={app.user.id} />}

                        <section>
                            <h3 className="h6">Documentos</h3>
                            <div className="row g-2">
                                {app.requirements.map((r) => <div className="col-6 col-lg-3" key={r.key}><DocPreview appId={id} req={r} doc={app.documents[r.key]} /></div>)}
                            </div>
                        </section>

                        <section>
                            <h3 className="h6">Histórico</h3>
                            <ul className="small mb-0">
                                {app.events.map((e, i) => <li key={i}>{when(e.at)} — <strong>{e.status}</strong>{e.note ? `: ${e.note}` : ""}</li>)}
                            </ul>
                            {app.storeId && <Link to={`/store/${app.storeId}`} className="small">Ver a loja criada</Link>}
                        </section>

                        {action && (
                            <section className="border rounded-3 p-3 bg-light">
                                <div className="fw-semibold mb-2">{{ approve: "Aprovar e criar a loja", changes: "Pedir correcções ao candidato", reject: "Recusar a candidatura" }[action]}</div>
                                {action === "changes" && (
                                    <div className="d-flex flex-wrap gap-3 mb-2 small">
                                        {app.requirements.map((r) => (
                                            <label key={r.key} className="form-check">
                                                <input type="checkbox" className="form-check-input" checked={docs.includes(r.key)} onChange={(e) => setDocs((d) => (e.target.checked ? [...d, r.key] : d.filter((k) => k !== r.key)))} />
                                                <span className="form-check-label">Reenviar: {r.label}</span>
                                            </label>
                                        ))}
                                    </div>
                                )}
                                <textarea className="form-control mb-2" rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)}
                                    placeholder={action === "approve" ? "Nota (opcional)" : action === "changes" ? "O que o candidato tem de corrigir (é-lhe enviado)" : "Motivo da recusa (é enviado ao candidato)"} />
                                {action === "approve" && failed > 0 && <div className="alert alert-warning small py-2">Há {failed} verificação(ões) falhada(s). Confirme que está tudo certo antes de aprovar.</div>}
                                <div className="d-flex gap-2 justify-content-end">
                                    <button className="btn btn-outline-secondary" onClick={() => setAction(null)}>Cancelar</button>
                                    <button className={`btn ${action === "reject" ? "btn-danger" : action === "approve" ? "btn-success" : "btn-warning"}`} disabled={busy || (action !== "approve" && note.trim().length < 5)} onClick={run}>
                                        {busy && <span className="spinner-border spinner-border-sm me-2" />}Confirmar
                                    </button>
                                </div>
                            </section>
                        )}
                    </div>
                )}
            </Modal.Body>
            {decidable && !action && (
                <Modal.Footer>
                    {app.status === "submitted" && <button className="btn btn-outline-warning" onClick={() => { setAction("changes"); setNote(""); }}><i className="bi bi-pencil-square me-1"></i>Pedir correcções</button>}
                    <button className="btn btn-outline-danger" onClick={() => { setAction("reject"); setNote(""); }}><i className="bi bi-x-octagon me-1"></i>Recusar</button>
                    {app.status === "submitted" && <button className="btn btn-success" onClick={() => { setAction("approve"); setNote(""); }}><i className="bi bi-patch-check me-1"></i>Aprovar</button>}
                </Modal.Footer>
            )}
        </Modal>
    );
}

export function AdminSellerApplications() {
    const [params, setParams] = useSearchParams();
    const status = params.has("status") ? params.get("status") : "submitted";
    const open = params.get("id");
    const { data, loading, reload } = useLoader(`/admin/seller-applications?status=${status}`);
    const set = (k, v) => { const n = new URLSearchParams(params); if (v === null) n.delete(k); else n.set(k, v); setParams(n); };

    return (
        <div>
            <div className="dz-page-head"><div><h1>Candidaturas a vendedor</h1><p>Verificação de identidade (KYC) e aprovação de novas lojas.</p></div></div>
            <div className="dz-panel overflow-hidden">
                <div className="dz-panel__head">
                    <div className="d-flex gap-2 flex-wrap">
                        {TABS.map(([v, l]) => (
                            <button key={l} className={`dz-pill-btn ${status === v ? "active" : ""}`} onClick={() => set("status", v)}>
                                {l}{v && data?.counts?.[v] ? <span className="badge rounded-pill text-bg-secondary ms-1">{data.counts[v]}</span> : null}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>#</th><th>Loja</th><th>Candidato</th><th>Local</th><th>Enviada</th><th>Verificações</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan="8" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                                : !data?.items.length ? <tr><td colSpan="8"><div className="dz-empty"><i className="bi bi-inbox"></i>Nenhuma candidatura.</div></td></tr>
                                : data.items.map((a) => (
                                    <tr key={a.id} role="button" onClick={() => set("id", String(a.id))}>
                                        <td className="text-muted">{a.id}</td>
                                        <td><div className="fw-semibold">{a.storeName || "—"}</div><small className="text-muted">{a.category} · {a.type === "pme" ? "PME" : "Individual"}</small></td>
                                        <td><div>{a.user?.name}</div><small className="text-muted">{formatPhone(a.user?.phone)}</small></td>
                                        <td><small>{a.city}, {a.province}</small></td>
                                        <td><small>{when(a.submittedAt)}</small></td>
                                        <td>
                                            {a.failedChecks > 0 && <span className="badge text-bg-danger me-1">{a.failedChecks} falhou</span>}
                                            {a.warnChecks > 0 && <span className="badge text-bg-warning">{a.warnChecks} atenção</span>}
                                            {!a.failedChecks && !a.warnChecks && <span className="badge text-bg-success">OK</span>}
                                        </td>
                                        <td><span className={`dz-status dz-tone-${TONE[a.status]}`}>{a.statusLabel}</span></td>
                                        <td className="text-end"><button className="btn btn-sm btn-dz">Analisar</button></td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
            </div>
            {open && <Detail key={open} id={open} onClose={() => set("id", null)} onChanged={reload} />}
        </div>
    );
}

export default AdminSellerApplications;
