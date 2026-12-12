import { Link } from "react-router-dom";
import { BrandMark } from "./BrandMark";

const DEFAULT_PERKS = [
    { icon: "bi-shield-check", title: "Compra protegida", text: "Reembolso se o produto não chegar ou não corresponder ao anúncio." },
    { icon: "bi-phone", title: "M-Pesa, e-Mola e mKesh", text: "Pague com a sua carteira móvel ou na entrega." },
    { icon: "bi-truck", title: "Entrega em todo o país", text: "Motoboy no mesmo dia, transportadora ou ponto de recolha." },
];

/** Layout comum das páginas de autenticação (painel de marca + cartão do formulário). */
export function AuthShell({ title, subtitle, heading = "O marketplace de Moçambique", perks = DEFAULT_PERKS, children, footer }) {
    return (
        <div className="dz-auth">
            <aside className="dz-auth__brand">
                <Link to="/" className="dz-logo position-relative" aria-label="DUBANING — página inicial" style={{ fontSize: "2rem" }}>
                    <BrandMark size="1.25em" /><span>DUBA</span><span>NING</span>
                </Link>
                <div className="position-relative" style={{ zIndex: 1 }}>
                    <h1 className="mb-4">{heading}</h1>
                    {perks.map((p) => (
                        <div className="dz-auth__perk" key={p.title}>
                            <i className={`bi ${p.icon}`} aria-hidden="true"></i>
                            <div>
                                <div className="fw-bold">{p.title}</div>
                                <div className="small opacity-75">{p.text}</div>
                            </div>
                        </div>
                    ))}
                </div>
                <small className="opacity-75 position-relative">© {new Date().getFullYear()} DUBANING · Feito em Moçambique</small>
            </aside>
            <main className="dz-auth__main">
                <div className="w-100" style={{ maxWidth: 440 }}>
                    <div className="text-center mb-4 d-lg-none">
                        <Link to="/" className="dz-logo" style={{ fontSize: "2rem" }}><BrandMark size="1.25em" /><span>DUBA</span><span>NING</span></Link>
                    </div>
                    <div className="dz-auth__card">
                        <h2>{title}</h2>
                        {subtitle && <p className="text-muted mb-4">{subtitle}</p>}
                        {children}
                    </div>
                    {footer && <div className="text-center small text-muted mt-4">{footer}</div>}
                </div>
            </main>
        </div>
    );
}

export default AuthShell;
