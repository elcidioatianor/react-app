import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { MapView } from "../../components/maps/MapView";
import { useApi } from "../../hooks/useApi";
import { PLACEHOLDER_IMG, PROVINCES } from "../../constants/catalog";

export function Stores() {
    const api = useApi();
    const [stores, setStores] = useState([]);
    const [loading, setLoading] = useState(true);
    const [province, setProvince] = useState("");
    const [view, setView] = useState("grid");
    const navigate = useNavigate();

    useEffect(() => {
        setLoading(true);
        const params = new URLSearchParams({ limit: 50 });
        if (province) params.set("province", province);
        api.get(`/stores?${params}`).then((res) => setStores(res?.data || [])).catch(() => setStores([])).finally(() => setLoading(false));
    }, [province]);

    return (
        <div className="container py-3">
            <div className="dz-section mb-3 d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div>
                    <h1 className="h4 fw-bold mb-0">Lojas na DUBANING</h1>
                    <small className="text-muted">Vendedores de todo o Moçambique</small>
                </div>
                <div className="d-flex gap-2 align-items-center">
                    <select className="form-select form-select-sm" style={{ width: "auto" }} value={province} onChange={(e) => setProvince(e.target.value)} aria-label="Província">
                        <option value="">Todas as províncias</option>
                        {PROVINCES.map((p) => <option key={p}>{p}</option>)}
                    </select>
                    <div className="btn-group btn-group-sm" role="group" aria-label="Vista">
                        <button type="button" className={`btn ${view === "grid" ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setView("grid")} aria-pressed={view === "grid"}><i className="bi bi-grid me-1"></i>Lista</button>
                        <button type="button" className={`btn ${view === "map" ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => setView("map")} aria-pressed={view === "map"}><i className="bi bi-map me-1"></i>Mapa</button>
                    </div>
                </div>
            </div>
            {loading ? (
                <div className="dz-skeleton" style={{ height: 200 }} />
            ) : stores.length === 0 ? (
                <div className="dz-section text-center text-muted py-5">Ainda não há lojas nesta província. <Link to="/sell">Seja o primeiro!</Link></div>
            ) : view === "map" ? (
                <div className="dz-section p-2">
                    <MapView
                        size="lg"
                        markers={stores.filter((s) => s.lat && s.lng).map((s) => ({
                            position: [s.lat, s.lng],
                            kind: "store",
                            label: `${s.name} — ${s.city}`,
                            onClick: () => navigate(`/store/${s.id}`),
                        }))}
                    />
                    <small className="text-muted d-block mt-2 px-1">Toque numa loja para abrir a página dela.</small>
                </div>
            ) : (
                <div className="row row-cols-2 row-cols-md-3 row-cols-lg-4 g-3">
                    {stores.map((s) => (
                        <div className="col" key={s.id}>
                            <Link to={`/store/${s.id}`} className="dz-store-card">
                                <img src={s.logoUrl || PLACEHOLDER_IMG} alt="" className="dz-avatar" onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMG)} />
                                <strong className="text-truncate w-100">{s.name}</strong>
                                {s.verified && <span className="dz-tag dz-tag--verified"><i className="bi bi-patch-check-fill"></i> Verificada</span>}
                                <small className="text-muted">{s.category}</small>
                                <small className="text-muted"><i className="bi bi-geo-alt"></i> {s.city}, {s.province}</small>
                                <small>
                                    {s.rating ? <span className="dz-rating"><i className="bi bi-star-fill"></i> {s.rating.toFixed(1)}</span> : <span className="text-muted">Sem avaliações</span>}
                                    <span className="text-muted"> · {s.productCount} produtos</span>
                                </small>
                            </Link>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

export default Stores;
