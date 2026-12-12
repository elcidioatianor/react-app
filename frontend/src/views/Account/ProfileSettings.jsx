import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { http, errorMessage } from "../../services/api";
import { useAuthContext } from "../../contexts/AuthContext";
import { useNotification } from "../../contexts/NotificationContext";
import { formatPhone, getCarrier } from "../../services/format";
import { ROLE_LABELS } from "../../services/roles";
import { ImageUploader } from "../../components/ImageUploader";
import { useLoader } from "../../hooks/useLoader";
import { openPrivateFile } from "../../services/privateFile";

const PREFS = [
    ["smsMoney", "Movimentos de dinheiro", "Vendas creditadas, levantamentos, reembolsos e antecipações."],
    ["smsOrders", "Pagamentos e pedidos", "Confirmação de pagamentos e estado das suas compras."],
    ["smsMarketing", "Promoções", "Campanhas e ofertas da DUBANING (no máximo uma por semana)."],
];

/** Alertas por SMS (os de segurança são sempre enviados). */
function SmsPrefs() {
    const { addNotification } = useNotification();
    const { data, setData } = useLoader("/auth/preferences");
    const toggle = async (k) => {
        const next = { ...data, [k]: !data[k] };
        setData(next);
        try { setData(await http.put("/auth/preferences", { [k]: next[k] })); } catch (e) { setData(data); addNotification(errorMessage(e), "error"); }
    };
    return (
        <section className="dz-panel">
            <div className="dz-panel__head"><h2><i className="bi bi-phone-vibrate me-2"></i>Alertas por SMS</h2></div>
            <div className="dz-panel__body d-grid gap-2">
                <div className="d-flex gap-2 small p-2 rounded-3" style={{ background: "#F0FDF4" }}><i className="bi bi-shield-lock text-success mt-1"></i><div><strong>Segurança (sempre activo):</strong> pedidos de levantamento, novas contas de recebimento e alteração de senha. Nunca pedimos códigos nem senhas por SMS.</div></div>
                {data && PREFS.map(([k, t, h]) => (
                    <label key={k} className="form-check form-switch d-flex gap-2 align-items-start mb-0">
                        <input type="checkbox" role="switch" className="form-check-input mt-1" checked={!!data[k]} onChange={() => toggle(k)} />
                        <span className="form-check-label small"><strong>{t}</strong><br /><span className="text-muted">{h}</span></span>
                    </label>
                ))}
            </div>
        </section>
    );
}

const CONTEXT = { signup: "No registo", platform: "Na plataforma", reaccept: "Nova versão", seller_application: "Candidatura a vendedor", carrier: "Adesão de transportadora" };

/** Documentos legais aceites/assinados, com o PDF de cada um. */
function LegalRecords() {
    const { addNotification } = useNotification();
    const { data } = useLoader("/legal/me/acceptances");
    const [opening, setOpening] = useState(null);
    const open = async (a) => {
        setOpening(a.id);
        try { await openPrivateFile(`/legal/acceptances/${a.id}/pdf`); } catch (e) { addNotification(errorMessage(e, "Não foi possível abrir o PDF."), "error"); } finally { setOpening(null); }
    };
    return (
        <section className="dz-panel overflow-hidden">
            <div className="dz-panel__head"><h2><i className="bi bi-file-earmark-check me-2"></i>Documentos legais</h2><Link to="/legal/terms" className="small">Ver documentos em vigor</Link></div>
            <div className="table-responsive">
                <table className="dz-table">
                    <thead><tr><th>Documento</th><th>Versão</th><th>Aceite em</th><th></th></tr></thead>
                    <tbody>
                        {!data?.length ? <tr><td colSpan="4" className="small text-muted">Sem registos.</td></tr> : data.map((a) => (
                            <tr key={a.id}>
                                <td className="small">{a.title}{a.contract && a.signerName && <div className="text-muted">Assinado por {a.signerName}</div>}</td>
                                <td className="small">{a.version}</td>
                                <td className="small">{new Date(a.acceptedAt).toLocaleString("pt-PT")}<div className="text-muted">{CONTEXT[a.context] || a.context}</div></td>
                                <td className="text-end"><button className="btn btn-sm btn-light" onClick={() => open(a)} aria-label={`PDF de ${a.title}`}>{opening === a.id ? <span className="spinner-border spinner-border-sm" /> : <i className="bi bi-file-earmark-pdf"></i>}</button></td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}

/** Dados de faturação (empresa): usados nas faturas e cotações. */
function BillingForm() {
    const { addNotification } = useNotification();
    const [b, setB] = useState({ name: "", nuit: "", address: "", city: "" });
    const [busy, setBusy] = useState(false);
    useEffect(() => { http.get("/documents/billing").then((r) => r?.billing && setB(r.billing)).catch(() => {}); }, []);
    const set = (e) => setB((x) => ({ ...x, [e.target.name]: e.target.value }));
    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const r = await http.put("/documents/billing", b.name || b.nuit ? b : {});
            setB(r.billing || { name: "", nuit: "", address: "", city: "" });
            addNotification(r.billing ? "Dados de faturação guardados." : "Dados de faturação removidos.", "success");
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };
    return (
        <form className="dz-panel mt-3" onSubmit={save} noValidate>
            <div className="dz-panel__head"><h2><i className="bi bi-building me-2"></i>Dados de faturação (empresa)</h2></div>
            <div className="dz-panel__body">
                <p className="small text-muted">Se compra para uma empresa, as faturas e cotações saem com estes dados. Deixe vazio para faturas de consumidor final.</p>
                <div className="row g-3">
                    <div className="col-md-6 dz-field mb-0"><label htmlFor="b-name">Nome da empresa</label><input id="b-name" name="name" className="form-control" value={b.name} onChange={set} autoComplete="organization" /></div>
                    <div className="col-md-6 dz-field mb-0"><label htmlFor="b-nuit">NUIT</label><input id="b-nuit" name="nuit" inputMode="numeric" className="form-control" value={b.nuit} onChange={set} placeholder="9 dígitos" /></div>
                    <div className="col-md-8 dz-field mb-0"><label htmlFor="b-addr">Endereço fiscal</label><input id="b-addr" name="address" className="form-control" value={b.address || ""} onChange={set} /></div>
                    <div className="col-md-4 dz-field mb-0"><label htmlFor="b-city">Cidade</label><input id="b-city" name="city" className="form-control" value={b.city || ""} onChange={set} /></div>
                </div>
            </div>
            <div className="d-flex justify-content-end px-4 pb-4"><button className="btn btn-dz-outline px-4" disabled={busy}>Guardar dados de faturação</button></div>
        </form>
    );
}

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
            <BillingForm />
            <SmsPrefs />
            <LegalRecords />
        </div>
    );
}

export default ProfileSettings;
