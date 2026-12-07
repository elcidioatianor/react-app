import { useState } from "react";
import { Link } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { LocationPicker } from "../../components/maps/LocationPicker";
import { ImageUploader } from "../../components/ImageUploader";
import { CATEGORIES, PROVINCES, PROVINCE_CITIES, cityCoords } from "../../constants/catalog";

function SettingsForm({ store, onSaved }) {
    const { addNotification } = useNotification();
    const [form, setForm] = useState({
        name: store.name || "", description: store.description || "", category: store.category || "",
        logoUrl: store.logoUrl || "", phone: store.phone || "", province: store.province || "Maputo Cidade",
        city: store.city || "", address: store.address || "", lat: store.lat, lng: store.lng,
    });
    const [busy, setBusy] = useState(false);
    const set = (e) => setForm((f) => ({ ...f, [e.target.name]: e.target.value }));

    const save = async (e) => {
        e.preventDefault();
        if (form.name.trim().length < 2 || !form.city) return addNotification("Indique o nome e a cidade da loja.", "warning");
        setBusy(true);
        try {
            await http.put("/stores", form);
            addNotification("Definições guardadas", "success");
            onSaved();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };

    return (
        <form onSubmit={save} className="row g-3">
            <div className="col-lg-7 d-grid gap-3 align-content-start">
                <section className="dz-panel">
                    <div className="dz-panel__head"><h2>Perfil da loja</h2><Link to={`/store/${store.id}`} className="small" target="_blank">Ver página pública <i className="bi bi-box-arrow-up-right"></i></Link></div>
                    <div className="dz-panel__body row g-3">
                        <div className="col-md-6">
                            <label className="form-label small fw-semibold" htmlFor="s-name">Nome da loja</label>
                            <input id="s-name" name="name" className="form-control" value={form.name} onChange={set} required />
                        </div>
                        <div className="col-md-6">
                            <label className="form-label small fw-semibold" htmlFor="s-cat">Categoria principal</label>
                            <select id="s-cat" name="category" className="form-select" value={form.category} onChange={set}>
                                {!CATEGORIES.some((c) => c.name === form.category) && form.category && <option>{form.category}</option>}
                                {CATEGORIES.map((c) => <option key={c.slug} value={c.name}>{c.name}</option>)}
                            </select>
                        </div>
                        <div className="col-12">
                            <label className="form-label small fw-semibold" htmlFor="s-desc">Descrição</label>
                            <textarea id="s-desc" name="description" rows={3} className="form-control" value={form.description} onChange={set} placeholder="O que vende, horário, garantias…" />
                        </div>
                        <div className="col-md-6">
                            <div className="form-label small fw-semibold">Logótipo</div>
                            <div style={{ maxWidth: 140 }}>
                                <ImageUploader single folder="stores" value={form.logoUrl ? [form.logoUrl] : []} onChange={(urls) => setForm((f) => ({ ...f, logoUrl: urls[0] || "" }))} />
                            </div>
                        </div>
                        <div className="col-md-6">
                            <label className="form-label small fw-semibold" htmlFor="s-phone">Telefone da loja</label>
                            <input id="s-phone" name="phone" type="tel" className="form-control" value={form.phone} onChange={set} placeholder="84 123 4567" />
                            <small className="text-muted">Visível aos estafetas para a recolha.</small>
                        </div>
                    </div>
                </section>
            </div>

            <div className="col-lg-5 d-grid gap-3 align-content-start">
                <section className="dz-panel">
                    <div className="dz-panel__head"><h2><i className="bi bi-geo-alt me-2"></i>Localização de recolha</h2></div>
                    <div className="dz-panel__body row g-3">
                        <div className="col-6">
                            <label className="form-label small fw-semibold" htmlFor="s-prov">Província</label>
                            <select id="s-prov" name="province" className="form-select" value={form.province} onChange={(e) => setForm((f) => ({ ...f, province: e.target.value, city: (PROVINCE_CITIES[e.target.value] || [""])[0] }))}>
                                {PROVINCES.map((p) => <option key={p}>{p}</option>)}
                            </select>
                        </div>
                        <div className="col-6">
                            <label className="form-label small fw-semibold" htmlFor="s-city">Cidade</label>
                            <input id="s-city" name="city" list="s-cities" className="form-control" value={form.city} onChange={set} />
                            <datalist id="s-cities">{(PROVINCE_CITIES[form.province] || []).map((c) => <option key={c} value={c} />)}</datalist>
                        </div>
                        <div className="col-12">
                            <label className="form-label small fw-semibold" htmlFor="s-addr">Endereço</label>
                            <input id="s-addr" name="address" className="form-control" value={form.address} onChange={set} placeholder="Rua, nº, bairro" />
                        </div>
                        <div className="col-12">
                            <LocationPicker kind="store" value={form.lat && form.lng ? [form.lat, form.lng] : null} fallbackCenter={cityCoords(form.city, form.province)} onChange={([lat, lng]) => setForm((f) => ({ ...f, lat, lng }))} />
                            <small className="text-muted d-block mt-1">Os portes são calculados a partir da cidade da loja. O pin ajuda o estafeta a encontrar-vos.</small>
                        </div>
                    </div>
                </section>
                <button className="btn btn-dz btn-lg" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Guardar definições</button>
            </div>
        </form>
    );
}

export function Settings() {
    const { data: store, loading, error, reload } = useLoader("/stores/my-store");
    return (
        <div>
            <div className="dz-page-head"><div><h1>Definições da loja</h1><p>Perfil público, contactos e local de recolha.</p></div></div>
            {loading && !store ? (
                <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>
            ) : error ? (
                <div className="dz-section dz-empty"><i className="bi bi-shop"></i>Ainda não tem loja.<div className="mt-3"><Link to="/seller/onboarding" className="btn btn-dz px-4">Criar loja</Link></div></div>
            ) : (
                <SettingsForm key={store.id + (store.updatedAt || "")} store={store} onSaved={reload} />
            )}
        </div>
    );
}

export default Settings;
