import { useState } from "react";
import { Link } from "react-router-dom";
import { Modal } from "react-bootstrap";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { ImageUploader } from "../../components/ImageUploader";
import { formatCurrency } from "../../services/format";
import { usePlatform } from "../../services/platform";
import { CATEGORIES, PLACEHOLDER_IMG } from "../../constants/catalog";

const EMPTY_FORM = { name: "", price: "", discount: "", category: CATEGORIES[0].name, stock: "", description: "", images: [], variations: "", isActive: true };

const FILTERS = [
    { key: "all", label: "Todos", match: () => true },
    { key: "active", label: "Publicados", match: (p) => p.isActive },
    { key: "hidden", label: "Ocultos", match: (p) => !p.isActive },
    { key: "low", label: "Stock baixo", match: (p) => p.stock > 0 && p.stock <= 5 },
    { key: "out", label: "Esgotados", match: (p) => p.stock <= 0 },
];

function ProductForm({ value, onChange, errors }) {
    const set = (k) => (e) => onChange({ ...value, [k]: e.target.type === "checkbox" ? e.target.checked : e.target.value });
    const price = parseFloat(value.price) || 0;
    const discount = parseFloat(value.discount) || 0;
    const final = Math.max(0, price - discount);
    const { commissionPct = 0 } = usePlatform();
    const pct = price > 0 && discount > 0 ? Math.round((discount / price) * 100) : 0;

    return (
        <div>
            <section className="dz-form-section">
                <h3>Fotos do produto <span className="text-danger">*</span></h3>
                <ImageUploader value={value.images} onChange={(images) => onChange({ ...value, images })} folder="products" error={errors.images} />
            </section>

            <section className="dz-form-section row g-3">
                <h3 className="col-12 mb-0">Informação</h3>
                <div className="col-12">
                    <label className="form-label small fw-semibold" htmlFor="p-name">Nome do produto <span className="text-danger">*</span></label>
                    <input id="p-name" className={`form-control ${errors.name ? "is-invalid" : ""}`} value={value.name} onChange={set("name")} maxLength={120} placeholder="Ex.: Capulana de algodão 2 m, padrão tradicional" />
                    <div className="d-flex justify-content-between"><div className="invalid-feedback d-block">{errors.name}</div><small className="text-muted">{value.name.length}/120</small></div>
                </div>
                <div className="col-md-6">
                    <label className="form-label small fw-semibold" htmlFor="p-cat">Categoria</label>
                    <select id="p-cat" className="form-select" value={value.category} onChange={set("category")}>
                        {!CATEGORIES.some((c) => c.name === value.category) && <option>{value.category}</option>}
                        {CATEGORIES.map((c) => <option key={c.slug} value={c.name}>{c.name}</option>)}
                    </select>
                </div>
                <div className="col-md-6">
                    <label className="form-label small fw-semibold" htmlFor="p-var">Variações <span className="text-muted fw-normal">(separadas por vírgula)</span></label>
                    <input id="p-var" className="form-control" value={value.variations} onChange={set("variations")} placeholder="Ex.: P, M, G ou Azul, Vermelho" />
                </div>
                <div className="col-12">
                    <label className="form-label small fw-semibold" htmlFor="p-desc">Descrição</label>
                    <textarea id="p-desc" className="form-control" rows={4} value={value.description} onChange={set("description")} placeholder="Material, medidas, estado (novo/usado), garantia, o que vem na caixa…" />
                </div>
            </section>

            <section className="dz-form-section row g-3">
                <h3 className="col-12 mb-0">Preço e stock</h3>
                <div className="col-6 col-md-4">
                    <label className="form-label small fw-semibold" htmlFor="p-price">Preço (MT) <span className="text-danger">*</span></label>
                    <input id="p-price" type="number" min="0" step="1" inputMode="numeric" className={`form-control ${errors.price ? "is-invalid" : ""}`} value={value.price} onChange={set("price")} />
                    <div className="invalid-feedback">{errors.price}</div>
                </div>
                <div className="col-6 col-md-4">
                    <label className="form-label small fw-semibold" htmlFor="p-disc">Desconto (MT)</label>
                    <input id="p-disc" type="number" min="0" step="1" inputMode="numeric" className={`form-control ${errors.discount ? "is-invalid" : ""}`} value={value.discount} onChange={set("discount")} placeholder="0" />
                    <div className="invalid-feedback">{errors.discount}</div>
                </div>
                <div className="col-6 col-md-4">
                    <label className="form-label small fw-semibold" htmlFor="p-stock">Stock</label>
                    <input id="p-stock" type="number" min="0" step="1" inputMode="numeric" className="form-control" value={value.stock} onChange={set("stock")} placeholder="0" />
                </div>
                {price > 0 && (
                    <div className="col-12">
                        <div className="p-2 px-3 rounded-3 small d-flex flex-wrap gap-3" style={{ background: "var(--dz-orange-50)" }}>
                            <span>O cliente paga <strong style={{ color: "var(--dz-orange)" }}>{formatCurrency(final)}</strong>{pct > 0 && <span className="badge bg-danger ms-2">-{pct}%</span>}</span>
                            <span className="text-muted">Recebe ≈ {formatCurrency(final * (1 - commissionPct / 100))} após comissão de {commissionPct}%</span>
                        </div>
                    </div>
                )}
            </section>

            <section className="dz-form-section">
                <div className="form-check form-switch">
                    <input className="form-check-input" type="checkbox" id="p-active" checked={value.isActive} onChange={set("isActive")} />
                    <label className="form-check-label" htmlFor="p-active"><strong>Publicado</strong> <span className="text-muted small">— visível na loja e nas pesquisas</span></label>
                </div>
            </section>
        </div>
    );
}

export function ProductManager() {
    const { data, loading, error, reload, setData } = useLoader("/products/my-products");
    const { addNotification } = useNotification();
    const [editing, setEditing] = useState(null); // { id?, ...form }
    const [errors, setErrors] = useState({});
    const [saving, setSaving] = useState(false);
    const [q, setQ] = useState("");
    const [filter, setFilter] = useState("all");

    const open = (p) => {
        setErrors({});
        setEditing(p ? {
            id: p.id, name: p.name, price: p.price, discount: p.discount || "", category: p.category, stock: p.stock,
            description: p.description || "", images: p.images || [], variations: (p.variations || []).join(", "), isActive: p.isActive !== false,
        } : { ...EMPTY_FORM });
    };

    const save = async () => {
        const f = editing;
        const price = parseFloat(f.price);
        const discount = parseFloat(f.discount) || 0;
        const e = {};
        if (!f.images.length) e.images = "Adicione pelo menos uma foto.";
        if (f.name.trim().length < 3) e.name = "Indique o nome do produto.";
        if (!(price > 0)) e.price = "Preço inválido.";
        if (discount < 0 || (price > 0 && discount >= price)) e.discount = "Deve ser menor que o preço.";
        setErrors(e);
        if (Object.keys(e).length) return;

        setSaving(true);
        try {
            const payload = {
                name: f.name.trim(), description: f.description, category: f.category, price, discount,
                stock: parseInt(f.stock, 10) || 0, images: f.images,
                variations: f.variations.split(",").map((v) => v.trim()).filter(Boolean), isActive: f.isActive,
            };
            if (f.id) await http.put(`/products/${f.id}`, payload);
            else await http.post("/products", payload);
            addNotification(f.id ? "Produto actualizado" : "Produto publicado!", "success");
            setEditing(null);
            reload();
        } catch (err) {
            addNotification(errorMessage(err, "Erro ao guardar o produto"), "error");
        } finally {
            setSaving(false);
        }
    };

    const toggleActive = async (p) => {
        try {
            await http.put(`/products/${p.id}`, { isActive: !p.isActive });
            setData((list) => list.map((x) => (x.id === p.id ? { ...x, isActive: !x.isActive } : x)));
        } catch (err) {
            addNotification(errorMessage(err, "Não foi possível alterar o estado"), "error");
        }
    };

    const duplicate = async (p) => {
        try {
            const copy = await http.post(`/products/${p.id}/duplicate`, {});
            addNotification("Cópia criada (escondida). Edite e publique quando estiver pronta.", "success");
            reload();
            open(copy);
        } catch (err) {
            addNotification(errorMessage(err), "error");
        }
    };

    const remove = async (p) => {
        if (!window.confirm(`Apagar "${p.name}"? Esta acção não pode ser desfeita.`)) return;
        try {
            await http.del(`/products/${p.id}`);
            setData((list) => list.filter((x) => x.id !== p.id));
            addNotification("Produto removido", "success");
        } catch (err) {
            addNotification(errorMessage(err, "Erro ao remover produto"), "error");
        }
    };

    const f = FILTERS.find((x) => x.key === filter);
    const list = (data || []).filter(f.match).filter((p) => !q || p.name.toLowerCase().includes(q.toLowerCase()));
    const noPhoto = (data || []).filter((p) => !p.images?.length).length;

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Produtos</h1><p>{data ? `${data.length} produto(s) na sua loja` : "Gerir o catálogo da sua loja"}</p></div>
                <button className="btn btn-dz px-4" onClick={() => open(null)}><i className="bi bi-plus-lg me-1"></i>Novo produto</button>
            </div>

            {noPhoto > 0 && (
                <div className="alert alert-warning small d-flex align-items-center gap-2">
                    <i className="bi bi-camera"></i>{noPhoto} produto(s) sem foto. Produtos com fotos vendem muito mais — edite-os e adicione imagens.
                </div>
            )}

            <div className="dz-panel overflow-hidden">
                <div className="dz-panel__head">
                    <input type="search" className="form-control form-control-sm" style={{ maxWidth: 260 }} placeholder="Procurar produto" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Procurar produto" />
                    <div className="dz-account__tabs">
                        {FILTERS.map((x) => (
                            <button key={x.key} className={`dz-pill-btn ${filter === x.key ? "active" : ""}`} onClick={() => setFilter(x.key)}>
                                {x.label} {data && <span className="text-muted">{data.filter(x.match).length}</span>}
                            </button>
                        ))}
                    </div>
                </div>
                {error && <div className="alert alert-danger m-3">{error}</div>}
                <div className="table-responsive">
                    <table className="dz-table">
                        <thead><tr><th>Produto</th><th className="text-end">Preço</th><th className="text-end">Stock</th><th className="text-end">Vendidos</th><th>Estado</th><th></th></tr></thead>
                        <tbody>
                            {loading && !data ? (
                                <tr><td colSpan="6" className="text-center py-5"><span className="spinner-border text-secondary" /></td></tr>
                            ) : list.length === 0 ? (
                                <tr><td colSpan="6"><div className="dz-empty"><i className="bi bi-box-seam"></i>{data?.length ? "Nenhum produto neste filtro." : "Ainda não tem produtos."}{!data?.length && <div className="mt-3"><button className="btn btn-dz px-4" onClick={() => open(null)}>Publicar o primeiro produto</button></div>}</div></td></tr>
                            ) : (
                                list.map((p) => (
                                    <tr key={p.id}>
                                        <td>
                                            <div className="d-flex align-items-center gap-2">
                                                <div className="position-relative">
                                                    <img src={p.images?.[0] || PLACEHOLDER_IMG} alt="" className="dz-thumb" style={{ width: 52, height: 52 }} onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMG)} />
                                                    {p.images?.length > 1 && <span className="badge bg-dark position-absolute bottom-0 end-0" style={{ fontSize: ".6rem" }}>{p.images.length}</span>}
                                                </div>
                                                <div className="min-w-0">
                                                    <Link to={`/product/${p.id}`} className="fw-semibold text-body d-block text-truncate" style={{ maxWidth: 300 }}>{p.name}</Link>
                                                    <small className="text-muted">{p.category}{p.rating ? <> · <i className="bi bi-star-fill text-warning"></i> {p.rating.toFixed(1)}</> : null}</small>
                                                    {!p.images?.length && <small className="text-danger d-block"><i className="bi bi-camera me-1"></i>Sem foto</small>}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="text-end">
                                            <strong>{formatCurrency(p.price - (p.discount || 0))}</strong>
                                            {p.discount > 0 && <small className="d-block text-muted text-decoration-line-through">{formatCurrency(p.price)}</small>}
                                        </td>
                                        <td className={`text-end ${p.stock <= 0 ? "text-danger fw-bold" : p.stock <= 5 ? "text-warning fw-bold" : ""}`}>{p.stock}</td>
                                        <td className="text-end">{p.sold || 0}</td>
                                        <td>
                                            <div className="form-check form-switch mb-0">
                                                <input className="form-check-input" type="checkbox" checked={p.isActive} onChange={() => toggleActive(p)} id={`act-${p.id}`} />
                                                <label className="form-check-label small" htmlFor={`act-${p.id}`}>{p.isActive ? "Publicado" : "Oculto"}</label>
                                            </div>
                                        </td>
                                        <td className="text-end text-nowrap">
                                            <button className="btn btn-sm btn-outline-secondary me-1" onClick={() => open(p)} aria-label={`Editar ${p.name}`}><i className="bi bi-pencil"></i></button>
                                            <button className="btn btn-sm btn-outline-secondary me-1" onClick={() => duplicate(p)} aria-label={`Duplicar ${p.name}`} title="Duplicar"><i className="bi bi-copy"></i></button>
                                            <button className="btn btn-sm btn-link text-danger" onClick={() => remove(p)} aria-label={`Apagar ${p.name}`}><i className="bi bi-trash"></i></button>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            <Modal show={!!editing} onHide={() => !saving && setEditing(null)} size="lg" centered scrollable backdrop="static">
                <Modal.Header closeButton><Modal.Title className="h5 fw-bold">{editing?.id ? "Editar produto" : "Novo produto"}</Modal.Title></Modal.Header>
                <Modal.Body>{editing && <ProductForm value={editing} onChange={(v) => { setEditing(v); if (Object.keys(errors).length) setErrors({}); }} errors={errors} />}</Modal.Body>
                <Modal.Footer>
                    <button className="btn btn-light" onClick={() => setEditing(null)} disabled={saving}>Cancelar</button>
                    <button className="btn btn-dz px-4" onClick={save} disabled={saving}>{saving && <span className="spinner-border spinner-border-sm me-2" />}{editing?.id ? "Guardar alterações" : "Publicar produto"}</button>
                </Modal.Footer>
            </Modal>
        </div>
    );
}

export default ProductManager;
