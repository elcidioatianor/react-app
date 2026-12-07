import { useEffect } from "react";
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from "react-leaflet";
import { MOZ_CENTER } from "../../constants/catalog";
import { pinIcon } from "./icons";

function FitBounds({ points }) {
    const map = useMap();
    const key = JSON.stringify(points);
    useEffect(() => {
        const valid = points.filter(Boolean);
        if (valid.length === 1) map.setView(valid[0], 14);
        else if (valid.length > 1) map.fitBounds(valid, { padding: [40, 40], maxZoom: 15 });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, map]);
    return null;
}

/**
 * Mapa OpenStreetMap.
 * markers: [{ position:[lat,lng], kind:'store'|'home'|'rider'|'pickup', label, onClick? }]
 * route: [[lat,lng], ...] — linha tracejada (rota aproximada)
 */
export function MapView({ markers = [], route, className = "", size = "", zoom = 6, center }) {
    const valid = markers.filter((m) => m.position && m.position[0] != null && m.position[1] != null);
    const pts = valid.map((m) => m.position);
    return (
        <MapContainer
            center={center || pts[0] || MOZ_CENTER}
            zoom={pts.length ? 13 : zoom}
            scrollWheelZoom={false}
            className={`dz-map ${size ? `dz-map--${size}` : ""} ${className}`}
        >
            <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
            />
            {route && route.filter(Boolean).length > 1 && (
                <Polyline positions={route.filter(Boolean)} pathOptions={{ color: "#EA580C", weight: 4, dashArray: "8 8", opacity: 0.8 }} />
            )}
            {valid.map((m, i) => (
                <Marker key={i} position={m.position} icon={pinIcon(m.kind)} eventHandlers={m.onClick ? { click: m.onClick } : undefined}>
                    {m.label && <Popup>{m.label}</Popup>}
                </Marker>
            ))}
            <FitBounds points={pts} />
        </MapContainer>
    );
}

export default MapView;
