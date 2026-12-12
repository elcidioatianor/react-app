import { DocumentsTable } from "../../components/DocumentsTable";

/** Todos os documentos emitidos na plataforma (auditoria / contabilidade). */
export function AdminDocuments() {
    return (
        <div className="dz-panel">
            <div className="dz-panel__head"><h2><i className="bi bi-files me-2"></i>Documentos fiscais</h2></div>
            <div className="dz-panel__body"><DocumentsTable scope="admin" /></div>
        </div>
    );
}

export default AdminDocuments;
