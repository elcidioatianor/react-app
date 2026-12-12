import { Link, useParams } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { formatCurrency } from "../../services/format";

/** Verificação pública de um documento (destino do QR impresso no PDF). */
export function VerifyDocument() {
    const { code } = useParams();
    const { data, loading, error } = useLoader(`/documents/verify/${encodeURIComponent(code)}`);
    const d = data?.document;
    const ok = data?.valid && !d?.cancelled;

    return (
        <div className="container py-5" style={{ maxWidth: 560 }}>
            <div className="dz-section p-4 text-center">
                {loading ? <span className="spinner-border text-secondary" /> : error || !d ? (
                    <>
                        <i className="bi bi-x-octagon fs-1 text-danger"></i>
                        <h1 className="h5 fw-bold mt-2">Documento não encontrado</h1>
                        <p className="text-muted small">O código <span className="font-monospace">{code}</span> não corresponde a nenhum documento emitido na DUBANING. Pode ser falso.</p>
                    </>
                ) : (
                    <>
                        <i className={`bi ${ok ? "bi-patch-check-fill text-success" : "bi-exclamation-triangle-fill text-warning"} fs-1`}></i>
                        <h1 className="h5 fw-bold mt-2">{!data.valid ? "Documento alterado" : d.cancelled ? "Documento anulado" : data.kind === "legal" ? "Assinatura válida" : "Documento autêntico"}</h1>
                        <p className="text-muted small">
                            {!data.valid ? "Os dados deste documento não coincidem com o registo original. Não o aceite." : d.cancelled ? "Este documento foi anulado por uma nota de crédito." : data.kind === "legal" ? "Aceite através da DUBANING; o texto não foi alterado desde a assinatura." : data.kind === "payout" ? "Levantamento pago pela DUBANING." : "Emitido através da DUBANING e sem alterações desde a emissão."}
                        </p>
                        {data.rows ? (
                            <table className="table table-sm text-start small mb-0">
                                <tbody>
                                    <tr><th>Tipo</th><td>{d.typeLabel}</td></tr>
                                    <tr><th>{data.kind === "payout" ? "Referência" : "Documento"}</th><td className={data.kind === "payout" ? "font-monospace" : ""}>{d.fullNumber}</td></tr>
                                    <tr><th>{data.kind === "payout" ? "Pago em" : "Assinado em"}</th><td>{new Date(d.issuedAt).toLocaleString("pt-PT")}</td></tr>
                                    {d.total != null && <tr><th>Valor</th><td>{formatCurrency(d.total)}</td></tr>}
                                    {data.rows.map(([k, v]) => <tr key={k}><th>{k}</th><td>{v}</td></tr>)}
                                </tbody>
                            </table>
                        ) : (
                        <table className="table table-sm text-start small mb-0">
                            <tbody>
                                <tr><th>Tipo</th><td>{d.typeLabel}</td></tr>
                                <tr><th>Número</th><td className="font-monospace">{d.fullNumber}</td></tr>
                                <tr><th>Data</th><td>{new Date(d.issuedAt).toLocaleString("pt-PT")}</td></tr>
                                <tr><th>Emitente</th><td>{d.issuer?.name}{d.issuer?.nuit ? ` · NUIT ${d.issuer.nuit}` : ""}</td></tr>
                                <tr><th>Cliente</th><td>{d.customerHasNuit ? "Empresa (NUIT no documento)" : "Consumidor final"}</td></tr>
                                <tr><th>Total</th><td>{formatCurrency(d.total)}{d.taxTotal > 0 ? ` (IVA ${formatCurrency(d.taxTotal)})` : ""}</td></tr>
                                <tr><th>Controlo</th><td className="font-monospace">{d.hashShort}</td></tr>
                            </tbody>
                        </table>
                        )}
                    </>
                )}
                <Link to="/" className="btn btn-dz-outline btn-sm mt-3">Ir para a DUBANING</Link>
            </div>
        </div>
    );
}

export default VerifyDocument;
