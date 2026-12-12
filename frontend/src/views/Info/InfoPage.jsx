import { useEffect, useMemo } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { Accordion } from "react-bootstrap";
import { buildPages, NAV_GROUPS } from "./content";
import { usePlatform } from "../../services/platform";
import { NotFound } from "../../errors/NotFound";
import { LEGAL_NAV } from "../../constants/legal";

export function InfoPage() {
    const slug = useLocation().pathname.replace(/^\//, "");
    const platform = usePlatform();
    const PAGES = useMemo(() => buildPages(platform), [platform]);
    const page = PAGES[slug];

    useEffect(() => {
        if (page) document.title = `${page.title} | DUBANING`;
        return () => { document.title = "DUBANING | Marketplace de Moçambique"; };
    }, [page]);

    if (!page) return <NotFound />;

    return (
        <div className="container py-3">
            <nav aria-label="breadcrumb" className="small mb-2">
                <ol className="breadcrumb mb-0">
                    <li className="breadcrumb-item"><Link to="/" className="text-decoration-none text-secondary">Início</Link></li>
                    <li className="breadcrumb-item"><Link to="/help" className="text-decoration-none text-secondary">Ajuda</Link></li>
                    <li className="breadcrumb-item active" aria-current="page">{page.title}</li>
                </ol>
            </nav>
            <div className="row g-3">
                <aside className="col-lg-3 d-none d-lg-block">
                    <nav className="dz-section dz-side-nav" aria-label="Páginas de ajuda">
                        {NAV_GROUPS.map((g) => (
                            <div key={g} className="mb-3">
                                <div className="small fw-bold text-uppercase text-muted px-2 mb-1">{g}</div>
                                {Object.entries(PAGES).filter(([, p]) => p.group === g).map(([s, p]) => (
                                    <NavLink key={s} to={`/${s}`}>{p.title}</NavLink>
                                ))}
                                {g === "Vender" && <NavLink to="/sell">Vender na DUBANING</NavLink>}
                                {g === "Legal" && LEGAL_NAV.map(([s, t]) => <NavLink key={s} to={`/legal/${s}`}>{t}</NavLink>)}
                            </div>
                        ))}
                    </nav>
                </aside>
                <article className="col-lg-9">
                    <div className="dz-section dz-prose p-4 p-lg-5">
                        <h1 className="h3 fw-bold">{page.title}</h1>
                        <p className="lead text-muted">{page.intro}</p>
                        {page.steps && (
                            <ol className="list-unstyled row g-3 mt-2">
                                {page.steps.map(([icon, title, text], i) => (
                                    <li key={title} className="col-md-6">
                                        <div className="d-flex gap-3 border rounded-3 p-3 h-100">
                                            <span className="dz-cat__icon flex-shrink-0" style={{ background: "var(--dz-orange-50)", color: "var(--dz-orange)" }}><i className={`bi ${icon}`}></i></span>
                                            <div><strong>{i + 1}. {title}</strong><p className="small mb-0">{text}</p></div>
                                        </div>
                                    </li>
                                ))}
                            </ol>
                        )}
                        {page.faq && (
                            <Accordion className="mt-3">
                                {page.faq.map(([q, a], i) => (
                                    <Accordion.Item eventKey={String(i)} key={q}>
                                        <Accordion.Header>{q}</Accordion.Header>
                                        <Accordion.Body>{a}</Accordion.Body>
                                    </Accordion.Item>
                                ))}
                            </Accordion>
                        )}
                        {page.body}
                    </div>
                </article>
            </div>
        </div>
    );
}

export default InfoPage;
