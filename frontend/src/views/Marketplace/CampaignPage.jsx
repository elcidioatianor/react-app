import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { ProductGrid } from "../../components/ProductCard";
import { Pager } from "../../components/Pager";

function Countdown({ to, label }) {
    const target = new Date(to).getTime();
    const [left, setLeft] = useState(() => target - Date.now());
    useEffect(() => { const t = setInterval(() => setLeft(target - Date.now()), 1000); return () => clearInterval(t); }, [target]);
    const s = Math.max(0, Math.floor(left / 1000));
    const pad = (n) => String(n).padStart(2, "0");
    return (
        <div className="dz-campaign-strip__timer">
            <small>{label}</small>
            <span>
                <b>{Math.floor(s / 86400)}</b><em>dias</em>
                <b>{pad(Math.floor((s % 86400) / 3600))}</b><em>:</em><b>{pad(Math.floor((s % 3600) / 60))}</b><em>:</em><b>{pad(s % 60)}</b>
            </span>
        </div>
    );
}

export function CampaignPage() {
    const { slug } = useParams();
    const [page, setPage] = useState(1);
    const { data: c, loading, error } = useLoader(`/content/campaigns/${slug}?page=${page}`);

    useEffect(() => {
        if (c?.name) document.title = `${c.name} | DUBANING`;
        return () => { document.title = "DUBANING | Marketplace de Moçambique"; };
    }, [c?.name]);

    if (loading && !c) return <div className="container py-5 text-center"><span className="spinner-border text-secondary" /></div>;
    if (error || !c) return <div className="container py-5"><div className="dz-section dz-empty"><i className="bi bi-calendar-x"></i>{error || "Campanha não encontrada."}<div className="mt-3"><Link to="/" className="btn btn-dz px-4">Voltar ao início</Link></div></div></div>;

    return (
        <div className="container py-3 d-grid gap-3">
            <section className="dz-campaign-hero" style={{ "--c-bg": c.color, "--c-accent": c.accent }}>
                {c.bannerUrl && <img src={c.bannerUrl} alt="" />}
                <span className="dz-campaign-strip__kicker">{c.state === "live" ? "A decorrer agora" : c.state === "scheduled" ? "Brevemente" : "Campanha terminada"}</span>
                <h1>{c.name}</h1>
                {c.tagline && <p className="lead mb-1 opacity-75">{c.tagline}</p>}
                {c.description && <p className="mb-0 opacity-75" style={{ maxWidth: 640 }}>{c.description}</p>}
                {c.state === "live" && <Countdown to={c.endsAt} label="Termina em" />}
                {c.state === "scheduled" && <Countdown to={c.startsAt} label="Começa em" />}
            </section>

            {c.state === "live" ? (
                <section className="dz-section">
                    <div className="dz-section__head">
                        <h2 className="dz-section__title">{c.total} produto(s) em promoção</h2>
                        <span className="small text-muted">Descontos a partir de {c.minDiscountPct}%</span>
                    </div>
                    {c.products.length ? <ProductGrid products={c.products} /> : <div className="dz-empty"><i className="bi bi-tag"></i>Ainda sem produtos nesta campanha.</div>}
                    <Pager page={c.page} pages={c.pages} onPage={(p) => { setPage(p); window.scrollTo({ top: 0, behavior: "smooth" }); }} />
                </section>
            ) : (
                <section className="dz-section text-center py-5">
                    <i className="bi bi-bell fs-1" style={{ color: "var(--dz-orange)" }}></i>
                    <h2 className="h5 fw-bold mt-2">{c.state === "scheduled" ? "Prepare a sua lista de desejos" : "Esta campanha já terminou"}</h2>
                    <p className="text-muted">{c.state === "scheduled" ? "Guarde os produtos que quer nos favoritos para os encontrar rapidamente quando a campanha começar." : "Veja as ofertas disponíveis hoje."}</p>
                    <Link to="/search?deals=1&sort=discount" className="btn btn-dz px-4">Ver ofertas de hoje</Link>
                </section>
            )}
        </div>
    );
}

export default CampaignPage;
