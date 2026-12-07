import { useState } from "react";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuthContext } from "../../contexts/AuthContext";
import { AddressForm } from "../../components/AddressForm";
import { EMPTY_ADDRESS, validateAddress, formatAddress } from "../../services/address";
import { formatPhone } from "../../services/format";
import { MapView } from "../../components/maps/MapView";

export function AccountAddresses() {
    const { user } = useAuthContext();
    const { data, loading, reload } = useLoader("/account/addresses");
    const { addNotification } = useNotification();
    const [editing, setEditing] = useState(null); // objeto do endereço ou null
    const [errors, setErrors] = useState({});
    const [busy, setBusy] = useState(false);

    const openNew = () => {
        setErrors({});
        setEditing({ ...EMPTY_ADDRESS, recipientName: user?.name || "", phone: user?.phone || "" });
    };

    const save = async () => {
        const e = validateAddress(editing);
        setErrors(e);
        if (Object.keys(e).length) return;
        setBusy(true);
        try {
            if (editing.id) await http.put(`/account/addresses/${editing.id}`, editing);
            else await http.post("/account/addresses", editing);
            addNotification("Endereço guardado", "success");
            setEditing(null);
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    const remove = async (a) => {
        if (!window.confirm(`Eliminar o endereço "${a.label}"?`)) return;
        try {
            await http.del(`/account/addresses/${a.id}`);
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        }
    };

    const makeDefault = async (a) => {
        await http.put(`/account/addresses/${a.id}`, { isDefault: true }).catch(() => {});
        reload();
    };

    const list = data || [];

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Endereços de entrega</h1><p>Guarde os seus endereços para finalizar compras mais depressa.</p></div>
                <button className="btn btn-dz px-4" onClick={openNew}><i className="bi bi-plus-lg me-1"></i>Novo endereço</button>
            </div>

            {loading && !data ? (
                <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>
            ) : list.length === 0 ? (
                <div className="dz-section dz-empty"><i className="bi bi-geo-alt"></i>Ainda não tem endereços guardados.<div className="mt-3"><button className="btn btn-dz px-4" onClick={openNew}>Adicionar endereço</button></div></div>
            ) : (
                <div className="row g-3">
                    {list.map((a) => (
                        <div className="col-md-6" key={a.id}>
                            <div className="dz-panel h-100 d-flex flex-column" style={a.isDefault ? { outline: "2px solid var(--dz-orange)" } : undefined}>
                                {a.lat && a.lng && <MapView markers={[{ position: [a.lat, a.lng], kind: "home" }]} size="sm" className="rounded-bottom-0" />}
                                <div className="dz-panel__body flex-grow-1">
                                    <div className="d-flex align-items-center gap-2 mb-2">
                                        <strong><i className={`bi ${a.label === "Trabalho" ? "bi-briefcase" : a.label === "Casa" ? "bi-house" : "bi-geo-alt"} me-1`}></i>{a.label}</strong>
                                        {a.isDefault && <span className="dz-chip py-0">Predefinido</span>}
                                    </div>
                                    <div className="small">{a.recipientName} · {formatPhone(a.phone)}</div>
                                    <div className="small text-muted">{formatAddress(a)}</div>
                                    {a.reference && <div className="small text-muted">Ref.: {a.reference}</div>}
                                    {!a.lat && <div className="small text-warning mt-1"><i className="bi bi-exclamation-triangle me-1"></i>Sem localização no mapa</div>}
                                </div>
                                <div className="d-flex gap-2 px-3 pb-3">
                                    <button className="btn btn-sm btn-outline-secondary" onClick={() => { setErrors({}); setEditing({ ...a }); }}><i className="bi bi-pencil me-1"></i>Editar</button>
                                    {!a.isDefault && <button className="btn btn-sm btn-light" onClick={() => makeDefault(a)}>Tornar predefinido</button>}
                                    <button className="btn btn-sm btn-link text-danger ms-auto" onClick={() => remove(a)} aria-label={`Eliminar ${a.label}`}><i className="bi bi-trash"></i></button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}

            <Modal show={!!editing} onHide={() => setEditing(null)} size="lg" centered scrollable>
                <Modal.Header closeButton><Modal.Title className="h5">{editing?.id ? "Editar endereço" : "Novo endereço"}</Modal.Title></Modal.Header>
                <Modal.Body>{editing && <AddressForm value={editing} onChange={setEditing} errors={errors} />}</Modal.Body>
                <Modal.Footer>
                    <button className="btn btn-light" onClick={() => setEditing(null)}>Cancelar</button>
                    <button className="btn btn-dz px-4" onClick={save} disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Guardar</button>
                </Modal.Footer>
            </Modal>
        </div>
    );
}

export default AccountAddresses;
