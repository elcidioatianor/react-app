import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuthContext } from "../contexts/AuthContext";
import { useCart } from "../hooks/useCart";
import { cartCount, cartTotal } from "../services/cart";
import { formatCurrency } from "../services/format";
import { CATEGORIES } from "../constants/catalog";
import { NotificationBell } from "./NotificationBell";
import { usePlatform } from "../services/platform";
import { BrandMark } from "./BrandMark";

export function Navbar() {
    const { user, isAuthenticated, logout } = useAuthContext();
    const platform = usePlatform();
    const navigate = useNavigate();
    const location = useLocation();
    const [params] = useSearchParams();
    const cart = useCart();
    const [query, setQuery] = useState(params.get("q") || "");
    const [category, setCategory] = useState(params.get("category") || "");
    const [menuOpen, setMenuOpen] = useState(false);
    const menuRef = useRef(null);

    // Manter a pesquisa sincronizada com o URL (ex.: ao voltar atrás)
    useEffect(() => {
        if (location.pathname === "/search") {
            setQuery(params.get("q") || "");
            setCategory(params.get("category") || "");
        }
    }, [location.pathname, params]);

    useEffect(() => setMenuOpen(false), [location.pathname]);

    useEffect(() => {
        const close = (e) => menuRef.current && !menuRef.current.contains(e.target) && setMenuOpen(false);
        document.addEventListener("mousedown", close);
        return () => document.removeEventListener("mousedown", close);
    }, []);

    const handleSearch = (e) => {
        e.preventDefault();
        const next = new URLSearchParams();
        if (query.trim()) next.set("q", query.trim());
        if (category) next.set("category", category);
        navigate(`/search?${next.toString()}`);
    };

    const handleLogout = async () => {
        setMenuOpen(false);
        await logout();
        navigate("/");
    };

    const firstName = user?.name?.split(" ")[0];
    const isSeller = user?.role === "seller" || user?.role === "admin";
    const activeCategory = location.pathname === "/search" ? params.get("category") : null;

    return (
        <header className="dz-header">
            {platform.announcement && (
                <div className="dz-announce" role="status">
                    <i className="bi bi-megaphone me-2" aria-hidden="true"></i>
                    {platform.announcementLink
                        ? (/^https?:/.test(platform.announcementLink)
                            ? <a href={platform.announcementLink} target="_blank" rel="noreferrer">{platform.announcement} <i className="bi bi-arrow-right"></i></a>
                            : <Link to={platform.announcementLink}>{platform.announcement} <i className="bi bi-arrow-right"></i></Link>)
                        : platform.announcement}
                </div>
            )}
            <div className="dz-topbar d-none d-lg-block">
                <div className="container d-flex justify-content-between align-items-center py-1">
                    <div className="d-flex gap-3">
                        <span><i className="bi bi-truck me-1"></i>Entregas em todas as 11 províncias</span>
                        <span className="opacity-50">|</span>
                        <span><i className="bi bi-phone me-1"></i>Pague com M-Pesa, e-Mola ou mKesh</span>
                    </div>
                    <div className="d-flex gap-3">
                        <Link to={isSeller ? "/seller/dashboard" : "/sell"}>{isSeller ? "Centro do Vendedor" : "Vender na DUBANING"}</Link>
                        <Link to="/track"><i className="bi bi-geo-alt me-1"></i>Rastrear encomenda</Link>
                        <Link to="/help">Ajuda</Link>
                        <span>MZN · Português</span>
                    </div>
                </div>
            </div>

            <div className="container py-2 py-lg-3">
                <div className="d-flex align-items-center gap-3 gap-lg-4">
                    <Link to="/" className="dz-logo flex-shrink-0" aria-label="DUBANING — página inicial">
                        <BrandMark size="1.25em" /><span>DUBA</span><span>NING</span>
                    </Link>

                    <form className="dz-search flex-grow-1 d-none d-md-flex" onSubmit={handleSearch} role="search">
                        <select aria-label="Categoria" value={category} onChange={(e) => setCategory(e.target.value)} className="d-none d-lg-block">
                            <option value="">Todas as categorias</option>
                            {CATEGORIES.map((c) => <option key={c.slug} value={c.slug}>{c.name}</option>)}
                        </select>
                        <input
                            type="search"
                            aria-label="Pesquisar produtos"
                            placeholder="Pesquisar capulanas, telemóveis, arroz de Chókwè…"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                        />
                        <button type="submit" aria-label="Pesquisar"><i className="bi bi-search"></i></button>
                    </form>

                    <div className="d-flex align-items-center gap-2 gap-lg-3 ms-auto ms-md-0 flex-shrink-0">
                        <div className="position-relative" ref={menuRef}>
                            <button type="button" className="dz-action" onClick={() => setMenuOpen((o) => !o)} aria-expanded={menuOpen} aria-haspopup="menu">
                                <i className="bi bi-person-circle"></i>
                                <span className="d-none d-lg-block text-start">
                                    <small>{isAuthenticated ? `Olá, ${firstName}` : "Bem-vindo"}</small>
                                    <strong>{isAuthenticated ? "Minha Conta" : "Entrar / Registar"}</strong>
                                </span>
                            </button>
                            {menuOpen && (
                                <div className="dz-menu" role="menu">
                                    {isAuthenticated ? (
                                        <>
                                            <div className="px-3 py-2 border-bottom mb-1">
                                                <div className="fw-bold">{user?.name}</div>
                                                <small className="text-muted">{user?.phone || user?.email}</small>
                                            </div>
                                            <Link to="/account" role="menuitem"><i className="bi bi-person-circle"></i>A minha conta</Link>
                                            <Link to="/account/orders" role="menuitem"><i className="bi bi-bag-check"></i>Os meus pedidos</Link>
                                            <Link to="/account/wishlist" role="menuitem"><i className="bi bi-heart"></i>Favoritos</Link>
                                            <Link to="/account/addresses" role="menuitem"><i className="bi bi-geo-alt"></i>Endereços</Link>
                                            {user?.role === "admin" && <Link to="/admin" role="menuitem"><i className="bi bi-speedometer2"></i>Administração</Link>}
                                            {user?.role === "courier" && <Link to="/courier" role="menuitem"><i className="bi bi-bicycle"></i>As minhas entregas</Link>}
                                            {user?.role === "carrier" && <Link to="/logistics" role="menuitem"><i className="bi bi-truck"></i>Portal da Transportadora</Link>}
                                            {isSeller ? (
                                                <Link to="/seller/dashboard" role="menuitem"><i className="bi bi-shop"></i>Centro do Vendedor</Link>
                                            ) : (
                                                <Link to="/account/sell" role="menuitem"><i className="bi bi-shop"></i>Vender na DUBANING</Link>
                                            )}
                                            <Link to="/track" role="menuitem"><i className="bi bi-geo-alt"></i>Rastrear encomenda</Link>
                                            <button type="button" onClick={handleLogout} role="menuitem" className="text-danger"><i className="bi bi-box-arrow-right"></i>Terminar sessão</button>
                                        </>
                                    ) : (
                                        <div className="p-2">
                                            <Link to="/login" className="btn btn-dz w-100 justify-content-center mb-2">Entrar</Link>
                                            <Link to="/register" className="btn btn-dz-outline w-100 justify-content-center">Criar conta</Link>
                                            <hr className="my-2" />
                                            <Link to="/sell" role="menuitem"><i className="bi bi-shop"></i>Vender na DUBANING</Link>
                                            <Link to="/help" role="menuitem"><i className="bi bi-question-circle"></i>Ajuda</Link>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {isAuthenticated && <NotificationBell className="dz-action px-1" />}

                        <Link to={isAuthenticated ? "/account/orders" : "/track"} className="dz-action d-none d-lg-flex">
                            <i className="bi bi-box-seam"></i>
                            <span><small>Os meus</small><strong>Pedidos</strong></span>
                        </Link>

                        <Link to="/cart" className="dz-action" aria-label={`Carrinho, ${cartCount(cart)} itens`}>
                            <span className="position-relative">
                                <i className="bi bi-cart3"></i>
                                {cartCount(cart) > 0 && <span className="dz-cart-badge">{cartCount(cart)}</span>}
                            </span>
                            <span className="d-none d-lg-block">
                                <small>Carrinho</small>
                                <strong>{formatCurrency(cartTotal(cart))}</strong>
                            </span>
                        </Link>
                    </div>
                </div>

                <form className="dz-search d-flex d-md-none mt-2" onSubmit={handleSearch} role="search">
                    <input type="search" aria-label="Pesquisar produtos" placeholder="O que procura hoje?" value={query} onChange={(e) => setQuery(e.target.value)} />
                    <button type="submit" aria-label="Pesquisar"><i className="bi bi-search"></i></button>
                </form>
            </div>

            <nav className="dz-catbar" aria-label="Categorias">
                <div className="container dz-catbar__inner">
                    <NavLink to="/search?deals=1&sort=discount" className={() => (params.get("deals") && location.pathname === "/search" ? "active fw-bold" : "fw-bold")} style={{ color: "var(--dz-red)" }}>
                        <i className="bi bi-lightning-charge-fill me-1"></i>Ofertas
                    </NavLink>
                    <NavLink to="/search?sort=best_selling" className={() => ""}>Mais vendidos</NavLink>
                    {CATEGORIES.map((c) => (
                        <NavLink key={c.slug} to={`/search?category=${c.slug}`} className={() => (activeCategory === c.slug ? "active" : "")}>
                            {c.name}
                        </NavLink>
                    ))}
                </div>
            </nav>
        </header>
    );
}

export default Navbar;
