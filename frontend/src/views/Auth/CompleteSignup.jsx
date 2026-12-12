import { useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";
import { AuthShell } from "../../components/AuthShell";
import { useAuthContext } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { http, errorMessage } from "../../services/api";
import { getCarrier } from "../../services/format";
import { homeForRole } from "../../services/roles";

/** Depois do Google: pede o telemóvel (necessário para entregas e pagamentos móveis). */
export function CompleteSignup() {
    const { state } = useLocation();
    const navigate = useNavigate();
    const { loginWithSession } = useAuthContext();
    const { addNotification } = useNotification();
    const [phone, setPhone] = useState("");
    const [role, setRole] = useState("client");
    const [accept, setAccept] = useState(false);
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);

    if (!state?.signupToken) return <Navigate to="/login" replace />;
    const p = state.profile || {};

    const submit = async (e) => {
        e.preventDefault();
        if (!getCarrier(phone)) return setError("Número inválido. Use Vodacom (84/85), Movitel (86/87) ou Tmcel (82/83).");
        if (!accept) return setError("É necessário aceitar os termos.");
        setBusy(true);
        setError("");
        try {
            const res = await http.post("/auth/google/complete", { signupToken: state.signupToken, phone, role, acceptTerms: true });
            loginWithSession(res.user);
            addNotification("Conta criada. Bem-vindo!", "success");
            navigate(role === "seller" ? "/account/sell" : state.from || homeForRole(res.user?.role), { replace: true });
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <AuthShell title="Só mais um passo" subtitle="Indique o seu telemóvel para receber actualizações das entregas e pagar com carteira móvel."
            footer={<Link to="/login">Cancelar e voltar</Link>}>
            <div className="d-flex align-items-center gap-3 p-3 rounded-3 mb-3" style={{ background: "var(--dz-bg)" }}>
                {p.picture ? <img src={p.picture} alt="" className="rounded-circle" width="44" height="44" referrerPolicy="no-referrer" /> : <span className="dz-avatar-sm">{(p.name || "?")[0]}</span>}
                <div className="min-w-0"><div className="fw-bold text-truncate">{p.name}</div><small className="text-muted text-truncate d-block">{p.email || "Conta Google"}</small></div>
                <i className="bi bi-google ms-auto text-muted"></i>
            </div>
            {error && <div className="alert alert-danger small py-2">{error}</div>}
            <form onSubmit={submit} noValidate>
                <div className="dz-role-pick mb-3">
                    <div><input type="radio" id="cs-client" name="role" checked={role === "client"} onChange={() => setRole("client")} /><label htmlFor="cs-client"><i className="bi bi-bag fs-5"></i>Quero comprar</label></div>
                    <div><input type="radio" id="cs-seller" name="role" checked={role === "seller"} onChange={() => setRole("seller")} /><label htmlFor="cs-seller"><i className="bi bi-shop fs-5"></i>Quero vender</label></div>
                </div>
                <div className="dz-field">
                    <label htmlFor="cs-phone">Telemóvel</label>
                    <div className="input-group">
                        <span className="input-group-text bg-light">+258</span>
                        <input id="cs-phone" type="tel" inputMode="numeric" className="form-control" style={{ minHeight: 46 }} value={phone} onChange={(e) => { setPhone(e.target.value); setError(""); }} placeholder="84 123 4567" autoComplete="tel-national" autoFocus />
                    </div>
                    {getCarrier(phone) && <small className="text-success"><i className="bi bi-check-circle me-1"></i>{getCarrier(phone)}</small>}
                </div>
                <div className="form-check mb-4">
                    <input className="form-check-input" type="checkbox" id="cs-terms" checked={accept} onChange={(e) => setAccept(e.target.checked)} />
                    <label className="form-check-label small" htmlFor="cs-terms">Li e aceito os <Link to="/legal/terms" target="_blank">Termos</Link> e a <Link to="/legal/privacy" target="_blank">Privacidade</Link></label>
                </div>
                <button className="btn btn-dz btn-lg w-100" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Criar conta</button>
            </form>
        </AuthShell>
    );
}

export default CompleteSignup;
