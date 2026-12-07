import { useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Offcanvas } from "react-bootstrap";
import { useApi } from "../../hooks/useApi";
import { ProductGrid } from "../../components/ProductCard";
import { CATEGORIES, PROVINCES, SORT_OPTIONS, categoryBySlug } from "../../constants/catalog";
import { formatCurrency } from "../../services/format";

const PRICE_PRESETS = [
    { label: "Até 1.000 MT", min: "", max: 1000 },
    { label: "1.000 – 5.000 MT", min: 1000, max: 5000 },
    { label: "5.000 – 20.000 MT", min: 5000, max: 20000 },
    { label: "Mais de 20.000 MT", min: 20000, max: "" },
];

function Filters({ params, setParam, setParams }) {
    const [minPrice, setMinPrice] = useState(params.get("minPrice") || "");
    const [maxPrice, setMaxPrice] = useState(params.get("maxPrice") || "");

    useEffect(() => {
        setMinPrice(params.get("minPrice") || "");
        setMaxPrice(params.get("maxPrice") || "");
    }, [params]);

    const applyPrice = (min, max) => {
        const next = new URLSearchParams(params);
        min !== "" && min != null ? next.set("minPrice", min) : next.delete("minPrice");
        max !== "" && max != null ? next.set("maxPrice", max) : next.delete("maxPrice");
        next.delete("page");
        setParams(next);
    };

    const category = params.get("category") || "";

    return (
        <div className="dz-section">
            <div className="dz-filter">
                <h6>Categoria</h6>
                <div className="d-grid gap-1">
                    <button type="button" className={`btn btn-sm text-start ${!category ? "fw-bold text-dz" : ""}`} style={{ color: !category ? "var(--dz-orange)" : undefined }} onClick={() => setParam("category", "")}>
                        Todas as categorias
                    </button>
                    {CATEGORIES.map((c) => (
                        <button
                            key={c.slug}
                            type="button"
                            className={`btn btn-sm text-start d-flex align-items-center gap-2 ${category === c.slug ? "fw-bold" : ""}`}
                            style={{ color: category === c.slug ? "var(--dz-orange)" : "var(--dz-ink-2)" }}
                            onClick={() => setParam("category", c.slug)}
                            aria-pressed={category === c.slug}
                        >
                            <i className={`bi ${c.icon}`} aria-hidden="true"></i>{c.name}
                        </button>
                    ))}
                </div>
            </div>

            <div className="dz-filter">
                <h6>Localização do vendedor</h6>
                <select className="form-select form-select-sm" aria-label="Província" value={params.get("province") || ""} onChange={(e) => setParam("province", e.target.value)}>
                    <option value="">Todo o Moçambique</option>
                    {PROVINCES.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
            </div>

            <div className="dz-filter">
                <h6>Preço (MT)</h6>
                <form className="d-flex gap-2 align-items-center mb-2" onSubmit={(e) => { e.preventDefault(); applyPrice(minPrice, maxPrice); }}>
                    <input type="number" min="0" className="form-control form-control-sm" placeholder="Mín." aria-label="Preço mínimo" value={minPrice} onChange={(e) => setMinPrice(e.target.value)} />
                    <span className="text-muted">–</span>
                    <input type="number" min="0" className="form-control form-control-sm" placeholder="Máx." aria-label="Preço máximo" value={maxPrice} onChange={(e) => setMaxPrice(e.target.value)} />
                    <button className="btn btn-sm btn-dz px-3" type="submit" aria-label="Aplicar preço"><i className="bi bi-check-lg"></i></button>
                </form>
                <div className="d-grid gap-1">
                    {PRICE_PRESETS.map((p) => (
                        <button key={p.label} type="button" className="btn btn-sm text-start text-secondary" onClick={() => applyPrice(p.min, p.max)}>{p.label}</button>
                    ))}
                </div>
            </div>

            <div className="dz-filter">
                <h6>Mais filtros</h6>
                {[
                    ["deals", "Só produtos em promoção"],
                    ["verified", "Só vendedores verificados"],
                    ["inStock", "Disponível em stock"],
                ].map(([key, label]) => (
                    <div className="form-check mb-2" key={key}>
                        <input className="form-check-input" type="checkbox" id={`f-${key}`} checked={params.get(key) === "1"} onChange={(e) => setParam(key, e.target.checked ? "1" : "")} />
                        <label className="form-check-label small" htmlFor={`f-${key}`}>{label}</label>
                    </div>
                ))}
            </div>
        </div>
    );
}

function Pagination({ page, pages, onPage }) {
    if (pages <= 1) return null;
    const nums = [];
    for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i++) nums.push(i);
    return (
        <nav className="d-flex justify-content-center gap-1 mt-4" aria-label="Paginação">
            <button className="dz-pill-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Página anterior"><i className="bi bi-chevron-left"></i></button>
            {nums.map((n) => (
                <button key={n} className={`dz-pill-btn ${n === page ? "active" : ""}`} onClick={() => onPage(n)} aria-current={n === page ? "page" : undefined}>{n}</button>
            ))}
            <button className="dz-pill-btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Página seguinte"><i className="bi bi-chevron-right"></i></button>
        </nav>
    );
}

export function Search() {
    const [params, setParams] = useSearchParams();
    const api = useApi();
    const [result, setResult] = useState({ items: [], total: 0, page: 1, pages: 1 });
    const [loading, setLoading] = useState(true);
    const [showFilters, setShowFilters] = useState(false);

    const query = params.get("q") || "";
    const category = categoryBySlug(params.get("category"));
    const sort = params.get("sort") || "relevance";
    const paramString = params.toString();

    useEffect(() => {
        let alive = true;
        setLoading(true);
        const apiParams = new URLSearchParams(params);
        apiParams.set("limit", "24");
        api.get(`/products?${apiParams.toString()}`)
            .then((res) => alive && res?.data && setResult(res.data))
            .catch(() => alive && setResult({ items: [], total: 0, page: 1, pages: 1 }))
            .finally(() => alive && setLoading(false));
        return () => {
            alive = false;
        };
    }, [paramString]);

    const setParam = (key, value) => {
        const next = new URLSearchParams(params);
        value ? next.set(key, value) : next.delete(key);
        if (key !== "page") next.delete("page");
        setParams(next);
        setShowFilters(false);
    };

    const goToPage = (n) => {
        setParam("page", String(n));
        window.scrollTo({ top: 0, behavior: "smooth" });
    };

    const chips = [
        query && { key: "q", label: `"${query}"` },
        category && { key: "category", label: category.name },
        params.get("province") && { key: "province", label: params.get("province") },
        params.get("minPrice") && { key: "minPrice", label: `≥ ${formatCurrency(params.get("minPrice"))}` },
        params.get("maxPrice") && { key: "maxPrice", label: `≤ ${formatCurrency(params.get("maxPrice"))}` },
        params.get("deals") && { key: "deals", label: "Em promoção" },
        params.get("verified") && { key: "verified", label: "Verificados" },
        params.get("inStock") && { key: "inStock", label: "Em stock" },
    ].filter(Boolean);

    const title = query ? `Resultados para "${query}"` : category ? category.name : params.get("deals") ? "Ofertas" : "Todos os produtos";

    return (
        <div className="container py-3">
            <nav aria-label="breadcrumb" className="small mb-2">
                <ol className="breadcrumb mb-0">
                    <li className="breadcrumb-item"><Link to="/" className="text-decoration-none text-secondary">Início</Link></li>
                    <li className="breadcrumb-item active" aria-current="page">{title}</li>
                </ol>
            </nav>

            <div className="row g-3">
                <aside className="col-lg-3 d-none d-lg-block">
                    <Filters params={params} setParam={setParam} setParams={setParams} />
                </aside>

                <div className="col-lg-9">
                    <div className="dz-section mb-3 py-3">
                        <div className="d-flex flex-wrap align-items-center justify-content-between gap-2">
                            <div>
                                <h1 className="h5 fw-bold mb-0">{title}</h1>
                                <small className="text-muted">{loading ? "A pesquisar…" : `${result.total} produto${result.total === 1 ? "" : "s"} encontrado${result.total === 1 ? "" : "s"}`}</small>
                            </div>
                            <div className="d-flex gap-2 align-items-center">
                                <button className="btn btn-sm btn-outline-secondary d-lg-none" onClick={() => setShowFilters(true)}>
                                    <i className="bi bi-funnel me-1"></i>Filtros{chips.length ? ` (${chips.length})` : ""}
                                </button>
                                <label htmlFor="sort" className="small text-muted d-none d-sm-block">Ordenar:</label>
                                <select id="sort" className="form-select form-select-sm" style={{ width: "auto" }} value={sort} onChange={(e) => setParam("sort", e.target.value === "relevance" ? "" : e.target.value)}>
                                    {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                                </select>
                            </div>
                        </div>
                        {chips.length > 0 && (
                            <div className="d-flex flex-wrap gap-2 mt-3">
                                {chips.map((c) => (
                                    <span key={c.key} className="dz-chip">
                                        {c.label}
                                        <button type="button" onClick={() => setParam(c.key, "")} aria-label={`Remover filtro ${c.label}`}><i className="bi bi-x"></i></button>
                                    </span>
                                ))}
                                <button className="btn btn-link btn-sm text-secondary p-0" onClick={() => setParams(new URLSearchParams())}>Limpar tudo</button>
                            </div>
                        )}
                    </div>

                    {!loading && result.items.length === 0 ? (
                        <div className="dz-section text-center py-5">
                            <i className="bi bi-search display-4 text-muted opacity-50"></i>
                            <h2 className="h5 mt-3">Não encontrámos produtos</h2>
                            <p className="text-muted">Experimente outras palavras ou remova alguns filtros.</p>
                            <button className="btn btn-dz px-4" onClick={() => setParams(new URLSearchParams())}>Ver todos os produtos</button>
                        </div>
                    ) : (
                        <div style={{ opacity: loading && result.items.length ? 0.5 : 1, transition: "opacity 200ms" }}>
                            <ProductGrid products={loading && result.page !== Number(params.get("page") || 1) ? [] : result.items} loading={loading} skeletons={8} className="dz-grid--4" />
                        </div>
                    )}

                    <Pagination page={result.page} pages={result.pages} onPage={goToPage} />
                </div>
            </div>

            <Offcanvas show={showFilters} onHide={() => setShowFilters(false)} placement="start">
                <Offcanvas.Header closeButton>
                    <Offcanvas.Title>Filtros</Offcanvas.Title>
                </Offcanvas.Header>
                <Offcanvas.Body className="bg-light">
                    <Filters params={params} setParam={setParam} setParams={(p) => { setParams(p); setShowFilters(false); }} />
                </Offcanvas.Body>
            </Offcanvas>
        </div>
    );
}

export default Search;
