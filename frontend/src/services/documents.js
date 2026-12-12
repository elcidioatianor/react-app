import { useState } from "react";
import { errorMessage } from "./api";
import { openPrivateFile } from "./privateFile";
import { useNotification } from "../contexts/NotificationContext";

export const DOC_TYPES = {
    QT: { label: "Cotação", icon: "bi-file-earmark-text", tone: "slate" },
    PF: { label: "Pró-forma", icon: "bi-file-earmark-ruled", tone: "blue" },
    FT: { label: "Fatura", icon: "bi-receipt", tone: "green" },
    FR: { label: "Fatura-recibo", icon: "bi-receipt-cutoff", tone: "green" },
    RC: { label: "Recibo", icon: "bi-receipt", tone: "green" },
    NC: { label: "Nota de crédito", icon: "bi-arrow-counterclockwise", tone: "red" },
};

/** Abre o PDF de um documento (descarregado com a sessão). */
export function useOpenDocument() {
    const { addNotification } = useNotification();
    const [opening, setOpening] = useState(null);
    const open = async (doc) => {
        setOpening(doc.id);
        try {
            await openPrivateFile(`/documents/${doc.id}/pdf`);
        } catch (e) {
            addNotification(errorMessage(e, "Não foi possível abrir o PDF."), "error");
        } finally {
            setOpening(null);
        }
    };
    return { open, opening };
}
