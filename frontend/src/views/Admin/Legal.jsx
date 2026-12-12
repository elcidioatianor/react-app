import { useState } from "react";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { formatDateTime } from "../../services/orders";
import { openPrivateFile } from "../../services/privateFile";
import { LegalText } from "../../components/LegalText";

const AUDIENCE = { all: "Todos os utilizadores", seller: "Vendedores (dono da loja)", carrier: "Gestores de transportadora" };
const STATUS = { published: ["Em vigor", "green"], draft: ["Rascunho", "orange"], archived: ["Arquivada", "slate"] };

/** Edição de um rascunho com pré-visualização. */
function Editor({ id, onClose, onSaved }) {
    const { addNotification } = useNotification();
    const { data, setData } = useLoader(`/admin/legal/doc/${id}`);
    const [tab, setTab] = useState("edit");
    const [busy, setBusy] = useState(false);
    const [publish, setPublish] = useState(false);
    const [reaccept, setReaccept] = useState(false);
    if (!data) return null;
    const set = (k) => (e) => setData({ ...data, [k]: e.target.value });
    const save = async () => {
        setBusy(true);
        try { await http.put(`/admin/legal/doc/${id}`, { title: data.title, body: data.body, summary: data.summary }); addNotification("Rascunho guardado.", "success"); onSaved(); return true; }
        catch (e) { addNotification(errorMessage(e), "error"); return false; } finally { setBusy(false); }
    };
    const doPublish = async () => {
        if (!(await save())) return;
        setBusy(true);
        try {
            await http.post(`/admin/legal/doc/${id}/publish`, { requiresReaccept: reaccept });
            addNotification(`Versão ${data.version} publicada.${reaccept ? " Os utilizadores vão ter de aceitar no próximo acesso." : ""}`, "success");
            onSaved(); onClose();
        } catch (e) { addNotification(errorMessage(e), "error"); } finally { setBusy(false); }
    };
    return (
        <Modal show onHide={onClose} size="xl" backdrop="static">
            <Modal.Header closeButton><Modal.Title className="h5">Rascunho — versão {data.version}</Modal.Title></Modal.Header>
            <Modal.Body className="d-grid gap-3">
                <div className="row g-2">
                    <div className="col-md-7"><label className="form-label small fw-semibold" htmlFor="lg-t">Título</label><input id="lg-t" className="form-control" value={data.title} onChange={set("title")} /></div>
                    <div className="col-md-5"><label className="form-label small fw-semibold" htmlFor="lg-s">Resumo das alterações (os utilizadores vêem)</label><input id="lg-s" className="form-control" value={data.summary || ""} onChange={set("summary")} placeholder="Ex.: nova cláusula sobre antecipação de saldo" /></div>
                </div>
                <ul className="nav nav-tabs">
                    {[["edit", "Texto"], ["preview", "Pré-visualizar"]].map(([k, l]) => <li key={k} className="nav-item"><button className={`nav-link ${tab === k ? "active" : ""}`} onClick={() => setTab(k)}>{l}</button></li>)}
                </ul>
                {tab === "edit" ? (
                    <>
                        <textarea className="form-control font-monospace small" rows={20} value={data.body} onChange={set("body")} aria-label="Texto do documento" />
                        <small className="text-muted">Formato: <code>## Título</code>, <code>### Subtítulo</code>, linhas começadas por <code>- </code> para listas, <code>**negrito**</code>, linha em branco entre parágrafos. Variáveis: <code>{"{{empresa}}"}</code> <code>{"{{nuit}}"}</code> <code>{"{{morada}}"}</code> <code>{"{{email}}"}</code> <code>{"{{telefone}}"}</code> <code>{"{{site}}"}</code>.</small>
                    </>
                ) : <div className="dz-legal-box" style={{ maxHeight: 480 }}><LegalText body={data.body} /></div>}
                {publish && (
                    <div className="border rounded-3 p-3" style={{ background: "#FFF7ED" }}>
                        <div className="fw-semibold mb-2">Publicar a versão {data.version}</div>
                        <label className="form-check small mb-2"><input type="checkbox" className="form-check-input" checked={reaccept} onChange={(e) => setReaccept(e.target.checked)} /><span className="form-check-label"><strong>Exigir nova aceitação</strong> — no próximo acesso, cada utilizador abrangido tem de aceitar (ou assinar, nos contratos) antes de continuar. Use para alterações relevantes (taxas, direitos, obrigações).</span></label>
                        <div className="small text-muted mb-2">Depois de publicada, a versão é imutável e fica no histórico público. Todos os abrangidos recebem uma notificação com o resumo.</div>
                        <button className="btn btn-dz" disabled={busy} onClick={doPublish}>{busy ? <span className="spinner-border spinner-border-sm" /> : "Confirmar publicação"}</button>
                    </div>
                )}
            </Modal.Body>
            <Modal.Footer className="justify-content-between">
                <button className="btn btn-outline-danger" disabled={busy} onClick={async () => { if (window.confirm("Apagar este rascunho?")) { await http.del(`/admin/legal/doc/${id}`).catch(() => {}); onSaved(); onClose(); } }}>Apagar rascunho</button>
                <div className="d-flex gap-2">
                    <button className="btn btn-light" disabled={busy} onClick={save}>Guardar rascunho</button>
                    <button className="btn btn-dz" disabled={busy || publish} onClick={() => setPublish(true)}>Publicar…</button>
                </div>
            </Modal.Footer>
        </Modal>
    );
}

function Acceptances({ version, onClose }) {
    const { addNotification } = useNotification();
    const { data } = useLoader(`/admin/legal/doc/${version.id}/acceptances`);
    return (
        <Modal show onHide={onClose} size="lg">
            <Modal.Header closeButton><Modal.Title className="h5">Aceitações — versão {version.version}</Modal.Title></Modal.Header>
            <Modal.Body className="p-0">
                <div className="table-responsive"><table className="dz-table">
                    <thead><tr><th>Utilizador</th><th>Signatário / parte</th><th>Data</th><th>IP</th><th></th></tr></thead>
                    <tbody>
                        {!data ? <tr><td colSpan="5" className="text-center py-3"><span className="spinner-border text-secondary" /></td></tr>
                            : !data.length ? <tr><td colSpan="5" className="small text-muted p-3">Ainda sem aceitações.</td></tr>
                            : data.map((a) => (
                                <tr key={a.id}>
                                    <td className="small">{a.user?.name}<div className="text-muted">#{a.user?.id} · {a.user?.role}</div></td>
                                    <td className="small">{a.signerName || "—"}{a.party?.name && <div className="text-muted">{a.party.name}{a.party.nuit ? ` · NUIT ${a.party.nuit}` : ""}</div>}</td>
                                    <td className="small">{formatDateTime(a.acceptedAt)}</td>
                                    <td className="small font-monospace">{a.ip || "—"}</td>
                                    <td><button className="btn btn-sm btn-light" onClick={() => openPrivateFile(`/legal/acceptances/${a.id}/pdf`).catch((e) => addNotification(errorMessage(e), "error"))}><i className="bi bi-file-earmark-pdf"></i></button></td>
                                </tr>
                            ))}
                    </tbody>
                </table></div>
            </Modal.Body>
        </Modal>
    );
}

export function AdminLegal() {
    const { addNotification } = useNotification();
    const { data, loading, reload } = useLoader("/admin/legal");
    const [editing, setEditing] = useState(null);
    const [viewing, setViewing] = useState(null);
    const draft = async (slug, major) => {
        try { const r = await http.post(`/admin/legal/${slug}/draft`, { major }); setEditing(r.id); reload(); } catch (e) { addNotification(errorMessage(e), "error"); }
    };
    return (
        <div>
            <div className="dz-page-head"><div><h1>Documentos legais</h1><p>Termos, privacidade e contratos com vendedores e transportadoras. Cada versão publicada é imutável e cada aceitação fica registada com a versão, data, IP e impressão digital do texto.</p></div></div>
            <div className="alert alert-warning small"><i className="bi bi-exclamation-triangle me-1"></i>Os textos iniciais são modelos preparados com base na legislação moçambicana (Lei 3/2017, Lei 22/2009, Código do IVA, Lei 11/99). Reveja-os com um advogado antes do lançamento comercial e preencha os dados da empresa em Definições.</div>
            {loading && !data ? <div className="text-center py-5"><span className="spinner-border text-secondary" /></div> : (
                <div className="d-grid gap-3">
                    {data?.map((d) => {
                        const live = d.versions.find((v) => v.status === "published");
                        const hasDraft = d.versions.find((v) => v.status === "draft");
                        return (
                            <section key={d.slug} className="dz-panel overflow-hidden">
                                <div className="dz-panel__head">
                                    <div><h2 className="mb-0">{d.title}</h2><small className="text-muted">{AUDIENCE[d.audience]} · em vigor: versão {live?.version || "—"} · <a href={`/legal/${d.slug}`} target="_blank" rel="noreferrer">ver página pública</a></small></div>
                                    {hasDraft ? <button className="btn btn-sm btn-dz" onClick={() => setEditing(hasDraft.id)}>Continuar rascunho {hasDraft.version}</button>
                                        : <div className="d-flex gap-1"><button className="btn btn-sm btn-outline-secondary" onClick={() => draft(d.slug, false)}>Nova revisão</button><button className="btn btn-sm btn-outline-secondary" onClick={() => draft(d.slug, true)}>Nova versão principal</button></div>}
                                </div>
                                <div className="table-responsive"><table className="dz-table">
                                    <thead><tr><th>Versão</th><th>Estado</th><th>Publicada</th><th>Alterações</th><th className="text-end">Aceitações</th><th></th></tr></thead>
                                    <tbody>
                                        {d.versions.map((v) => (
                                            <tr key={v.id}>
                                                <td className="fw-semibold">{v.version}<div className="small text-muted font-monospace">{v.hashShort}</div></td>
                                                <td><span className={`dz-status dz-tone-${STATUS[v.status][1]}`}>{STATUS[v.status][0]}</span>{v.requiresReaccept && <div className="small text-muted">exigiu nova aceitação</div>}</td>
                                                <td className="small">{v.publishedAt ? formatDateTime(v.publishedAt) : "—"}</td>
                                                <td className="small" style={{ maxWidth: 320 }}>{v.summary || "—"}</td>
                                                <td className="text-end">{v.acceptances}</td>
                                                <td className="text-end text-nowrap">
                                                    {v.status === "draft" ? <button className="btn btn-sm btn-light" onClick={() => setEditing(v.id)}>Editar</button>
                                                        : <button className="btn btn-sm btn-light" onClick={() => setViewing(v)} disabled={!v.acceptances}>Ver aceitações</button>}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table></div>
                            </section>
                        );
                    })}
                </div>
            )}
            {editing && <Editor id={editing} onClose={() => setEditing(null)} onSaved={reload} />}
            {viewing && <Acceptances version={viewing} onClose={() => setViewing(null)} />}
        </div>
    );
}

export default AdminLegal;
