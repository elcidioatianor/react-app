import { useState } from "react";
import { Link, useNavigate, useLocation, Navigate } from "react-router-dom";
import { useAuthContext } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { AuthShell } from "../../components/AuthShell";
import { PasswordInput } from "../../components/PasswordInput";
import { GoogleButton } from "../../components/GoogleButton";
import { getCarrier } from "../../services/format";

const PERKS = [
    { icon: "bi-lightning-charge", title: "Registo em 1 minuto", text: "Só precisa do número de telemóvel. O e-mail é opcional." },
    { icon: "bi-shop", title: "Venda sem mensalidades", text: "Abra a sua loja grátis e pague apenas comissão quando vender." },
    { icon: "bi-geo-alt", title: "Todo o Moçambique", text: "Do Rovuma ao Maputo, com entregas e pontos de recolha." },
];

export function Register() {
    const location = useLocation();
    const [form, setForm] = useState({
        name: "", phone: "", email: "", password: "", confirmPassword: "",
        role: location.state?.role === "seller" || new URLSearchParams(location.search).get("role") === "seller" ? "seller" : "client", acceptTerms: false,
    });
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const { register, isAuthenticated } = useAuthContext();
    const { addNotification } = useNotification();
    const navigate = useNavigate();

    if (isAuthenticated && !submitting) return <Navigate to="/" replace />;

    const set = (e) => {
        const { name, value, type, checked } = e.target;
        setForm((f) => ({ ...f, [name]: type === "checkbox" ? checked : value }));
        setErrors((x) => ({ ...x, [name]: "" }));
        setFormError("");
    };

    const validate = () => {
        const e = {};
        if (form.name.trim().length < 2) e.name = "Indique o seu nome completo";
        if (!getCarrier(form.phone)) e.phone = "Número inválido. Use um número Vodacom (84/85), Movitel (86/87) ou Tmcel (82/83)";
        if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) e.email = "E-mail inválido";
        if (form.password.length < 8) e.password = "Mínimo 8 caracteres";
        else if (!/[A-Za-z]/.test(form.password) || !/\d/.test(form.password)) e.password = "Use letras e números";
        if (form.confirmPassword !== form.password) e.confirmPassword = "As senhas não coincidem";
        if (!form.acceptTerms) e.acceptTerms = "É necessário aceitar os termos";
        setErrors(e);
        return !Object.keys(e).length;
    };

    const submit = async (e) => {
        e.preventDefault();
        if (!validate()) return;
        setSubmitting(true);
        const res = await register({ name: form.name.trim(), phone: form.phone, email: form.email.trim() || undefined, password: form.password, role: form.role, acceptTerms: form.acceptTerms });
        setSubmitting(false);
        if (res.done) {
            addNotification("Conta criada com sucesso. Bem-vindo!", "success");
            const from = location.state?.from;
            navigate(form.role === "seller" ? "/account/sell" : (typeof from === "string" ? from : from?.pathname) || "/", { replace: true });
        } else {
            setFormError(res.error);
        }
    };

    const carrier = getCarrier(form.phone);

    return (
        <AuthShell
            title="Criar conta"
            subtitle="Grátis e sem complicações"
            heading="Junte-se a milhares de moçambicanos"
            perks={PERKS}
            footer={<>Já tem conta? <Link to="/login" state={location.state} className="fw-bold text-decoration-none" style={{ color: "var(--dz-orange)" }}>Entrar</Link></>}
        >
            {formError && <div className="alert alert-danger small py-2" role="alert"><i className="bi bi-exclamation-circle me-2"></i>{formError}</div>}
            <form onSubmit={submit} noValidate>
                <fieldset className="mb-3">
                    <legend className="visually-hidden">Tipo de conta</legend>
                    <div className="dz-role-pick">
                        <div>
                            <input type="radio" id="role-client" name="role" value="client" checked={form.role === "client"} onChange={set} />
                            <label htmlFor="role-client"><i className="bi bi-bag fs-5"></i>Quero comprar</label>
                        </div>
                        <div>
                            <input type="radio" id="role-seller" name="role" value="seller" checked={form.role === "seller"} onChange={set} />
                            <label htmlFor="role-seller"><i className="bi bi-shop fs-5"></i>Quero vender</label>
                        </div>
                    </div>
                </fieldset>

                <div className="dz-field">
                    <label htmlFor="name">Nome completo</label>
                    <input id="name" name="name" className={`form-control ${errors.name ? "is-invalid" : ""}`} value={form.name} onChange={set} autoComplete="name" placeholder="Ex.: Ana Macuácua" />
                    {errors.name && <div className="invalid-feedback">{errors.name}</div>}
                </div>
                <div className="dz-field">
                    <label htmlFor="phone">Telemóvel</label>
                    <div className="input-group">
                        <span className="input-group-text bg-light">+258</span>
                        <input id="phone" name="phone" type="tel" inputMode="numeric" className={`form-control ${errors.phone ? "is-invalid" : ""}`} value={form.phone} onChange={set} autoComplete="tel-national" placeholder="84 123 4567" style={{ minHeight: 46 }} />
                    </div>
                    {carrier && !errors.phone && <small className="text-success"><i className="bi bi-check-circle me-1"></i>{carrier}</small>}
                    {errors.phone && <div className="invalid-feedback">{errors.phone}</div>}
                </div>
                <div className="dz-field">
                    <label htmlFor="email">E-mail <span className="text-muted fw-normal">(opcional)</span></label>
                    <input id="email" name="email" type="email" className={`form-control ${errors.email ? "is-invalid" : ""}`} value={form.email} onChange={set} autoComplete="email" placeholder="nome@email.com" />
                    {errors.email && <div className="invalid-feedback">{errors.email}</div>}
                </div>
                <PasswordInput label="Senha" name="password" value={form.password} onChange={set} error={errors.password} showStrength autoComplete="new-password" placeholder="Mínimo 8 caracteres, letras e números" />
                <PasswordInput label="Confirmar senha" name="confirmPassword" value={form.confirmPassword} onChange={set} error={errors.confirmPassword} autoComplete="new-password" />

                <div className="form-check mb-4">
                    <input className={`form-check-input ${errors.acceptTerms ? "is-invalid" : ""}`} type="checkbox" id="acceptTerms" name="acceptTerms" checked={form.acceptTerms} onChange={set} />
                    <label className="form-check-label small" htmlFor="acceptTerms">
                        Li e aceito os <Link to="/legal/terms" target="_blank">Termos e Condições</Link> e a <Link to="/legal/privacy" target="_blank">Política de Privacidade</Link>
                    </label>
                    {errors.acceptTerms && <div className="invalid-feedback">{errors.acceptTerms}</div>}
                </div>

                <button type="submit" className="btn btn-dz btn-lg w-100" disabled={submitting}>
                    {submitting ? <><span className="spinner-border spinner-border-sm me-2" />A criar conta…</> : "Criar conta"}
                </button>
            </form>
            <GoogleButton text="signup_with" onError={setFormError} />
        </AuthShell>
    );
}

export default Register;
