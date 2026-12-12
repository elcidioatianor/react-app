import { Link } from "react-router-dom";
import { useAuthContext } from "../../contexts/AuthContext";
import { PLATFORM } from "./content";

const BENEFITS = [
    ["bi-people", "Clientes em todo o país", "Chegue a compradores das 11 províncias sem abrir uma nova loja física."],
    ["bi-phone", "Receba por carteira móvel", "M-Pesa, e-Mola e mKesh — o dinheiro vai direto para a sua carteira."],
    ["bi-file-earmark-text", "Faturas com NUIT", "Emita cotações, faturas e recibos digitais para clientes empresariais."],
    ["bi-graph-up-arrow", "Painel de vendas", "Acompanhe pedidos, stock e faturação num só lugar."],
];

export function Sell() {
    const { isAuthenticated, user } = useAuthContext();
    const isSeller = user?.role === "seller";
    const cta = isSeller ? "/seller/dashboard" : isAuthenticated ? "/account/sell" : "/register?role=seller";

    return (
        <div className="container py-3">
            <section className="dz-sell-cta p-4 p-lg-5 mb-3">
                <div className="position-relative row align-items-center" style={{ zIndex: 1 }}>
                    <div className="col-lg-7">
                        <span className="badge rounded-pill mb-3" style={{ background: "var(--dz-orange)" }}>Para vendedores e PMEs</span>
                        <h1 className="fw-bold text-white" style={{ fontFamily: "Rubik" }}>Venda para todo Moçambique</h1>
                        <p className="lead" style={{ color: "#CBD5E1" }}>Abra a sua loja grátis em 5 minutos. Só paga uma comissão de {PLATFORM.commissionPct}% quando vende.</p>
                        <Link to={cta} className="btn btn-dz btn-lg px-5">{isSeller ? "Ir para o meu painel" : "Candidatar-me a vendedor"}</Link>
                    </div>
                </div>
            </section>

            <div className="row g-3 mb-3">
                {BENEFITS.map(([icon, title, text]) => (
                    <div className="col-md-6 col-lg-3" key={title}>
                        <div className="dz-section h-100">
                            <i className={`bi ${icon} fs-2`} style={{ color: "var(--dz-orange)" }}></i>
                            <h2 className="h6 fw-bold mt-2">{title}</h2>
                            <p className="small text-muted mb-0">{text}</p>
                        </div>
                    </div>
                ))}
            </div>

            <section className="dz-section">
                <h2 className="dz-section__title mb-3">Como funciona</h2>
                <div className="row g-3">
                    {["Crie a sua conta com o número de telemóvel", "Registe a loja: nome, categoria e cidade", "Publique produtos com fotos e preço", "Receba pedidos, entregue e receba o pagamento"].map((s, i) => (
                        <div className="col-md-3" key={s}>
                            <div className="d-flex gap-2">
                                <span className="fw-bold" style={{ color: "var(--dz-orange)", fontFamily: "Rubik", fontSize: "1.5rem" }}>{i + 1}</span>
                                <p className="small mb-0 pt-1">{s}</p>
                            </div>
                        </div>
                    ))}
                </div>
                <p className="small text-muted mt-3 mb-0">Veja as <Link to="/fees">taxas e comissões</Link> ou as <Link to="/faq">perguntas frequentes</Link>.</p>
            </section>
        </div>
    );
}

export default Sell;
