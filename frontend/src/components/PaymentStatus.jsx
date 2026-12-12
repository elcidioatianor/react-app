import { useEffect, useState } from "react";
import { http, errorMessage } from "../services/api";
import { formatCurrency, formatPhone } from "../services/format";

const LABELS = { mpesa: "M-Pesa", emola: "e-Mola", mkesh: "mKesh", bank: "Transferência bancária" };
const PREFIXES = { mpesa: ["84", "85"], emola: ["86", "87"], mkesh: ["82", "83"] };

function Copy({ value }) {
    const [done, setDone] = useState(false);
    return (
        <button type="button" className="btn btn-sm btn-link p-0 ms-2" onClick={() => navigator.clipboard?.writeText(String(value)).then(() => { setDone(true); setTimeout(() => setDone(false), 1500); })} aria-label="Copiar">
            <i className={`bi ${done ? "bi-check2 text-success" : "bi-copy"}`}></i>
        </button>
    );
}

/**
 * Estado de um pagamento (carteira móvel ou transferência). Consulta o servidor enquanto o
 * cliente aprova no telemóvel, e permite tentar de novo se falhar.
 */
export function PaymentStatus({ payment: initial, onChange }) {
    const [payment, setPayment] = useState(initial);
    const [phone, setPhone] = useState(formatPhone(initial?.msisdn || ""));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");

    useEffect(() => { setPayment(initial); }, [initial?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    // Consulta enquanto espera a aprovação
    useEffect(() => {
        if (!payment || !["processing", "pending"].includes(payment.status)) return;
        const t = setInterval(async () => {
            try {
                const p = await http.get(`/payments/${payment.id}`);
                setPayment(p);
                if (p.status !== payment.status) onChange?.(p);
            } catch { /* tenta de novo no próximo ciclo */ }
        }, 2500);
        return () => clearInterval(t);
    }, [payment?.id, payment?.status]); // eslint-disable-line react-hooks/exhaustive-deps

    if (!payment) return null;
    const label = LABELS[payment.method] || payment.method;

    const retry = async () => {
        const n = phone.replace(/\D/g, "").replace(/^258(?=\d{9}$)/, "");
        if (PREFIXES[payment.method] && (n.length !== 9 || !PREFIXES[payment.method].includes(n.slice(0, 2)))) return setError(`Número ${label} inválido (${PREFIXES[payment.method].join(" / ")}).`);
        setBusy(true);
        setError("");
        try {
            const p = await http.post(`/payments/${payment.id}/retry`, { paymentPhone: n });
            setPayment(p);
            onChange?.(p);
        } catch (e) {
            setError(errorMessage(e, "Não foi possível tentar de novo."));
        } finally {
            setBusy(false);
        }
    };

    if (payment.status === "succeeded") {
        return (
            <div className="alert alert-success small d-flex gap-2 align-items-start mb-0">
                <i className="bi bi-check-circle-fill fs-5"></i>
                <div><strong>Pagamento confirmado</strong> · {formatCurrency(payment.amount)} por {label}<br /><span className="text-muted">Ref. {payment.reference}. O valor fica protegido pela DUBANING até receber o pedido.</span></div>
            </div>
        );
    }
    if (payment.status === "processing" || payment.status === "pending") {
        return (
            <div className="alert alert-warning small d-flex gap-3 align-items-center mb-0" role="status">
                <span className="spinner-border spinner-border-sm flex-shrink-0" />
                <div>
                    <strong>Confirme no telemóvel {payment.msisdn ? formatPhone(payment.msisdn) : ""}</strong><br />
                    Abra o pedido {label} de {formatCurrency(payment.amount)} e introduza o seu PIN. Esta página actualiza sozinha.
                    {payment.simulated && <div className="text-muted mt-1"><i className="bi bi-info-circle me-1"></i>Servidor de testes: o pagamento é simulado e confirma-se em segundos.</div>}
                </div>
            </div>
        );
    }
    if (payment.status === "awaiting_transfer" && payment.instructions) {
        const i = payment.instructions;
        return (
            <div className="border rounded-3 p-3 small text-start" style={{ background: "var(--dz-orange-50)" }}>
                <strong className="d-block mb-2"><i className="bi bi-bank me-2"></i>Transfira {formatCurrency(i.amount)} para:</strong>
                <dl className="row mb-2">
                    <dt className="col-4 fw-normal text-muted">Banco</dt><dd className="col-8 mb-1">{i.bankName}</dd>
                    <dt className="col-4 fw-normal text-muted">Titular</dt><dd className="col-8 mb-1">{i.holder}</dd>
                    <dt className="col-4 fw-normal text-muted">NIB</dt><dd className="col-8 mb-1 font-monospace">{i.nib}<Copy value={i.nib} /></dd>
                    <dt className="col-4 fw-normal text-muted">Referência</dt><dd className="col-8 mb-1 font-monospace fw-bold">{i.reference}<Copy value={i.reference} /></dd>
                </dl>
                <p className="mb-0 text-muted">{i.note} O pedido avança quando confirmarmos a entrada do valor{payment.expiresAt ? ` (até ${new Date(payment.expiresAt).toLocaleString("pt-PT")})` : ""}.</p>
            </div>
        );
    }
    if (payment.status === "failed") {
        return (
            <div className="alert alert-danger small mb-0 text-start">
                <strong><i className="bi bi-x-circle me-1"></i>Pagamento não concluído</strong> — {payment.failureReason || "recusado pela operadora"}.
                {PREFIXES[payment.method] && (
                    <div className="d-flex gap-2 mt-2 flex-wrap">
                        <input className={`form-control form-control-sm ${error ? "is-invalid" : ""}`} style={{ maxWidth: 180 }} type="tel" inputMode="tel" value={phone} onChange={(e) => { setPhone(formatPhone(e.target.value)); setError(""); }} aria-label={`Número ${label}`} />
                        <button type="button" className="btn btn-sm btn-dz" onClick={retry} disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" /> : <><i className="bi bi-arrow-repeat me-1"></i>Tentar de novo</>}</button>
                    </div>
                )}
                {error && <div className="text-danger mt-1">{error}</div>}
                {payment.expiresAt && <div className="text-muted mt-2">Sem pagamento até {new Date(payment.expiresAt).toLocaleString("pt-PT")}, o pedido é cancelado.</div>}
            </div>
        );
    }
    if (payment.status === "refunded" || payment.status === "partially_refunded") {
        return <div className="alert alert-info small mb-0"><i className="bi bi-arrow-counterclockwise me-1"></i>Valor devolvido ao cliente ({label}).</div>;
    }
    return <div className="alert alert-secondary small mb-0">Pagamento {payment.status === "cancelled" ? "cancelado" : payment.status}.</div>;
}

export default PaymentStatus;
