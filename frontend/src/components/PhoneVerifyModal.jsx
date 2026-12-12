import { useEffect, useState } from "react";
import { Modal } from "react-bootstrap";
import { http, errorMessage } from "../services/api";
import { useAuthContext } from "../contexts/AuthContext";

/** Confirma o telemóvel da conta com um código por SMS. */
export function PhoneVerifyModal({ show, onHide, onVerified }) {
    const { refreshUser } = useAuthContext();
    const [code, setCode] = useState("");
    const [sent, setSent] = useState(null);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    const send = async () => {
        setError("");
        setBusy(true);
        try {
            const r = await http.post("/auth/phone/code", {});
            if (r.verified) { await refreshUser?.(); onVerified?.(); return; }
            setSent(r);
            if (r.devCode) setCode(r.devCode);
        } catch (e) {
            setError(errorMessage(e, "Não foi possível enviar o código."));
        } finally {
            setBusy(false);
        }
    };

    useEffect(() => { if (show && !sent) send(); }, [show]); // eslint-disable-line react-hooks/exhaustive-deps

    const verify = async (ev) => {
        ev.preventDefault();
        setBusy(true);
        setError("");
        try {
            await http.post("/auth/phone/verify", { code });
            await refreshUser?.();
            onVerified?.();
        } catch (e) {
            setError(errorMessage(e, "Código inválido."));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Modal show={show} onHide={onHide} centered>
            <form onSubmit={verify}>
                <Modal.Header closeButton><Modal.Title className="h6 fw-bold">Confirme o seu telemóvel</Modal.Title></Modal.Header>
                <Modal.Body>
                    <p className="small text-muted">Para proteger compradores e vendedores, confirmamos o número antes da primeira compra.{sent?.to ? <> Enviámos um código por SMS para <strong>{sent.to}</strong>.</> : ""}</p>
                    {sent?.devCode && <div className="alert alert-info small py-2"><i className="bi bi-info-circle me-1"></i>Servidor de testes: o SMS foi simulado e o código já está preenchido.</div>}
                    <label className="form-label small fw-semibold" htmlFor="pv-code">Código de 6 dígitos</label>
                    <input id="pv-code" className={`form-control form-control-lg text-center font-monospace ${error ? "is-invalid" : ""}`} inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} autoFocus />
                    <div className="invalid-feedback">{error}</div>
                    <button type="button" className="btn btn-link btn-sm px-0 mt-2" onClick={send} disabled={busy}>Reenviar código</button>
                </Modal.Body>
                <Modal.Footer>
                    <button type="button" className="btn btn-dz-outline" onClick={onHide}>Cancelar</button>
                    <button type="submit" className="btn btn-dz" disabled={busy || code.length !== 6}>{busy ? <span className="spinner-border spinner-border-sm" /> : "Confirmar"}</button>
                </Modal.Footer>
            </form>
        </Modal>
    );
}

export default PhoneVerifyModal;
