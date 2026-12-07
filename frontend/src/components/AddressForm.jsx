import { useState } from "react";
import { PROVINCES, PROVINCE_CITIES, cityCoords } from "../constants/catalog";
import { LocationPicker } from "./maps/LocationPicker";

/** Formulário de endereço moçambicano (bairro, rua, ponto de referência) com pin no mapa. */
export function AddressForm({ value, onChange, errors = {}, showLabel = true, showDefault = true, compact = false }) {
    const [showMap, setShowMap] = useState(!!(value.lat && value.lng) || !compact);
    const set = (k) => (e) => onChange({ ...value, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
    const cities = PROVINCE_CITIES[value.province] || [];

    return (
        <div className="row g-3">
            {showLabel && (
                <div className="col-12">
                    <label className="form-label small fw-semibold">Guardar como</label>
                    <div className="d-flex gap-2 flex-wrap">
                        {["Casa", "Trabalho", "Outro"].map((l) => (
                            <button type="button" key={l} className={`dz-pill-btn ${value.label === l ? "active" : ""}`} onClick={() => onChange({ ...value, label: l })} aria-pressed={value.label === l}>
                                <i className={`bi ${l === "Casa" ? "bi-house" : l === "Trabalho" ? "bi-briefcase" : "bi-geo-alt"} me-1`}></i>{l}
                            </button>
                        ))}
                    </div>
                </div>
            )}
            <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="addr-name">Nome de quem recebe</label>
                <input id="addr-name" className={`form-control ${errors.recipientName ? "is-invalid" : ""}`} value={value.recipientName} onChange={set("recipientName")} autoComplete="name" />
                {errors.recipientName && <div className="invalid-feedback">{errors.recipientName}</div>}
            </div>
            <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="addr-phone">Telemóvel</label>
                <input id="addr-phone" type="tel" inputMode="numeric" className={`form-control ${errors.phone ? "is-invalid" : ""}`} value={value.phone} onChange={set("phone")} placeholder="84 123 4567" autoComplete="tel-national" />
                {errors.phone && <div className="invalid-feedback">{errors.phone}</div>}
            </div>
            <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="addr-province">Província</label>
                <select id="addr-province" className="form-select" value={value.province} onChange={(e) => onChange({ ...value, province: e.target.value, city: (PROVINCE_CITIES[e.target.value] || [""])[0], lat: null, lng: null })}>
                    {PROVINCES.map((p) => <option key={p}>{p}</option>)}
                </select>
            </div>
            <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="addr-city">Cidade / Distrito</label>
                <input id="addr-city" list="addr-cities" className={`form-control ${errors.city ? "is-invalid" : ""}`} value={value.city} onChange={set("city")} autoComplete="address-level2" />
                <datalist id="addr-cities">{cities.map((c) => <option key={c} value={c} />)}</datalist>
                {errors.city && <div className="invalid-feedback">{errors.city}</div>}
            </div>
            <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="addr-nb">Bairro</label>
                <input id="addr-nb" className={`form-control ${errors.neighborhood ? "is-invalid" : ""}`} value={value.neighborhood || ""} onChange={set("neighborhood")} placeholder="Ex.: Polana Caniço A" />
                {errors.neighborhood && <div className="invalid-feedback">{errors.neighborhood}</div>}
            </div>
            <div className="col-md-6">
                <label className="form-label small fw-semibold" htmlFor="addr-street">Rua / Avenida e nº de casa</label>
                <input id="addr-street" className="form-control" value={value.street || ""} onChange={set("street")} placeholder="Ex.: Rua da Resistência, Q. 12, casa 34" autoComplete="address-line1" />
            </div>
            <div className="col-12">
                <label className="form-label small fw-semibold" htmlFor="addr-ref">Ponto de referência</label>
                <input id="addr-ref" className="form-control" value={value.reference || ""} onChange={set("reference")} placeholder="Ex.: Perto da escola primária, portão verde" />
                <small className="text-muted">Ajuda o estafeta a encontrar a sua casa.</small>
            </div>
            <div className="col-12">
                {showMap ? (
                    <LocationPicker
                        value={value.lat && value.lng ? [value.lat, value.lng] : null}
                        fallbackCenter={cityCoords(value.city, value.province)}
                        onChange={([lat, lng]) => onChange({ ...value, lat, lng })}
                        height={compact ? 220 : 260}
                    />
                ) : (
                    <button type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setShowMap(true)}>
                        <i className="bi bi-geo-alt me-1"></i>Marcar localização no mapa (recomendado)
                    </button>
                )}
            </div>
            {showDefault && (
                <div className="col-12">
                    <div className="form-check">
                        <input className="form-check-input" type="checkbox" id="addr-default" checked={!!value.isDefault} onChange={set("isDefault")} />
                        <label className="form-check-label small" htmlFor="addr-default">Usar como endereço predefinido</label>
                    </div>
                </div>
            )}
        </div>
    );
}

export default AddressForm;
