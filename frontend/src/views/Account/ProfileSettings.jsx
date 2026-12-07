import { useState } from "react";
import { Link } from "react-router-dom";
import { http, errorMessage } from "../../services/api";
import { useAuthContext } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { formatPhone, getCarrier } from "../../services/format";
import { ROLE_LABELS } from "../../services/roles";
import { ImageUploader } from "../../components/ImageUploader";

export function ProfileSettings() {
    const { user, updateUser } = useAuthContext();
    const { addNotification } = useNotification();
    const [form, setForm] = useState({ name: user?.name || "", email: user?.email || "", avatarUrl: user?.avatarUrl || "" });
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const set = (e) => { setForm((f) => ({ ...f, [e.target.name]: e.target.value })); setError(""); };
    const initials = (form.name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

    const submit = async (e) => {
        e.preventDefault();
        if (form.name.trim().length < 2) return setError("Indique o seu nome.");
        if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) return setError("E-mail inválido.");
        setBusy(true);
        try {
            const updated = await http.put("/auth/profile", { name: form.name.trim(), email: form.email.trim() || null, avatarUrl: form.avatarUrl.trim() || null });
            updateUser(updated);
            addNotification("Dados actualizados", "success");
        } catch (err) {
            setError(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <div>
            <div className="dz-page-head"><div><h1>Dados pessoais</h1><p>Como aparece para vendedores e estafetas.</p></div></div>
            <form className="dz-panel" onSubmit={submit} noValidate>
                <div className="dz-panel__body">
                    {error && <div className="alert alert-danger small py-2">{error}</div>}
                    <div className="d-flex align-items-center gap-3 mb-4">
                        <span className="dz-avatar-sm" style={{ width: 72, height: 72, fontSize: "1.5rem" }}>
                            {form.avatarUrl ? <img src={form.avatarUrl} alt="" onError={(e) => (e.currentTarget.style.display = "none")} /> : initials}
                        </span>
                        <div>
                            <div className="fw-bold">{user?.name}</div>
                            <span className="dz-chip py-0">{ROLE_LABELS[user?.role]}</span>
                        </div>
                    </div>
                    <div className="row g-3">
                        <div className="col-md-6 dz-field mb-0">
                            <label htmlFor="p-name">Nome completo</label>
                            <input id="p-name" name="name" className="form-control" value={form.name} onChange={set} autoComplete="name" />
                        </div>
                        <div className="col-md-6 dz-field mb-0">
                            <label htmlFor="p-phone">Telemóvel</label>
                            <input id="p-phone" className="form-control" value={formatPhone(user?.phone)} disabled />
                            <small className="text-muted">{getCarrier(user?.phone) || ""} · para alterar contacte o apoio</small>
                        </div>
                        <div className="col-md-6 dz-field mb-0">
                            <label htmlFor="p-email">E-mail</label>
                            <input id="p-email" name="email" type="email" className="form-control" value={form.email} onChange={set} autoComplete="email" placeholder="Para recibos e recuperação de senha" />
                        </div>
                        <div className="col-md-6 dz-field mb-0">
                            <label>Foto de perfil</label>
                            <div style={{ maxWidth: 120 }}>
                                <ImageUploader single folder="avatars" value={form.avatarUrl ? [form.avatarUrl] : []} onChange={(urls) => setForm((f) => ({ ...f, avatarUrl: urls[0] || "" }))} />
                            </div>
                        </div>
                    </div>
                </div>
                <div className="d-flex justify-content-between align-items-center px-4 pb-4">
                    <Link to="/account/security" className="small text-decoration-none">Alterar senha</Link>
                    <button className="btn btn-dz px-4" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Guardar alterações</button>
                </div>
            </form>
        </div>
    );
}

export default ProfileSettings;
