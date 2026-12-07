import { useState } from "react";
import { Link } from "react-router-dom";
import { useAdminList } from "./useAdminList";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { Pager } from "../../components/Pager";
import { formatCurrency } from "../../services/format";
import { PLACEHOLDER_IMG } from "../../constants/catalog";

export function AdminProducts() {
    const { data, loading, reload, params, setParam } = useAdminList("/admin/products");
    const { addNotification } = useNotification();
    const [q, setQ] = useState(params.get("q") || "");

    const toggle = async (p) => {
        const reason = p.isActive ? window.prompt(`Motivo para ocultar "${p.name}" (é enviado ao vendedor):`, "Conteúdo não cumpre as regras da plataforma") : "";
        if (p.isActive && reason === null) return;
        try {
            await http.patch(`/admin/products/${p.id}`, { isActive: !p.isActive, reason });
            addNotification(p.isActive ? "Produto ocultado" : "Produto visível", "success");
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        }
    };

    return (
        <div>
            <div className="dz-page-head"><div><h1>Produtos</h1><p>Moderação do catálogo.</p></div></div>
            <div className="dz-panel overflow-hidden">
                <div className="dz-panel__head">
                    <form className="d-flex gap-2" onSubmit={(e) => { e.preventDefault(); setParam("q", q.trim()); }}>
                        <input type="search" className="form-control form-control-sm" placeholder="Nome do produto" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar produtos" />
                        <button className="btn btn-sm btn-outline-secondary"><i className="bi bi-search"></i></button>
                    </form>
                    <button className={`dz-pill-btn ${params.get("active") === "0" ? "active" : ""}`} onClick={() => setParam("active", params.get("active") === "0" ? "" : "0")}>Só ocultos</button>
                </div>
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Produto</th><th>Loja</th><th className="text-end">Preço</th><th className="text-end">Stock</th><th className="text-end">Visitas</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan="7" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                                : !data?.items.length ? <tr><td colSpan="7"><div className="dz-empty"><i className="bi bi-box"></i>Nenhum produto.</div></td></tr>
                                : data.items.map((p) => (
                                    <tr key={p.id}>
                                        <td>
                                            <div className="d-flex align-items-center gap-2">
                                                <img src={p.images?.[0] || PLACEHOLDER_IMG} alt="" className="dz-thumb" />
                                                <div className="min-w-0"><Link to={`/product/${p.id}`} className="fw-semibold text-body d-block text-truncate" style={{ maxWidth: 280 }}>{p.name}</Link><small className="text-muted">{p.category}</small></div>
                                            </div>
                                        </td>
                                        <td><Link to={`/store/${p.store?.id}`} className="small">{p.store?.name}</Link></td>
                                        <td className="text-end">{formatCurrency(p.price - (p.discount || 0))}</td>
                                        <td className="text-end">{p.stock}</td>
                                        <td className="text-end">{p.views || 0}</td>
                                        <td>{p.isActive ? <span className="dz-status dz-tone-green">Visível</span> : <span className="dz-status dz-tone-red">Oculto</span>}</td>
                                        <td className="text-end"><button className={`btn btn-sm ${p.isActive ? "btn-outline-danger" : "btn-outline-success"}`} onClick={() => toggle(p)}><i className={`bi ${p.isActive ? "bi-eye-slash" : "bi-eye"} me-1`}></i>{p.isActive ? "Ocultar" : "Mostrar"}</button></td>
                                    </tr>
                                ))}
                        </tbody>
                    </table>
                </div>
                {data && <Pager page={data.page} pages={data.pages} onPage={(p) => setParam("page", String(p))} />}
            </div>
        </div>
    );
}

export default AdminProducts;
