import { useCallback, useEffect, useState } from "react";
import { Modal } from "react-bootstrap";
import { useAuthContext } from "../contexts/AuthContext";
import { http, errorMessage } from "../services/api";

/**
 * Pede a aceitação de documentos legais novos (termos, privacidade, contrato de vendedor ou de
 * transportadora) a quem tem sessão iniciada. Não pode ser fechado sem aceitar (ou terminar sessão).
 * Também reabre quando a API responde 428 (acção que exige o contrato em vigor).
 */
export function LegalGate() {
    const { isAuthenticated, user, logout } = useAuthContext();
    const [pending, setPending] = useState([]);
    const [checked, setChecked] = useState({});
    const [signer, setSigner] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState(null);

    const load = useCallback(() => {
        if (!isAuthenticated) return setPending([]);
        http.get("/legal/me/pending").then((p) => { setPending(p || []); setChecked({}); }).catch(() => {});
    }, [isAuthenticated]);

    useEffect(() => { load(); }, [load, user?.id, user?.role]);
    useEffect(() => {
        window.addEventListener("legal:required", load);
        return () => window.removeEventListener("legal:required", load);
    }, [load]);
    useEffect(() => { if (user?.name) setSigner((s) => s || user.name); }, [user?.name]);

    // A página do próprio documento tem de poder ser lida
    if (!pending.length || /^\/(legal|verify)\//.test(window.location.pathname)) return null;
    const hasContract = pending.some((p) => p.contract);
    const allChecked = pending.every((p) => checked[p.slug]);
    const isUpdate = pending.some((p) => p.previousVersion);

    const submit = async () => {
        setBusy(true);
        setError(null);
        try {
            const r = await http.post("/legal/accept", { slugs: pending.map((p) => p.slug), signerName: hasContract ? signer : undefined });
            setPending(r.pending || []);
            window.dispatchEvent(new Event("legal:accepted"));
        } catch (e) {
            setError(errorMessage(e));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal show centered backdrop="static" keyboard={false} size="lg">
            <Modal.Header>
                <Modal.Title className="h5"><i className="bi bi-file-earmark-check me-2 text-warning"></i>{isUpdate ? "Actualizámos os nossos documentos" : "Documentos para aceitar"}</Modal.Title>
            </Modal.Header>
            <Modal.Body className="d-grid gap-3">
                <p className="small text-muted mb-0">Para continuar a usar a DUBANING, leia e aceite {pending.length === 1 ? "o documento" : "os documentos"} abaixo. Guardamos a versão aceite, a data e o dispositivo como prova da sua aceitação (Lei n.º 3/2017).</p>
                {pending.map((p) => (
                    <div key={p.slug} className="border rounded-3 p-3">
                        <div className="d-flex justify-content-between gap-2 flex-wrap">
                            <strong>{p.title}</strong>
                            <span className="small text-muted">Versão {p.version}{p.previousVersion ? ` (aceitou a ${p.previousVersion})` : ""}</span>
                        </div>
                        {p.summary && p.previousVersion && <div className="small mt-1"><span className="text-muted">O que mudou:</span> {p.summary}</div>}
                        <a href={`/legal/${p.slug}`} target="_blank" rel="noreferrer" className="small d-inline-block mt-1"><i className="bi bi-box-arrow-up-right me-1"></i>Ler o documento completo</a>
                        <label className="form-check mt-2 small">
                            <input type="checkbox" className="form-check-input" checked={!!checked[p.slug]} onChange={(e) => setChecked((c) => ({ ...c, [p.slug]: e.target.checked }))} />
                            <span className="form-check-label">{p.contract ? "Li o contrato e o Anexo I e aceito as suas cláusulas." : `Li e aceito ${p.slug === "privacy" ? "a" : "os"} ${p.title}.`}</span>
                        </label>
                    </div>
                ))}
                {hasContract && (
                    <div>
                        <label className="form-label small fw-semibold" htmlFor="lg-signer">Assinatura: nome completo do signatário</label>
                        <input id="lg-signer" className="form-control" value={signer} onChange={(e) => setSigner(e.target.value)} autoComplete="name" />
                        <small className="text-muted">Ao assinar declara ter poderes para obrigar a loja ou empresa. Pode descarregar o contrato assinado em PDF na Carteira.</small>
                    </div>
                )}
                {error && <div className="alert alert-danger small mb-0">{error}</div>}
            </Modal.Body>
            <Modal.Footer className="justify-content-between">
                <button className="btn btn-link text-muted" onClick={() => logout()}>Terminar sessão</button>
                <button className="btn btn-dz px-4" disabled={!allChecked || busy || (hasContract && signer.trim().split(/\s+/).length < 2)} onClick={submit}>
                    {busy ? <span className="spinner-border spinner-border-sm" /> : hasContract ? "Assinar e continuar" : "Aceitar e continuar"}
                </button>
            </Modal.Footer>
        </Modal>
    );
}

export default LegalGate;
