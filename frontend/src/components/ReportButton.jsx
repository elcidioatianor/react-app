import { useEffect, useState } from "react";
import { Modal } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { http, errorMessage } from "../services/api";
import { useAuthContext } from "../contexts/AuthContext";
import { useNotification } from "../contexts/NotificationContext";

/** "Denunciar" um produto ou loja. */
export function ReportButton({ targetType, targetId, className = "btn btn-link btn-sm text-muted px-0" }) {
    const { isAuthenticated } = useAuthContext();
    const { addNotification } = useNotification();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);
    const [reasons, setReasons] = useState([]);
    const [form, setForm] = useState({ reason: "", details: "" });
    const [busy, setBusy] = useState(false);

    useEffect(() => { if (open && !reasons.length) http.get("/reports/reasons").then(setReasons).catch(() => {}); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

    const submit = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const r = await http.post("/reports", { targetType, targetId, ...form });
            addNotification(r.message || "Obrigado pela denúncia.", "success");
            setOpen(false);
            setForm({ reason: "", details: "" });
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    return (
        <>
            <button type="button" className={className} onClick={() => (isAuthenticated ? setOpen(true) : navigate("/login"))}>
                <i className="bi bi-flag me-1"></i>Denunciar {targetType === "product" ? "produto" : "loja"}
            </button>
            <Modal show={open} onHide={() => setOpen(false)} centered>
                <form onSubmit={submit}>
                    <Modal.Header closeButton><Modal.Title className="h6 fw-bold">Denunciar {targetType === "product" ? "este produto" : "esta loja"}</Modal.Title></Modal.Header>
                    <Modal.Body className="d-grid gap-2">
                        {reasons.map((r) => (
                            <label key={r.id} className={`dz-option mb-0 ${form.reason === r.id ? "selected" : ""}`}>
                                <input type="radio" name="report-reason" checked={form.reason === r.id} onChange={() => setForm((f) => ({ ...f, reason: r.id }))} />
                                <span className="small">{r.label}</span>
                            </label>
                        ))}
                        <textarea className="form-control" rows={3} maxLength={500} placeholder="Detalhes (opcional)" value={form.details} onChange={(e) => setForm((f) => ({ ...f, details: e.target.value }))} aria-label="Detalhes" />
                        <small className="text-muted">A denúncia é anónima para o vendedor. A equipa DUBANING analisa e pode suspender o anúncio.</small>
                    </Modal.Body>
                    <Modal.Footer><button type="button" className="btn btn-light" onClick={() => setOpen(false)}>Cancelar</button><button className="btn btn-danger" disabled={busy || !form.reason}>Enviar denúncia</button></Modal.Footer>
                </form>
            </Modal>
        </>
    );
}

export default ReportButton;
