import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Marker, useMap, useMapEvents } from "react-leaflet";
import { pinIcon } from "./icons";
import { MOZ_CENTER } from "../../constants/catalog";

function ClickHandler({ onPick }) {
    useMapEvents({ click: (e) => onPick([e.latlng.lat, e.latlng.lng]) });
    return null;
}

function Recenter({ center, zoom }) {
    const map = useMap();
    const key = center ? center.join(",") : "";
    useEffect(() => {
        if (center) map.setView(center, zoom);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key]);
    return null;
}

/**
 * Escolha de localização no mapa: toque no mapa, arraste o pin ou use o GPS.
 * value: [lat,lng] | null ; fallbackCenter: centro da cidade escolhida
 */
export function LocationPicker({ value, onChange, fallbackCenter, kind = "home", height = 260 }) {
    const [locating, setLocating] = useState(false);
    const [error, setError] = useState("");
    const center = value || fallbackCenter || MOZ_CENTER;

    const useGps = () => {
        if (!navigator.geolocation) return setError("O seu navegador não suporta localização.");
        setLocating(true);
        setError("");
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                onChange([pos.coords.latitude, pos.coords.longitude]);
                setLocating(false);
            },
            () => {
                setError("Não foi possível obter a localização. Toque no mapa para marcar.");
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 10000 }
        );
    };

    return (
        <div>
            <div className="d-flex justify-content-between align-items-center mb-2 gap-2">
                <small className="text-muted"><i className="bi bi-hand-index me-1"></i>Toque no mapa ou arraste o pin para marcar o local exacto</small>
                <button type="button" className="btn btn-sm btn-outline-secondary flex-shrink-0" onClick={useGps} disabled={locating}>
                    {locating ? <span className="spinner-border spinner-border-sm me-1" /> : <i className="bi bi-crosshair me-1"></i>}
                    Usar GPS
                </button>
            </div>
            <MapContainer center={center} zoom={value ? 16 : fallbackCenter ? 13 : 5} className="dz-map" style={{ height }} scrollWheelZoom={false}>
                <TileLayer attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>' url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png" />
                <ClickHandler onPick={onChange} />
                <Recenter center={value || fallbackCenter} zoom={value ? 16 : 13} />
                {value && (
                    <Marker
                        position={value}
                        icon={pinIcon(kind)}
                        draggable
                        eventHandlers={{ dragend: (e) => { const p = e.target.getLatLng(); onChange([p.lat, p.lng]); } }}
                    />
                )}
            </MapContainer>
            {error && <small className="text-danger d-block mt-1">{error}</small>}
            {value && <small className="text-success d-block mt-1"><i className="bi bi-check-circle me-1"></i>Localização marcada ({value[0].toFixed(5)}, {value[1].toFixed(5)})</small>}
        </div>
    );
}

export default LocationPicker;
