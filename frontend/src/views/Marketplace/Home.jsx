import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Carousel } from "react-bootstrap";
import { useApi } from "../../hooks/useApi";
import { useAuthContext } from "../../contexts/AuthContext";
import { ProductCard, ProductCardSkeleton, ProductGrid } from "../../components/ProductCard";
import { discountPercent } from "../../services/product";
import { CATEGORIES, PLACEHOLDER_IMG } from "../../constants/catalog";
import { CampaignStrip } from "../../components/CampaignStrip";
import { http } from "../../services/api";

// Usados se a administração ainda não tiver banners activos
const FALLBACK_BANNERS = [
    {
        img: "https://images.unsplash.com/photo-1593359677879-a4bb92f829d1?w=1600&q=80",
        kicker: "Black DUBANING",
        title: "Até 30% de desconto em eletrónica",
        text: "Telemóveis, TVs e acessórios de lojas verificadas.",
        cta: "Ver ofertas",
        to: "/search?deals=1&sort=discount",
    },
    {
        img: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=1600&q=80",
        kicker: "Do campo para a sua mesa",
        title: "Arroz de Chókwè, legumes e fruta fresca",
        text: "Direto dos produtores de Gaza e Maputo.",
        cta: "Comprar agro",
        to: "/search?category=agro-alimentos",
    },
    {
        img: "https://images.unsplash.com/photo-1601924994987-69e26d50dc26?w=1600&q=80",
        kicker: "Feito em Moçambique",
        title: "Capulanas e artesanato com história",
        text: "Apoie criadores locais em todo o país.",
        cta: "Explorar",
        to: "/search?category=capulanas-artesanato",
    },
];

const TRUST = [
    { icon: "bi-phone", title: "Pagamento móvel", text: "M-Pesa, e-Mola, mKesh ou na entrega" },
    { icon: "bi-shield-check", title: "Proteção do comprador", text: "Reembolso se o pedido não chegar" },
    { icon: "bi-truck", title: "Entrega local", text: "Motoboy em 24h ou levantamento" },
    { icon: "bi-star", title: "Avaliações reais", text: "Só de quem comprou na plataforma" },
];

// Contagem até à meia-noite (as ofertas relâmpago renovam diariamente)
function useCountdownToMidnight() {
    const calc = () => {
        const now = new Date();
        const end = new Date(now);
        end.setHours(24, 0, 0, 0);
        return Math.max(0, Math.floor((end - now) / 1000));
    };
    const [secs, setSecs] = useState(calc);
    useEffect(() => {
        const t = setInterval(() => setSecs(calc()), 1000);
        return () => clearInterval(t);
    }, []);
    const pad = (n) => String(n).padStart(2, "0");
    return [pad(Math.floor(secs / 3600)), pad(Math.floor((secs % 3600) / 60)), pad(secs % 60)];
}

function FlashDeals({ deals, loading }) {
    const [h, m, s] = useCountdownToMidnight();
    if (!loading && deals.length === 0) return null;
    return (
        <section className="dz-section dz-flash mb-3" aria-labelledby="flash-title">
            <div className="dz-section__head">
                <div className="d-flex align-items-center gap-3 flex-wrap">
                    <h2 id="flash-title" className="dz-section__title">
                        <i className="bi bi-lightning-charge-fill me-1"></i>Ofertas Relâmpago
                    </h2>
                    <div className="dz-countdown" aria-label={`Termina em ${h} horas, ${m} minutos e ${s} segundos`}>
                        <small className="fw-normal me-1">Termina em</small>
                        <span>{h}</span>:<span>{m}</span>:<span>{s}</span>
                    </div>
                </div>
                <Link to="/search?deals=1&sort=discount" className="dz-link-more text-white">
                    Ver todas <i className="bi bi-chevron-right"></i>
                </Link>
            </div>
            <div className="dz-rail">
                {loading
                    ? Array.from({ length: 6 }).map((_, i) => <ProductCardSkeleton key={i} />)
                    : deals.map((p) => (
                          <div key={p.id} className="d-flex flex-column">
                              <ProductCard product={p} variant="compact" />
                              {p.stock > 0 && (
                                  <div className="px-1 mt-2">
                                      <div className="dz-stock-bar" style={{ background: "rgba(255,255,255,.3)" }}>
                                          <div style={{ width: `${Math.min(100, Math.max(8, 100 - p.stock * 2))}%`, background: "#fff" }} />
                                      </div>
                                      <small className="d-block mt-1" style={{ fontSize: ".7rem" }}>
                                          {p.stock <= 10 ? `Restam só ${p.stock}` : `-${discountPercent(p)}% hoje`}
                                      </small>
                                  </div>
                              )}
                          </div>
                      ))}
            </div>
        </section>
    );
}

export function Home() {
    const api = useApi({ autoCancel: false });
    const { user, isAuthenticated } = useAuthContext();
    const [deals, setDeals] = useState([]);
    const [bestSellers, setBestSellers] = useState([]);
    const [stores, setStores] = useState([]);
    const [feed, setFeed] = useState({ items: [], page: 0, pages: 1 });
    const [loading, setLoading] = useState(true);
    const [loadingMore, setLoadingMore] = useState(false);
    const [content, setContent] = useState({ banners: null, campaign: null });

    useEffect(() => {
        let alive = true;
        http.get("/content/home").then((d) => alive && setContent(d)).catch(() => {});
        return () => { alive = false; };
    }, []);

    const banners = content.banners?.length
        ? content.banners.map((b) => ({ id: b.id, img: b.imageUrl, kicker: b.kicker, title: b.title, text: b.text, cta: b.ctaLabel || "Ver mais", to: b.link || "/" }))
        : FALLBACK_BANNERS;
    const trackClick = (b) => b.id && http.post(`/content/banners/${b.id}/click`).catch(() => {});

    useEffect(() => {
        let alive = true;
        Promise.allSettled([
            api.get("/products?deals=1&sort=discount&limit=12"),
            api.get("/products?sort=best_selling&limit=10"),
            api.get("/stores?featured=1&limit=6"),
            api.get("/products?sort=newest&limit=20&page=1"),
        ]).then(([d, b, s, f]) => {
            if (!alive) return;
            if (d.status === "fulfilled") setDeals(d.value?.data?.items || []);
            if (b.status === "fulfilled") setBestSellers(b.value?.data?.items || []);
            if (s.status === "fulfilled") setStores(s.value?.data || []);
            if (f.status === "fulfilled" && f.value?.data) setFeed(f.value.data);
            setLoading(false);
        });
        return () => {
            alive = false;
        };
    }, []);

    const loadMore = async () => {
        setLoadingMore(true);
        try {
            const res = await api.get(`/products?sort=newest&limit=20&page=${feed.page + 1}`);
            if (res?.data) setFeed((prev) => ({ ...res.data, items: [...prev.items, ...res.data.items] }));
        } finally {
            setLoadingMore(false);
        }
    };

    return (
        <div className="pb-4">
            <div className="container pt-3">
                {/* Hero */}
                <div className="row g-3 mb-3">
                    <div className="col-lg-9">
                        <div className="dz-hero">
                            <Carousel fade interval={6000} indicators controls className="h-100">
                                {banners.map((b) => (
                                    <Carousel.Item key={b.id || b.title}>
                                        <div className="dz-hero">
                                            <img src={b.img} alt="" onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMG)} />
                                            <div className="dz-hero__content">
                                                {b.kicker && <span className="badge rounded-pill mb-3 align-self-start" style={{ background: "var(--dz-orange)" }}>{b.kicker}</span>}
                                                <h2 className="mb-2">{b.title}</h2>
                                                <p className="mb-4 opacity-75">{b.text}</p>
                                                {/^https?:/.test(b.to)
                                                    ? <a href={b.to} className="btn btn-dz px-4 align-self-start" target="_blank" rel="noreferrer" onClick={() => trackClick(b)}>{b.cta}</a>
                                                    : <Link to={b.to} className="btn btn-dz px-4 align-self-start" onClick={() => trackClick(b)}>{b.cta}</Link>}
                                            </div>
                                        </div>
                                    </Carousel.Item>
                                ))}
                            </Carousel>
                        </div>
                    </div>
                    <div className="col-lg-3 d-none d-lg-flex flex-column gap-3">
                        <div className="dz-section text-center">
                            <i className="bi bi-person-circle fs-1 text-secondary"></i>
                            <h3 className="h6 fw-bold mt-2 mb-3">
                                {isAuthenticated ? `Olá, ${user?.name?.split(" ")[0]}!` : "Bem-vindo à DUBANING"}
                            </h3>
                            {isAuthenticated ? (
                                <div className="d-grid gap-2">
                                    <Link to="/account/orders" className="btn btn-dz btn-sm">Os meus pedidos</Link>
                                    <Link to="/account" className="btn btn-dz-outline btn-sm">Minha conta</Link>
                                </div>
                            ) : (
                                <div className="d-grid gap-2">
                                    <Link to="/register" className="btn btn-dz btn-sm">Criar conta grátis</Link>
                                    <Link to="/login" className="btn btn-dz-outline btn-sm">Entrar</Link>
                                </div>
                            )}
                        </div>
                        <Link to="/sell" className="dz-sell-cta text-decoration-none flex-grow-1 p-4">
                            <div className="position-relative" style={{ zIndex: 1 }}>
                                <i className="bi bi-shop fs-2" style={{ color: "var(--dz-orange)" }}></i>
                                <h3 className="h6 fw-bold mt-2 text-white">Venda para todo Moçambique</h3>
                                <p className="small mb-3" style={{ color: "#CBD5E1" }}>Abra a sua loja em 5 minutos e receba por M-Pesa.</p>
                                <span className="fw-bold small" style={{ color: "var(--dz-orange)" }}>Começar a vender <i className="bi bi-arrow-right"></i></span>
                            </div>
                        </Link>
                    </div>
                </div>

                {content.campaign && <div className="mb-3"><CampaignStrip campaign={content.campaign} /></div>}

                {/* Trust bar */}
                <div className="dz-trust mb-3">
                    {TRUST.map((t) => (
                        <div key={t.title} className="dz-trust__item">
                            <i className={`bi ${t.icon}`} aria-hidden="true"></i>
                            <div><strong>{t.title}</strong><span>{t.text}</span></div>
                        </div>
                    ))}
                </div>

                {/* Categorias */}
                <section className="dz-section mb-3" aria-labelledby="cat-title">
                    <div className="dz-section__head">
                        <h2 id="cat-title" className="dz-section__title">Categorias</h2>
                    </div>
                    <div className="dz-cat-grid">
                        {CATEGORIES.map((c) => (
                            <Link key={c.slug} to={`/search?category=${c.slug}`} className="dz-cat">
                                <span className="dz-cat__icon" style={{ background: `${c.color}14`, color: c.color }}>
                                    <i className={`bi ${c.icon}`} aria-hidden="true"></i>
                                </span>
                                <span>{c.name}</span>
                            </Link>
                        ))}
                    </div>
                </section>

                <FlashDeals deals={deals} loading={loading} />

                {/* Mais vendidos */}
                {(loading || bestSellers.length > 0) && (
                    <section className="dz-section mb-3" aria-labelledby="best-title">
                        <div className="dz-section__head">
                            <h2 id="best-title" className="dz-section__title"><i className="bi bi-fire text-danger me-1"></i>Mais vendidos</h2>
                            <Link to="/search?sort=best_selling" className="dz-link-more">Ver mais <i className="bi bi-chevron-right"></i></Link>
                        </div>
                        <div className="dz-rail">
                            {loading
                                ? Array.from({ length: 6 }).map((_, i) => <ProductCardSkeleton key={i} />)
                                : bestSellers.map((p) => <ProductCard key={p.id} product={p} />)}
                        </div>
                    </section>
                )}

                {/* Lojas */}
                {stores.length > 0 && (
                    <section className="dz-section mb-3" aria-labelledby="stores-title">
                        <div className="dz-section__head">
                            <h2 id="stores-title" className="dz-section__title">Lojas Oficiais</h2>
                            <Link to="/stores" className="dz-link-more">Todas as lojas <i className="bi bi-chevron-right"></i></Link>
                        </div>
                        <div className="row row-cols-2 row-cols-md-3 row-cols-xl-6 g-3">
                            {stores.map((s) => (
                                <div className="col" key={s.id}>
                                    <Link to={`/store/${s.id}`} className="dz-store-card">
                                        <img src={s.logoUrl || PLACEHOLDER_IMG} alt="" className="dz-avatar" onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMG)} />
                                        <strong className="small text-truncate w-100">{s.name}</strong>
                                        <small className="text-muted"><i className="bi bi-geo-alt"></i> {s.city}</small>
                                        <small className="d-flex gap-2 align-items-center">
                                            {s.rating ? <span className="dz-rating"><i className="bi bi-star-fill"></i> {s.rating.toFixed(1)}</span> : <span className="text-muted">Nova</span>}
                                            <span className="text-muted">· {s.productCount} produtos</span>
                                        </small>
                                    </Link>
                                </div>
                            ))}
                        </div>
                    </section>
                )}

                {/* Feed */}
                <section aria-labelledby="feed-title">
                    <div className="d-flex align-items-center justify-content-center gap-2 my-4">
                        <span className="flex-grow-1 border-top"></span>
                        <h2 id="feed-title" className="dz-section__title px-2"><i className="bi bi-heart-fill text-danger me-2"></i>Recomendados para si</h2>
                        <span className="flex-grow-1 border-top"></span>
                    </div>
                    <ProductGrid products={feed.items} loading={loading} />
                    {!loading && feed.items.length === 0 && (
                        <div className="dz-section text-center py-5 text-muted">Ainda não há produtos publicados.</div>
                    )}
                    {feed.page < feed.pages && (
                        <div className="text-center mt-4">
                            <button className="btn btn-dz-outline px-5" onClick={loadMore} disabled={loadingMore}>
                                {loadingMore ? <span className="spinner-border spinner-border-sm me-2" /> : null}
                                Ver mais produtos
                            </button>
                        </div>
                    )}
                </section>
            </div>
        </div>
    );
}

export default Home;
