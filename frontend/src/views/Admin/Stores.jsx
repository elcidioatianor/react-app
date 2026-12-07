import { useState } from "react";
import { Link } from "react-router-dom";
import { useAdminList } from "./useAdminList";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { Pager } from "../../components/Pager";
import { formatCurrency, formatPhone } from "../../services/format";
import { formatDate } from "../../services/orders";
import { PLACEHOLDER_IMG } from "../../constants/catalog";

export function AdminStores() {
    const { data, loading, reload, params, setParam } = useAdminList("/admin/stores");
    const { addNotification } = useNotification();
    const [q, setQ] = useState(params.get("q") || "");

    const patch = async (s, body, msg) => {
        try {
            await http.patch(`/admin/stores/${s.id}`, body);
            addNotification(msg, "success");
            reload();
        } catch (err) {
            addNotification(errorMessage(err), "error");
        }
    };

    return (
        <div>
            <div className="dz-page-head"><div><h1>Lojas</h1><p>Verifique vendedores e modere lojas.</p></div></div>
            <div className="dz-panel overflow-hidden">
                <div className="dz-panel__head">
                    <form className="d-flex gap-2" onSubmit={(e) => { e.preventDefault(); setParam("q", q.trim()); }}>
                        <input type="search" className="form-control form-control-sm" placeholder="Nome da loja" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar lojas" />
                        <button className="btn btn-sm btn-outline-secondary"><i className="bi bi-search"></i></button>
                    </form>
                    <div className="d-flex gap-2">
                        {[["", "Todas"], ["0", "Por verificar"], ["1", "Verificadas"]].map(([v, l]) => (
                            <button key={l} className={`dz-pill-btn ${(params.get("verified") || "") === v ? "active" : ""}`} onClick={() => setParam("verified", v)}>{l}</button>
                        ))}
                    </div>
                </div>
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Loja</th><th>Proprietário</th><th>Local</th><th className="text-end">Produtos</th><th className="text-end">Vendas</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {loading && !data ? <tr><td colSpan="7" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                                : !data?.items.length ? <tr><td colSpan="7"><div className="dz-empty"><i className="bi bi-shop"></i>Nenhuma loja.</div></td></tr>
                                : data.items.map((s) => (
                                    <tr key={s.id}>
                                        <td>
                                            <div className="d-flex align-items-center gap-2">
                                                <img src={s.logoUrl || PLACEHOLDER_IMG} alt="" className="dz-thumb rounded-circle" style={{ width: 36, height: 36 }} />
                                                <div><Link to={`/store/${s.id}`} className="fw-semibold text-body">{s.name}</Link>{s.verified && <i className="bi bi-patch-check-fill text-primary ms-1" title="Verificada"></i>}<small className="d-block text-muted">{s.category} · {s.type === "pme" ? "PME" : "Individual"} · desde {formatDate(s.createdAt)}</small></div>
                                            </div>
                                        </td>
                                        <td><div>{s.owner?.name}</div><small className="text-muted">{formatPhone(s.owner?.phone)}</small></td>
                                        <td><small>{s.city}, {s.province}</small></td>
                                        <td className="text-end">{s.productCount}</td>
                                        <td className="text-end fw-semibold">{formatCurrency(s.sales)}</td>
                                        <td>{s.isActive ? <span className="dz-status dz-tone-green">Activa</span> : <span className="dz-status dz-tone-red">Suspensa</span>}</td>
                                        <td className="text-end">
                                            <div className="d-flex gap-1 justify-content-end">
                                                <button className={`btn btn-sm ${s.verified ? "btn-outline-secondary" : "btn-dz"}`} onClick={() => patch(s, { verified: !s.verified }, s.verified ? "Verificação removida" : "Loja verificada")}>
                                                    <i className={`bi ${s.verified ? "bi-x-circle" : "bi-patch-check"} me-1`}></i>{s.verified ? "Remover selo" : "Verificar"}
                                                </button>
                                                <button className={`btn btn-sm ${s.isActive ? "btn-outline-danger" : "btn-outline-success"}`} title={s.isActive ? "Suspender" : "Reactivar"} onClick={() => window.confirm(`${s.isActive ? "Suspender" : "Reactivar"} a loja ${s.name}?`) && patch(s, { isActive: !s.isActive }, s.isActive ? "Loja suspensa" : "Loja reactivada")}>
                                                    <i className={`bi ${s.isActive ? "bi-slash-circle" : "bi-unlock"}`}></i>
                                                </button>
                                            </div>
                                        </td>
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

export default AdminStores;
