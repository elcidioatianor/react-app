import { useState } from "react";
import { useLoader } from "../hooks/useLoader";
import { http, errorMessage } from "../services/api";
import { useNotification } from "../contexts/NotificationContext";
import { formatCurrency } from "../services/format";
import { DOC_TYPES, useOpenDocument } from "../services/documents";

export function DocRow({ doc, onOpen, opening }) {
    const t = DOC_TYPES[doc.type] || DOC_TYPES.FT;
    return (
        <div className="d-flex align-items-center gap-2 py-2 border-bottom">
            <i className={`bi ${t.icon} fs-5 text-muted`}></i>
            <div className="flex-grow-1 min-w-0">
                <div className="small fw-semibold">{t.label} <span className="font-monospace text-muted">{doc.fullNumber}</span></div>
                <small className="text-muted">{new Date(doc.issuedAt).toLocaleDateString("pt-PT")} · {formatCurrency(doc.total)}{doc.taxTotal > 0 ? ` (IVA ${formatCurrency(doc.taxTotal)})` : ""}</small>
            </div>
            <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => onOpen(doc)} disabled={opening === doc.id}>
                {opening === doc.id ? <span className="spinner-border spinner-border-sm" /> : <><i className="bi bi-file-earmark-pdf me-1"></i>PDF</>}
            </button>
        </div>
    );
}

/** Documentos de um pedido (cotação, pró-forma, fatura-recibo, nota de crédito). */
export function OrderDocuments({ orderId }) {
    const { data, loading, reload } = useLoader(`/documents/order/${orderId}`);
    const { open, opening } = useOpenDocument();
    const { addNotification } = useNotification();
    const [busy, setBusy] = useState(false);

    const proforma = async () => {
        setBusy(true);
        try {
            const r = await http.post(`/documents/order/${orderId}/proforma`, {});
            reload();
            open(r.document);
        } catch (e) {
            addNotification(errorMessage(e), "error");
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="dz-panel">
            <div className="dz-panel__head"><h2><i className="bi bi-files me-2"></i>Documentos</h2></div>
            <div className="dz-panel__body">
                {loading && !data ? <div className="text-center py-2"><span className="spinner-border spinner-border-sm text-secondary" /></div> : (
                    <>
                        {data?.documents?.length ? data.documents.map((d) => <DocRow key={d.id} doc={d} onOpen={open} opening={opening} />)
                            : <p className="small text-muted mb-2">A fatura-recibo é emitida automaticamente quando o pagamento é confirmado.</p>}
                        {data?.canProforma && (
                            <button type="button" className="btn btn-sm btn-outline-secondary mt-2" disabled={busy} onClick={proforma}>
                                <i className="bi bi-file-earmark-ruled me-1"></i>Fatura pró-forma (para aprovação interna)
                            </button>
                        )}
                        {data && !data.storeCanInvoice && <small className="text-muted d-block mt-2">Esta loja ainda não tem NUIT registado: emite recibo em vez de fatura.</small>}
                    </>
                )}
            </div>
        </section>
    );
}
