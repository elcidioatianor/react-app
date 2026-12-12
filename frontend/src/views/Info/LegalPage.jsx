import { useEffect } from "react";
import { Link, NavLink, useParams, useSearchParams } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { LegalText } from "../../components/LegalText";
import { LEGAL_NAV, legalToc } from "../../constants/legal";
import { NotFound } from "../../errors/NotFound";

const fmt = (d) => (d ? new Date(d).toLocaleDateString("pt-PT", { day: "numeric", month: "long", year: "numeric" }) : "");

/** Documento legal em vigor (ou versão anterior), com índice e histórico de versões. */
export function LegalPage() {
    const { slug } = useParams();
    const [params, setParams] = useSearchParams();
    const version = params.get("version");
    const { data: doc, loading, error } = useLoader(`/legal/${encodeURIComponent(slug)}${version ? `?version=${encodeURIComponent(version)}` : ""}`);

    useEffect(() => {
        if (doc) document.title = `${doc.title} | DUBANING`;
        return () => { document.title = "DUBANING | Marketplace de Moçambique"; };
    }, [doc]);

    if (error?.status === 404) return <NotFound />;
    const toc = legalToc(doc?.body);

    return (
        <div className="container py-3">
            <nav aria-label="breadcrumb" className="small mb-2 d-print-none">
                <ol className="breadcrumb mb-0">
                    <li className="breadcrumb-item"><Link to="/" className="text-decoration-none text-secondary">Início</Link></li>
                    <li className="breadcrumb-item"><Link to="/help" className="text-decoration-none text-secondary">Ajuda</Link></li>
                    <li className="breadcrumb-item active" aria-current="page">{doc?.title || "Documentos legais"}</li>
                </ol>
            </nav>
            <div className="row g-3">
                <aside className="col-lg-3 d-none d-lg-block d-print-none">
                    <nav className="dz-section dz-side-nav mb-3" aria-label="Documentos legais">
                        <div className="small fw-bold text-uppercase text-muted px-2 mb-1">Legal</div>
                        {LEGAL_NAV.map(([s, t]) => <NavLink key={s} to={`/legal/${s}`}>{t}</NavLink>)}
                    </nav>
                    {toc.length > 3 && (
                        <nav className="dz-section dz-side-nav small" aria-label="Índice" style={{ position: "sticky", top: 90 }}>
                            <div className="small fw-bold text-uppercase text-muted px-2 mb-1">Neste documento</div>
                            {toc.map((t) => <a key={t.id} href={`#${t.id}`}>{t.title}</a>)}
                        </nav>
                    )}
                </aside>
                <article className="col-lg-9">
                    <div className="dz-section p-4 p-lg-5">
                        {loading && !doc ? <div className="text-center py-5"><span className="spinner-border text-secondary" /></div> : doc && (
                            <>
                                <div className="d-flex justify-content-between align-items-start gap-3 flex-wrap mb-3">
                                    <div>
                                        <h1 className="h3 fw-bold mb-1">{doc.title}</h1>
                                        <div className="small text-muted">Versão {doc.version} · em vigor desde {fmt(doc.effectiveAt)} · ref. {doc.hashShort}</div>
                                    </div>
                                    <div className="d-flex gap-2 d-print-none">
                                        {doc.versions?.length > 1 && (
                                            <select className="form-select form-select-sm" style={{ width: 190 }} value={doc.version} onChange={(e) => { const v = e.target.value; setParams(doc.versions[0].version === v ? {} : { version: v }); }} aria-label="Versão">
                                                {doc.versions.map((v) => <option key={v.version} value={v.version}>Versão {v.version}{v.status === "published" ? " (em vigor)" : ""}</option>)}
                                            </select>
                                        )}
                                        <button className="btn btn-sm btn-light text-nowrap" onClick={() => window.print()}><i className="bi bi-printer me-1"></i>Imprimir</button>
                                    </div>
                                </div>
                                {!doc.current && <div className="alert alert-warning small">Está a ver uma versão anterior, que já não está em vigor. <Link to={`/legal/${slug}`}>Ver a versão em vigor</Link>.</div>}
                                {doc.current && doc.summary && doc.version !== "1.0" && <div className="alert alert-light small"><strong>Alterações desta versão:</strong> {doc.summary}</div>}
                                <LegalText body={doc.body} />
                                {doc.versions?.length > 0 && (
                                    <div className="border-top mt-4 pt-3 small d-print-none">
                                        <div className="fw-semibold mb-2">Histórico de versões</div>
                                        <ul className="list-unstyled mb-0">
                                            {doc.versions.map((v) => (
                                                <li key={v.version} className="mb-1">
                                                    <Link to={v.status === "published" ? `/legal/${slug}` : `/legal/${slug}?version=${v.version}`}>Versão {v.version}</Link>
                                                    <span className="text-muted"> · {fmt(v.publishedAt)}{v.summary ? ` · ${v.summary}` : ""}</span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}
                            </>
                        )}
                    </div>
                </article>
            </div>
        </div>
    );
}

export default LegalPage;
