import { DocumentsTable } from "../../components/DocumentsTable";
import { Link } from "react-router-dom";

/** Documentos fiscais emitidos em nome da loja (cotações, pró-formas, faturas-recibo, recibos, notas de crédito). */
export function Documents() {
    return (
        <div className="dz-panel">
            <div className="dz-panel__head d-flex flex-wrap align-items-center gap-2">
                <h2 className="mb-0 flex-grow-1"><i className="bi bi-file-earmark-text me-2"></i>Documentos fiscais</h2>
                <Link to="/seller/settings#fiscal" className="btn btn-sm btn-light"><i className="bi bi-gear me-1"></i>Dados fiscais</Link>
            </div>
            <div className="dz-panel__body">
                <p className="small text-muted">Emitidos automaticamente pela DUBANING em nome da sua loja, com numeração sequencial por série e ano. Para corrigir um documento emite-se uma nota de crédito (os documentos não se editam). Entregue a exportação CSV ao seu contabilista.</p>
                <DocumentsTable scope="store" />
            </div>
        </div>
    );
}

export default Documents;
