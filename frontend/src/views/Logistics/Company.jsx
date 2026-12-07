import { useState } from "react";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { ImageUploader } from "../../components/ImageUploader";
import { formatCurrency } from "../../services/format";

const TIERS = [["city", "Mesma cidade"], ["province", "Mesma província"], ["national", "Outra província"]];

function CompanyForm({ c, onSaved }) {
    const { addNotification } = useNotification();
    const [f, setF] = useState({ phone: c.phone || "", contactName: c.contactName || "", contactEmail: c.contactEmail || "", website: c.website || "", description: c.description || "", logoUrl: c.logoUrl || "", fleetSize: c.fleetSize || "" });
    const [busy, setBusy] = useState(false);
    const set = (k) => (e) => setF((x) => ({ ...x, [k]: e.target.value }));
    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            await http.put("/logistics/profile", { ...f, fleetSize: f.fleetSize ? Number(f.fleetSize) : null });
            addNotification("Perfil actualizado", "success");
            onSaved();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };
    return (
        <form className="dz-panel h-100" onSubmit={save}>
            <div className="dz-panel__head"><h2>Perfil público e contactos</h2></div>
            <div className="dz-panel__body row g-3">
                <div className="col-12" style={{ maxWidth: 140 }}><ImageUploader single folder="stores" value={f.logoUrl ? [f.logoUrl] : []} onChange={(u) => setF((x) => ({ ...x, logoUrl: u[0] || "" }))} /></div>
                {[["contactName", "Pessoa de contacto"], ["phone", "Telefone"], ["contactEmail", "E-mail"], ["website", "Website"], ["fleetSize", "Frota (nº de veículos)"]].map(([k, l]) => (
                    <div className="col-md-6" key={k}><label className="form-label small fw-semibold" htmlFor={`lp-${k}`}>{l}</label><input id={`lp-${k}`} className="form-control" value={f[k]} onChange={set(k)} /></div>
                ))}
                <div className="col-12"><label className="form-label small fw-semibold" htmlFor="lp-d">Descrição (aparece aos clientes no checkout)</label><input id="lp-d" className="form-control" value={f.description} onChange={set("description")} /></div>
            </div>
            <div className="text-end px-4 pb-4"><button className="btn btn-dz px-4" disabled={busy}>Guardar</button></div>
        </form>
    );
}

export function LogisticsCompany() {
    const { data, loading, reload } = useLoader("/logistics/summary");
    if (loading && !data) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    const c = data.carrier;
    return (
        <div>
            <div className="dz-page-head"><div><h1>Perfil e tarifas</h1><p>{c.legalName || c.name}{c.nuit ? ` · NUIT ${c.nuit}` : ""}</p></div></div>
            <div className="row g-3">
                <div className="col-lg-7"><CompanyForm key={c.updatedAt} c={c} onSaved={reload} /></div>
                <div className="col-lg-5">
                    <section className="dz-panel h-100">
                        <div className="dz-panel__head"><h2>Tarifas acordadas</h2></div>
                        <div className="dz-panel__body small d-grid gap-2">
                            {TIERS.map(([k, l]) => (
                                <div key={k} className="d-flex justify-content-between"><span className="text-muted">{l}</span>{c.rates?.[k] ? <strong>{formatCurrency(c.rates[k].fee)} · {c.rates[k].minDays}–{c.rates[k].maxDays} dias</strong> : <span className="text-muted">Não oferecido</span>}</div>
                            ))}
                            <hr />
                            <div><span className="text-muted">Cobertura:</span> {c.provinces?.length ? c.provinces.join(", ") : "Todo o país"}</div>
                            <div><span className="text-muted">Pagamento na entrega:</span> {c.cashOnDelivery ? "Sim" : "Não"}</div>
                            <div className="alert alert-light mb-0 mt-2"><i className="bi bi-info-circle me-1"></i>As tarifas e a cobertura fazem parte do contrato. Para as alterar, contacte a equipa de parcerias DUBANING.</div>
                        </div>
                    </section>
                </div>
            </div>
        </div>
    );
}

export default LogisticsCompany;
