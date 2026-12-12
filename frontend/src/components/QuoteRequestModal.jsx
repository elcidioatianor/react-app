import { useEffect, useState } from "react";
import { Modal } from "react-bootstrap";
import { useNavigate } from "react-router-dom";
import { http, errorMessage } from "../services/api";
import { useNotification } from "../contexts/NotificationContext";
import { PROVINCES } from "../constants/catalog";
import { formatCurrency } from "../services/format";
import { PhoneVerifyModal } from "./PhoneVerifyModal";

/** Pedido de cotação (RFQ) para um produto: quantidade, prazo, destino e dados da empresa. */
export function QuoteRequestModal({ show, onHide, product, minQuantity = 10 }) {
    const { addNotification } = useNotification();
    const navigate = useNavigate();
    const [form, setForm] = useState({ quantity: minQuantity, notes: "", message: "", neededBy: "", deliveryProvince: "", deliveryCity: "" });
    const [company, setCompany] = useState(false);
    const [billing, setBilling] = useState({ name: "", nuit: "" });
    const [busy, setBusy] = useState(false);
    const [verify, setVerify] = useState(false);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

    useEffect(() => {
        if (!show) return;
        http.get("/documents/billing").then((r) => { if (r?.billing) { setBilling(r.billing); setCompany(true); } }).catch(() => {});
    }, [show]);

    const submit = async (ev) => {
        ev?.preventDefault();
        const nuit = (billing.nuit || "").replace(/\D/g, "");
        if (company && (!billing.name.trim() || nuit.length !== 9)) return addNotification("Indique o nome da empresa e um NUIT com 9 dígitos.", "warning");
        setBusy(true);
        try {
            const r = await http.post("/quotes", {
                storeId: product.storeId,
                items: [{ productId: product.id, quantity: Number(form.quantity) || 1, notes: form.notes }],
                message: form.message, neededBy: form.neededBy || undefined,
                deliveryProvince: form.deliveryProvince, deliveryCity: form.deliveryCity,
                billing: company ? { ...billing, nuit } : undefined,
            });
            addNotification("Pedido de cotação enviado. A loja vai responder com uma proposta formal.", "success");
            onHide();
            navigate(`/account/quotes/${r.quote.id}`);
        } catch (e) {
            if (e.code === "PHONE_UNVERIFIED" || e.response?.code === "PHONE_UNVERIFIED") { setVerify(true); return; }
            addNotification(errorMessage(e), "error");
        } finally {
            setBusy(false);
        }
    };

    const unit = Math.max(0, (product?.price || 0) - (product?.discount || 0));
    return (
        <>
            <Modal show={show && !verify} onHide={onHide} centered>
                <form onSubmit={submit} noValidate>
                    <Modal.Header closeButton><Modal.Title className="h5"><i className="bi bi-file-earmark-text me-2"></i>Pedir cotação</Modal.Title></Modal.Header>
                    <Modal.Body className="d-grid gap-3">
                        <div className="small text-muted">
                            <strong className="text-body">{product?.name}</strong> · preço de catálogo {formatCurrency(unit)}/un.<br />
                            Para compras em quantidade ou em nome de empresa. A loja responde com uma cotação formal (PDF) com preço, portes e validade.
                        </div>
                        <div className="row g-2">
                            <div className="col-5">
                                <label className="form-label small fw-semibold" htmlFor="rfq-qty">Quantidade</label>
                                <input id="rfq-qty" type="number" min="1" className="form-control" value={form.quantity} onChange={set("quantity")} required />
                            </div>
                            <div className="col-7">
                                <label className="form-label small fw-semibold" htmlFor="rfq-date">Precisa até (opcional)</label>
                                <input id="rfq-date" type="date" className="form-control" min={new Date().toISOString().slice(0, 10)} value={form.neededBy} onChange={set("neededBy")} />
                            </div>
                        </div>
                        <div>
                            <label className="form-label small fw-semibold" htmlFor="rfq-notes">Especificações (cor, tamanho, modelo…)</label>
                            <input id="rfq-notes" className="form-control" maxLength={200} value={form.notes} onChange={set("notes")} />
                        </div>
                        <div className="row g-2">
                            <div className="col-6">
                                <label className="form-label small fw-semibold" htmlFor="rfq-prov">Entrega: província</label>
                                <select id="rfq-prov" className="form-select" value={form.deliveryProvince} onChange={set("deliveryProvince")}>
                                    <option value="">—</option>
                                    {PROVINCES.map((p) => <option key={p}>{p}</option>)}
                                </select>
                            </div>
                            <div className="col-6">
                                <label className="form-label small fw-semibold" htmlFor="rfq-city">Cidade</label>
                                <input id="rfq-city" className="form-control" value={form.deliveryCity} onChange={set("deliveryCity")} />
                            </div>
                        </div>
                        <div>
                            <label className="form-label small fw-semibold" htmlFor="rfq-msg">Mensagem para a loja</label>
                            <textarea id="rfq-msg" className="form-control" rows={3} maxLength={2000} placeholder="Ex.: precisamos de fatura com NUIT e entrega no armazém." value={form.message} onChange={set("message")} />
                        </div>
                        <div>
                            <div className="form-check">
                                <input className="form-check-input" type="checkbox" id="rfq-company" checked={company} onChange={(e) => setCompany(e.target.checked)} />
                                <label className="form-check-label small" htmlFor="rfq-company">Cotação em nome de empresa (NUIT)</label>
                            </div>
                            {company && (
                                <div className="row g-2 mt-1">
                                    <div className="col-7"><input className="form-control form-control-sm" placeholder="Nome da empresa" value={billing.name} onChange={(e) => setBilling((b) => ({ ...b, name: e.target.value }))} aria-label="Nome da empresa" /></div>
                                    <div className="col-5"><input className="form-control form-control-sm" placeholder="NUIT" inputMode="numeric" value={billing.nuit} onChange={(e) => setBilling((b) => ({ ...b, nuit: e.target.value }))} aria-label="NUIT" /></div>
                                </div>
                            )}
                        </div>
                    </Modal.Body>
                    <Modal.Footer>
                        <button type="button" className="btn btn-light" onClick={onHide}>Cancelar</button>
                        <button type="submit" className="btn btn-dz px-4" disabled={busy}>{busy ? <span className="spinner-border spinner-border-sm" /> : "Enviar pedido"}</button>
                    </Modal.Footer>
                </form>
            </Modal>
            <PhoneVerifyModal show={verify} onHide={() => setVerify(false)} onVerified={() => { setVerify(false); submit(); }} />
        </>
    );
}
