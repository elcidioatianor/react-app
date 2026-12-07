import { useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useAuthContext } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { AuthShell } from "../../components/AuthShell";
import { PasswordInput } from "../../components/PasswordInput";
import { http, errorMessage } from "../../services/api";
import { homeForRole } from "../../services/roles";

const PERKS = [
    { icon: "bi-chat-dots", title: "Código por SMS", text: "Enviamos um código de 6 dígitos para o telemóvel da conta." },
    { icon: "bi-clock-history", title: "Válido 15 minutos", text: "Se expirar, peça um novo código." },
    { icon: "bi-shield-lock", title: "Nunca partilhe o código", text: "A DUBANING nunca lhe pede o código por telefone." },
];

function OtpInput({ value, onChange, disabled }) {
    const refs = useRef([]);
    const digits = value.padEnd(6, " ").split("").slice(0, 6);
    const setAt = (i, d) => {
        const arr = value.padEnd(6, " ").split("");
        arr[i] = d || " ";
        onChange(arr.join("").replace(/\s+$/, ""));
    };
    return (
        <div className="dz-otp" onPaste={(e) => {
            const p = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (p) { e.preventDefault(); onChange(p); refs.current[Math.min(p.length, 5)]?.focus(); }
        }}>
            {digits.map((d, i) => (
                <input
                    key={i}
                    ref={(el) => (refs.current[i] = el)}
                    inputMode="numeric"
                    autoComplete={i === 0 ? "one-time-code" : "off"}
                    maxLength={1}
                    value={d.trim()}
                    disabled={disabled}
                    aria-label={`Dígito ${i + 1}`}
                    onChange={(e) => {
                        const v = e.target.value.replace(/\D/g, "").slice(-1);
                        setAt(i, v);
                        if (v && i < 5) refs.current[i + 1]?.focus();
                    }}
                    onKeyDown={(e) => {
                        if (e.key === "Backspace" && !d.trim() && i > 0) refs.current[i - 1]?.focus();
                    }}
                />
            ))}
        </div>
    );
}

export function ForgotPassword() {
    const location = useLocation();
    const navigate = useNavigate();
    const { loginWithSession } = useAuthContext();
    const { addNotification } = useNotification();
    const [step, setStep] = useState(1);
    const [credential, setCredential] = useState(location.state?.credential || "");
    const [sent, setSent] = useState(null);
    const [code, setCode] = useState("");
    const [pwd, setPwd] = useState({ password: "", confirm: "" });
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const [cooldown, setCooldown] = useState(0);

    const startCooldown = () => {
        setCooldown(60);
        const t = setInterval(() => setCooldown((c) => { if (c <= 1) { clearInterval(t); return 0; } return c - 1; }), 1000);
    };

    const requestCode = async (e) => {
        e?.preventDefault();
        if (!credential.trim()) return setError("Indique o telemóvel ou e-mail da conta.");
        setBusy(true); setError("");
        try {
            const res = await http.post("/auth/forgot", { credential: credential.trim() });
            setSent(res);
            setCode("");
            setStep(2);
            startCooldown();
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const verifyCode = async (e) => {
        e.preventDefault();
        if (code.length !== 6) return setError("Introduza os 6 dígitos do código.");
        setBusy(true); setError("");
        try {
            await http.post("/auth/reset", { credential: credential.trim(), code });
            setStep(3);
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const resetPassword = async (e) => {
        e.preventDefault();
        if (pwd.password.length < 8 || !/[A-Za-z]/.test(pwd.password) || !/\d/.test(pwd.password)) return setError("A senha deve ter pelo menos 8 caracteres, com letras e números.");
        if (pwd.password !== pwd.confirm) return setError("As senhas não coincidem.");
        setBusy(true); setError("");
        try {
            const res = await http.post("/auth/reset", { credential: credential.trim(), code, newPassword: pwd.password });
            loginWithSession(res.user);
            addNotification("Senha redefinida. Sessão iniciada.", "success");
            navigate(homeForRole(res.user?.role), { replace: true });
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    const titles = { 1: "Recuperar senha", 2: "Introduza o código", 3: "Nova senha" };
    const subtitles = {
        1: "Indique o telemóvel ou e-mail associado à sua conta.",
        2: sent ? `Enviámos um código de 6 dígitos ${sent.channel === "email" ? "para" : "por SMS para"} ${sent.destination}.` : "",
        3: "Escolha uma senha nova que não use noutros sites.",
    };

    return (
        <AuthShell title={titles[step]} subtitle={subtitles[step]} heading="Recupere o acesso à sua conta" perks={PERKS}
            footer={<Link to="/login" className="text-decoration-none"><i className="bi bi-arrow-left me-1"></i>Voltar ao login</Link>}>
            <div className="dz-steps" aria-hidden="true">{[1, 2, 3].map((s) => <span key={s} className={s <= step ? "on" : ""} />)}</div>
            {error && <div className="alert alert-danger small py-2" role="alert">{error}</div>}

            {step === 1 && (
                <form onSubmit={requestCode} noValidate>
                    <div className="dz-field">
                        <label htmlFor="credential">Telemóvel ou e-mail</label>
                        <input id="credential" className="form-control" value={credential} onChange={(e) => { setCredential(e.target.value); setError(""); }} placeholder="84 123 4567" autoComplete="username" autoFocus />
                    </div>
                    <button className="btn btn-dz btn-lg w-100" disabled={busy}>
                        {busy ? <span className="spinner-border spinner-border-sm me-2" /> : null}Enviar código
                    </button>
                </form>
            )}

            {step === 2 && (
                <form onSubmit={verifyCode} noValidate>
                    {sent?.devCode && (
                        <div className="dz-devnote mb-3">
                            <i className="bi bi-tools me-1"></i><strong>Modo de desenvolvimento:</strong> o envio de SMS ainda não está ligado. Código: <strong>{sent.devCode}</strong>
                        </div>
                    )}
                    <OtpInput value={code} onChange={(v) => { setCode(v); setError(""); }} disabled={busy} />
                    <button className="btn btn-dz btn-lg w-100 mt-4" disabled={busy || code.length !== 6}>
                        {busy ? <span className="spinner-border spinner-border-sm me-2" /> : null}Verificar código
                    </button>
                    <div className="d-flex justify-content-between mt-3 small">
                        <button type="button" className="btn btn-link p-0 text-decoration-none" onClick={() => { setStep(1); setError(""); }}>Alterar número</button>
                        <button type="button" className="btn btn-link p-0 text-decoration-none" disabled={cooldown > 0 || busy} onClick={requestCode}>
                            {cooldown > 0 ? `Reenviar em ${cooldown}s` : "Reenviar código"}
                        </button>
                    </div>
                </form>
            )}

            {step === 3 && (
                <form onSubmit={resetPassword} noValidate>
                    <PasswordInput label="Nova senha" name="password" value={pwd.password} onChange={(e) => setPwd((p) => ({ ...p, password: e.target.value }))} showStrength autoComplete="new-password" />
                    <PasswordInput label="Confirmar nova senha" name="confirm" value={pwd.confirm} onChange={(e) => setPwd((p) => ({ ...p, confirm: e.target.value }))} autoComplete="new-password" />
                    <button className="btn btn-dz btn-lg w-100" disabled={busy}>
                        {busy ? <span className="spinner-border spinner-border-sm me-2" /> : null}Guardar e entrar
                    </button>
                </form>
            )}
        </AuthShell>
    );
}

export default ForgotPassword;
