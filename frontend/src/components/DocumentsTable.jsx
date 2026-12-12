import { useState } from "react";
import { useLoader } from "../hooks/useLoader";
import { xhr, errorMessage } from "../services/api";
import { useNotification } from "../contexts/NotificationContext";
import { formatCurrency } from "../services/format";
import { DOC_TYPES, useOpenDocument } from "../services/documents";
import { Pager } from "./Pager";

/** Lista de documentos fiscais (loja ou admin) com filtros, totais e exportação CSV. */
export function DocumentsTable({ scope = "store", storeId }) {
    const { addNotification } = useNotification();
    const [type, setType] = useState("");
    const [from, setFrom] = useState("");
    const [to, setTo] = useState("");
    const [q, setQ] = useState("");
    const [page, setPage] = useState(1);
    const params = new URLSearchParams({ scope, page, ...(type ? { type } : {}), ...(from ? { from } : {}), ...(to ? { to } : {}), ...(q ? { q } : {}), ...(storeId ? { storeId } : {}) });
    const { data, loading } = useLoader(`/documents?${params}`);
    const { open, opening } = useOpenDocument();

    const exportCsv = async () => {
        try {
            const p = new URLSearchParams(params);
            p.delete("page");
            const res = await xhr.get(`/documents/export.csv?${p}`, { responseType: "blob", headers: { Accept: "text/csv" }, timeout: 60000 });
            const url = URL.createObjectURL(res.blob());
            const a = Object.assign(document.createElement("a"), { href: url, download: `documentos-${new Date().toISOString().slice(0, 10)}.csv` });
            a.click();
            setTimeout(() => URL.revokeObjectURL(url), 10000);
        } catch (e) {
            addNotification(errorMessage(e, "Não foi possível exportar."), "error");
        }
    };

    return (
        <div className="d-grid gap-3">
            <div className="row g-2">
                <div className="col-md-4"><div className="dz-section py-2"><small className="text-muted d-block">Faturado no período</small><strong className="fs-5">{formatCurrency(data?.sums?.sales || 0)}</strong></div></div>
                <div className="col-md-4"><div className="dz-section py-2"><small className="text-muted d-block">IVA liquidado</small><strong className="fs-5">{formatCurrency(data?.sums?.tax || 0)}</strong></div></div>
                <div className="col-md-4"><div className="dz-section py-2"><small className="text-muted d-block">Documentos</small><strong className="fs-5">{data?.total ?? "—"}</strong></div></div>
            </div>
            <div className="d-flex flex-wrap gap-2 align-items-end">
                <select className="form-select form-select-sm" style={{ maxWidth: 180 }} value={type} onChange={(e) => { setType(e.target.value); setPage(1); }} aria-label="Tipo">
                    <option value="">Todos os tipos</option>
                    {Object.entries(DOC_TYPES).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
                </select>
                <input type="date" className="form-control form-control-sm" style={{ maxWidth: 150 }} value={from} onChange={(e) => { setFrom(e.target.value); setPage(1); }} aria-label="De" />
                <input type="date" className="form-control form-control-sm" style={{ maxWidth: 150 }} value={to} onChange={(e) => { setTo(e.target.value); setPage(1); }} aria-label="Até" />
                <input className="form-control form-control-sm" style={{ maxWidth: 160 }} placeholder="Número…" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} aria-label="Número" />
                <button type="button" className="btn btn-sm btn-outline-secondary ms-auto" onClick={exportCsv}><i className="bi bi-filetype-csv me-1"></i>Exportar CSV</button>
            </div>
            <div className="table-responsive">
                <table className="table table-hover align-middle small mb-0">
                    <thead><tr><th>Data</th><th>Documento</th>{scope === "admin" && <th>Emitente</th>}<th>Cliente</th><th className="text-end">IVA</th><th className="text-end">Total</th><th>Pedido</th><th></th></tr></thead>
                    <tbody>
                        {loading && !data ? <tr><td colSpan={8} className="text-center py-4"><span className="spinner-border spinner-border-sm text-secondary" /></td></tr>
                            : !data?.documents?.length ? <tr><td colSpan={8} className="text-center text-muted py-4">Sem documentos.</td></tr>
                                : data.documents.map((d) => (
                                    <tr key={d.id} className={d.type === "NC" ? "table-danger" : undefined}>
                                        <td>{new Date(d.issuedAt).toLocaleDateString("pt-PT")}</td>
                                        <td><span className="fw-semibold">{DOC_TYPES[d.type]?.label}</span><div className="font-monospace text-muted">{d.fullNumber}</div></td>
                                        {scope === "admin" && <td>{d.issuer?.tradeName || d.issuer?.name}</td>}
                                        <td>{d.customer?.name}{d.customer?.nuit && <div className="text-muted">NUIT {d.customer.nuit}</div>}</td>
                                        <td className="text-end">{formatCurrency(d.taxTotal)}</td>
                                        <td className="text-end fw-semibold">{d.type === "NC" ? "−" : ""}{formatCurrency(d.total)}</td>
                                        <td>{d.orderId ? `#${d.orderId}` : "—"}</td>
                                        <td className="text-end"><button type="button" className="btn btn-sm btn-outline-secondary" disabled={opening === d.id} onClick={() => open(d)}><i className="bi bi-file-earmark-pdf"></i></button></td>
                                    </tr>
                                ))}
                    </tbody>
                </table>
            </div>
            {data?.pages > 1 && <Pager page={page} pages={data.pages} onPage={setPage} />}
        </div>
    );
}
