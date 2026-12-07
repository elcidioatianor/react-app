import L from "leaflet";

// Ícones em HTML (evita os ficheiros PNG por defeito do Leaflet, que quebram com o bundler)
const ICONS = {
    store: "bi-shop",
    home: "bi-house-door-fill",
    rider: "bi-bicycle",
    pickup: "bi-box-seam",
};
const iconCache = {};
export function pinIcon(kind = "store") {
    if (!iconCache[kind]) {
        iconCache[kind] = L.divIcon({
            className: `dz-pin dz-pin--${kind}`,
            html: `<div><i class="bi ${ICONS[kind] || "bi-geo-alt-fill"}"></i></div>`,
            iconSize: [34, 34],
            iconAnchor: kind === "rider" ? [17, 17] : [17, 34],
            popupAnchor: [0, -30],
        });
    }
    return iconCache[kind];
}
