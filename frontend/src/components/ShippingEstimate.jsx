import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { http } from "../services/api";
import { formatCurrency } from "../services/format";
import { CARRIER_TYPES } from "../constants/orders";
import { PROVINCES } from "../constants/catalog";

/** Estimativa de portes na página de produto, para a província escolhida pelo comprador. */
export function ShippingEstimate({ productId, store }) {
    const [province, setProvince] = useState(() => localStorage.getItem("dz:province") || store.province || "Maputo Cidade");
    const [options, setOptions] = useState(null);

    useEffect(() => {
        let alive = true;
        const city = province === store.province ? store.city : undefined;
        http.post("/shipping/quote", { items: [{ id: productId }], province, city })
            .then((res) => alive && setOptions(res[0]?.options || []))
            .catch(() => alive && setOptions([]));
        return () => { alive = false; };
    }, [productId, province, store.province, store.city]);

    const change = (p) => {
        localStorage.setItem("dz:province", p);
        setProvince(p);
    };

    return (
        <div className="border rounded-3 p-3 h-100">
            <div className="fw-bold mb-2 d-flex align-items-center gap-2 flex-wrap">
                <i className="bi bi-truck text-success"></i>Entrega para
                <select className="form-select form-select-sm w-auto" value={province} onChange={(e) => change(e.target.value)} aria-label="Província de entrega">
                    {PROVINCES.map((p) => <option key={p}>{p}</option>)}
                </select>
            </div>
            {options === null ? (
                <span className="spinner-border spinner-border-sm text-secondary" />
            ) : options.length === 0 ? (
                <div className="text-muted">Sem entregas para esta província. <Link to="/shipping">Saber mais</Link></div>
            ) : (
                <ul className="list-unstyled mb-0 d-grid gap-1">
                    {options.slice(0, 3).map((o) => (
                        <li key={o.carrierId} className="d-flex justify-content-between gap-2">
                            <span className="text-muted text-truncate"><i className={`bi ${CARRIER_TYPES[o.type]?.icon} me-1`}></i>{o.type === "pickup" ? `Recolha · ${o.city}` : o.name} · {o.eta}</span>
                            <strong className="text-nowrap">{formatCurrency(o.fee)}</strong>
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

export default ShippingEstimate;
