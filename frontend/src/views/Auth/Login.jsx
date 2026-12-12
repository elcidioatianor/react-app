import { useState } from "react";
import { Link, useNavigate, useLocation, Navigate } from "react-router-dom";
import { useAuthContext } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { AuthShell } from "../../components/AuthShell";
import { PasswordInput } from "../../components/PasswordInput";
import { GoogleButton } from "../../components/GoogleButton";
import { homeForRole } from "../../services/roles";

function destination(state, role) {
    const f = state?.from;
    const from = typeof f === "string" ? f : f?.pathname ? f.pathname + (f.search || "") : null;
    return from && from !== "/login" ? from : homeForRole(role);
}

export function Login() {
    const [form, setForm] = useState({ credential: "", password: "" });
    const [errors, setErrors] = useState({});
    const [formError, setFormError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const { login, isAuthenticated, user } = useAuthContext();
    const { addNotification } = useNotification();
    const navigate = useNavigate();
    const location = useLocation();

    if (isAuthenticated && !submitting) return <Navigate to={destination(location.state, user?.role)} replace />;

    const set = (e) => {
        setForm((f) => ({ ...f, [e.target.name]: e.target.value }));
        setErrors((x) => ({ ...x, [e.target.name]: "" }));
        setFormError("");
    };

    const submit = async (e) => {
        e.preventDefault();
        const errs = {};
        if (!form.credential.trim()) errs.credential = "Indique o seu telemóvel ou e-mail";
        if (!form.password) errs.password = "Indique a senha";
        setErrors(errs);
        if (Object.keys(errs).length) return;

        setSubmitting(true);
        const res = await login({ credential: form.credential.trim(), password: form.password });
        setSubmitting(false);
        if (res.done) {
            addNotification(`Olá, ${res.user?.name?.split(" ")[0] || ""}!`, "success");
            navigate(destination(location.state, res.user?.role), { replace: true });
        } else {
            setFormError(res.error);
        }
    };

    return (
        <AuthShell
            title="Entrar"
            subtitle="Bem-vindo de volta à DUBANING"
            heading="Compre e venda em todo o Moçambique"
            footer={<>Ao continuar, aceita os <Link to="/legal/terms">Termos e Condições</Link> e a <Link to="/legal/privacy">Política de Privacidade</Link>.</>}
        >
            {location.state?.message && <div className="alert alert-info small py-2">{location.state.message}</div>}
            {formError && <div className="alert alert-danger small py-2" role="alert"><i className="bi bi-exclamation-circle me-2"></i>{formError}</div>}
            <form onSubmit={submit} noValidate>
                <div className="dz-field">
                    <label htmlFor="credential">Telemóvel ou e-mail</label>
                    <input id="credential" name="credential" className={`form-control ${errors.credential ? "is-invalid" : ""}`} value={form.credential} onChange={set} placeholder="84 123 4567 ou nome@email.com" autoComplete="username" inputMode="email" autoFocus />
                    {errors.credential && <div className="invalid-feedback">{errors.credential}</div>}
                </div>
                <PasswordInput label="Senha" value={form.password} onChange={set} error={errors.password} />
                <div className="text-end mb-4" style={{ marginTop: -6 }}>
                    <Link to="/forgot-password" state={{ credential: form.credential }} className="small fw-semibold text-decoration-none" style={{ color: "var(--dz-orange)" }}>Esqueceu a senha?</Link>
                </div>
                <button type="submit" className="btn btn-dz btn-lg w-100" disabled={submitting}>
                    {submitting ? <><span className="spinner-border spinner-border-sm me-2" />A entrar…</> : "Entrar"}
                </button>
            </form>
            <GoogleButton text="signin_with" from={typeof location.state?.from === "string" ? location.state.from : location.state?.from?.pathname} onError={setFormError} />
            <hr className="my-4" />
            <p className="text-center mb-0 small">
                Ainda não tem conta? <Link to="/register" state={location.state} className="fw-bold text-decoration-none" style={{ color: "var(--dz-orange)" }}>Criar conta grátis</Link>
            </p>
        </AuthShell>
    );
}

export default Login;
