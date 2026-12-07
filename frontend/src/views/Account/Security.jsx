import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { http, errorMessage } from "../../services/api";
import { useAuthContext } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { PasswordInput } from "../../components/PasswordInput";
import { formatDateTime } from "../../services/orders";
import { formatPhone } from "../../services/format";

export function AccountSecurity() {
    const { user, logout } = useAuthContext();
    const { addNotification } = useNotification();
    const navigate = useNavigate();
    const [form, setForm] = useState({ currentPassword: "", newPassword: "", confirm: "" });
    const [error, setError] = useState("");
    const [busy, setBusy] = useState(false);
    const set = (e) => { setForm((f) => ({ ...f, [e.target.name]: e.target.value })); setError(""); };

    const submit = async (e) => {
        e.preventDefault();
        if (form.newPassword !== form.confirm) return setError("As senhas novas não coincidem.");
        setBusy(true);
        try {
            await http.put("/auth/password", { currentPassword: form.currentPassword, newPassword: form.newPassword });
            addNotification("Senha alterada. Outras sessões foram terminadas.", "success");
            setForm({ currentPassword: "", newPassword: "", confirm: "" });
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="d-grid gap-3">
            <div className="dz-page-head mb-0"><div><h1>Segurança</h1><p>Proteja a sua conta e os seus pagamentos.</p></div></div>

            <div className="row g-3">
                <div className="col-lg-7">
                    <form className="dz-panel" onSubmit={submit} noValidate>
                        <div className="dz-panel__head"><h2><i className="bi bi-key me-2"></i>Alterar senha</h2></div>
                        <div className="dz-panel__body">
                            {error && <div className="alert alert-danger small py-2">{error}</div>}
                            <PasswordInput label="Senha actual" name="currentPassword" value={form.currentPassword} onChange={set} autoComplete="current-password" />
                            <PasswordInput label="Nova senha" name="newPassword" value={form.newPassword} onChange={set} showStrength autoComplete="new-password" placeholder="Mínimo 8 caracteres, letras e números" />
                            <PasswordInput label="Confirmar nova senha" name="confirm" value={form.confirm} onChange={set} autoComplete="new-password" />
                            <button className="btn btn-dz px-4" disabled={busy || !form.currentPassword || !form.newPassword}>
                                {busy && <span className="spinner-border spinner-border-sm me-2" />}Alterar senha
                            </button>
                        </div>
                    </form>
                </div>
                <div className="col-lg-5 d-grid gap-3 align-content-start">
                    <div className="dz-panel">
                        <div className="dz-panel__head"><h2><i className="bi bi-person-check me-2"></i>Acesso à conta</h2></div>
                        <div className="dz-panel__body small d-grid gap-2">
                            <div className="d-flex justify-content-between"><span className="text-muted">Telemóvel</span><strong>{formatPhone(user?.phone)}</strong></div>
                            <div className="d-flex justify-content-between"><span className="text-muted">E-mail</span><strong>{user?.email || "—"}</strong></div>
                            <div className="d-flex justify-content-between"><span className="text-muted">Google</span><strong>{user?.googleLinked ? <><i className="bi bi-check-circle text-success me-1"></i>Ligado</> : "Não ligado"}</strong></div>
                            <div className="d-flex justify-content-between"><span className="text-muted">Último acesso</span><strong>{formatDateTime(user?.lastLoginAt)}</strong></div>
                        </div>
                    </div>
                    <div className="dz-panel">
                        <div className="dz-panel__head"><h2><i className="bi bi-lightbulb me-2"></i>Dicas de segurança</h2></div>
                        <ul className="dz-panel__body small mb-0 ps-4">
                            <li>A DUBANING nunca lhe pede a senha ou o código SMS por telefone.</li>
                            <li>Pague apenas dentro da plataforma — nunca transfira directamente ao vendedor.</li>
                            <li>Só entregue o código de entrega ao estafeta depois de receber a encomenda.</li>
                        </ul>
                    </div>
                    <button className="btn btn-outline-danger" onClick={async () => { await logout(); navigate("/login"); }}>
                        <i className="bi bi-box-arrow-left me-1"></i>Terminar sessão neste dispositivo
                    </button>
                </div>
            </div>
        </div>
    );
}

export default AccountSecurity;
