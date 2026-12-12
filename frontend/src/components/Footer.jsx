import { Link } from "react-router-dom";
import { CATEGORIES } from "../constants/catalog";
import { BrandMark } from "./BrandMark";

export function Footer() {
    return (
        <footer className="dz-footer mt-5">
            <div className="container py-5">
                <div className="row g-4">
                    <div className="col-lg-3 col-md-6">
                        <Link to="/" className="dz-logo d-inline-flex mb-3" aria-label="DUBANING">
                            <BrandMark size="1.25em" /><span>DUBA</span><span style={{ color: "#fff" }}>NING</span>
                        </Link>
                        <p className="small mb-3" style={{ color: "#94A3B8" }}>
                            O marketplace de Moçambique. Compre e venda com segurança, pague com carteira móvel e receba em casa.
                        </p>
                        <div className="d-flex gap-3 fs-5">
                            <a href="https://facebook.com" target="_blank" rel="noreferrer" aria-label="Facebook"><i className="bi bi-facebook"></i></a>
                            <a href="https://instagram.com" target="_blank" rel="noreferrer" aria-label="Instagram"><i className="bi bi-instagram"></i></a>
                            <a href="https://wa.me/" target="_blank" rel="noreferrer" aria-label="WhatsApp"><i className="bi bi-whatsapp"></i></a>
                            <a href="https://linkedin.com" target="_blank" rel="noreferrer" aria-label="LinkedIn"><i className="bi bi-linkedin"></i></a>
                        </div>
                    </div>

                    <div className="col-lg-2 col-md-3 col-6">
                        <h6>Comprar</h6>
                        <ul className="list-unstyled d-grid gap-2">
                            <li><Link to="/how-to-buy">Como comprar</Link></li>
                            <li><Link to="/payments">Pagamentos</Link></li>
                            <li><Link to="/shipping">Entregas</Link></li>
                            <li><Link to="/buyer-protection">Proteção do Comprador</Link></li>
                            <li><Link to="/search?deals=1&sort=discount">Ofertas</Link></li>
                        </ul>
                    </div>

                    <div className="col-lg-2 col-md-3 col-6">
                        <h6>Vender</h6>
                        <ul className="list-unstyled d-grid gap-2">
                            <li><Link to="/sell">Vender na DUBANING</Link></li>
                            <li><Link to="/seller/dashboard">Centro do Vendedor</Link></li>
                            <li><Link to="/partners/logistics">Parceiros de entrega</Link></li>
                            <li><Link to="/fees">Taxas & Comissões</Link></li>
                            <li><Link to="/stores">Lojas</Link></li>
                        </ul>
                    </div>

                    <div className="col-lg-2 col-md-3 col-6">
                        <h6>Apoio</h6>
                        <ul className="list-unstyled d-grid gap-2">
                            <li><Link to="/help">Central de Ajuda</Link></li>
                            <li><Link to="/track">Rastrear encomenda</Link></li>
                            <li><Link to="/faq">Perguntas frequentes</Link></li>
                            <li><Link to="/contact">Contacto</Link></li>
                            <li><Link to="/about">Sobre nós</Link></li>
                        </ul>
                    </div>

                    <div className="col-lg-3 col-md-3 col-6">
                        <h6>Categorias populares</h6>
                        <ul className="list-unstyled d-grid gap-2">
                            {CATEGORIES.slice(0, 5).map((c) => (
                                <li key={c.slug}><Link to={`/search?category=${c.slug}`}>{c.name}</Link></li>
                            ))}
                        </ul>
                    </div>
                </div>

                <div className="d-flex flex-wrap gap-2 mt-4 align-items-center">
                    <span className="small me-2" style={{ color: "#94A3B8" }}>Pagamentos aceites:</span>
                    <span className="dz-pay-badge"><i className="bi bi-phone"></i>M-Pesa</span>
                    <span className="dz-pay-badge"><i className="bi bi-phone"></i>e-Mola</span>
                    <span className="dz-pay-badge"><i className="bi bi-phone"></i>mKesh</span>
                    <span className="dz-pay-badge"><i className="bi bi-cash-coin"></i>Pagamento na entrega</span>
                </div>

                <hr className="my-4" style={{ borderColor: "#334155" }} />

                <div className="d-flex flex-column flex-md-row justify-content-between gap-2 small" style={{ color: "#94A3B8" }}>
                    <span>© {new Date().getFullYear()} DUBANING · Maputo, Moçambique</span>
                    <div className="d-flex gap-3">
                        <Link to="/legal/terms">Termos & Condições</Link>
                        <Link to="/legal/privacy">Privacidade</Link>
                    </div>
                </div>
            </div>
        </footer>
    );
}

export default Footer;
