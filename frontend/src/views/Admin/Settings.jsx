import { useState } from "react";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { refreshPlatform } from "../../services/platform";

const GROUPS = [
    { title: "Comercial", icon: "bi-percent", fields: [
        { key: "commissionPct", label: "Comissão por venda (%)", type: "number", help: "Aplicada sobre vendas entregues. Mostrada em Taxas & Comissões." },
        { key: "payoutDays", label: "Dias até o saldo ficar disponível", type: "number" },
        { key: "disputeDays", label: "Prazo para reclamações (dias)", type: "number" },
    ] },
    { title: "Apoio ao cliente", icon: "bi-headset", fields: [
        { key: "supportPhone", label: "Telefone" },
        { key: "supportWhatsApp", label: "WhatsApp (só dígitos, com 258)" },
        { key: "supportEmail", label: "E-mail" },
        { key: "address", label: "Morada" },
    ] },
    { title: "Anúncio no topo do site", icon: "bi-megaphone", fields: [
        { key: "announcement", label: "Texto (vazio = escondido)", help: "Ex.: Entregas grátis em Maputo este fim-de-semana" },
        { key: "announcementLink", label: "Link (opcional)", help: "/campaign/natal-dubaning-2026 ou https://…" },
    ] },
];

function SettingsForm({ initial }) {
    const { addNotification } = useNotification();
    const [form, setForm] = useState(initial);
    const [busy, setBusy] = useState(false);
    const save = async (e) => {
        e.preventDefault();
        setBusy(true);
        try {
            const saved = await http.put("/admin/settings", form);
            setForm(saved);
            refreshPlatform();
            addNotification("Definições guardadas. Já estão visíveis no site.", "success");
        } catch (err) {
            addNotification(errorMessage(err), "error");
        } finally {
            setBusy(false);
        }
    };
    return (
        <form onSubmit={save} className="d-grid gap-3">
            {GROUPS.map((g) => (
                <section className="dz-panel" key={g.title}>
                    <div className="dz-panel__head"><h2><i className={`bi ${g.icon} me-2`}></i>{g.title}</h2></div>
                    <div className="dz-panel__body row g-3">
                        {g.fields.map((f) => (
                            <div className={g.fields.length > 2 ? "col-md-6" : "col-12"} key={f.key}>
                                <label className="form-label small fw-semibold" htmlFor={`st-${f.key}`}>{f.label}</label>
                                <input id={`st-${f.key}`} type={f.type || "text"} className="form-control" value={form[f.key] ?? ""} onChange={(e) => setForm((x) => ({ ...x, [f.key]: e.target.value }))} />
                                {f.help && <small className="text-muted">{f.help}</small>}
                            </div>
                        ))}
                    </div>
                </section>
            ))}
            <div className="text-end"><button className="btn btn-dz btn-lg px-5" disabled={busy}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Guardar definições</button></div>
        </form>
    );
}

export function AdminSettings() {
    const { data, loading } = useLoader("/admin/settings");
    return (
        <div>
            <div className="dz-page-head"><div><h1>Definições da plataforma</h1><p>Valores usados nas páginas públicas, no checkout e nos relatórios.</p></div></div>
            {loading && !data ? <div className="text-center py-5"><span className="spinner-border text-secondary" /></div> : <SettingsForm initial={data} />}
        </div>
    );
}

export default AdminSettings;
