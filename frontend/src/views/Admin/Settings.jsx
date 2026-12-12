import { useState } from "react";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { useNotification } from "../../contexts/NotificationContext";
import { refreshPlatform } from "../../services/platform";
import { CATEGORIES } from "../../constants/catalog";

const GROUPS = [
    { title: "Comercial", icon: "bi-percent", fields: [
        { key: "commissionPct", label: "Comissão por venda (%)", type: "number", help: "Aplicada sobre vendas entregues. Mostrada em Taxas & Comissões." },
        { key: "payoutDays", label: "Dias até o saldo ficar disponível", type: "number", help: "Regra geral. Excepções por loja/transportadora em Finanças › Contas e retenção" },
        { key: "disputeDays", label: "Prazo para reclamações (dias)", type: "number" },
        { key: "categoryCommissions", label: "Comissão por categoria", type: "map", help: "Sobrepõe a comissão geral. Ex.: Eletrónica 6, Moda & Beleza 12. Só afecta pedidos novos." },
    ] },
    { title: "Pagamentos e levantamentos", icon: "bi-cash-coin", fields: [
        { key: "payoutMin", label: "Levantamento mínimo (MT)", type: "number" },
        { key: "payoutFee", label: "Taxa por levantamento (MT)", type: "number", help: "0 = sem taxa" },
        { key: "payoutAutoApproveMax", label: "Aprovar automaticamente até (MT)", type: "number", help: "0 = o admin aprova todos. Só carteiras móveis." },
        { key: "payoutAccountHoldHours", label: "Espera de uma conta nova (horas)", type: "number", help: "Protecção contra roubo de conta" },
        { key: "paymentExpiryHours", label: "Prazo para o cliente pagar (horas)", type: "number", help: "Depois o pedido é cancelado e o stock reposto" },
        { key: "codLimit", label: "Dívida máxima de uma transportadora (MT)", type: "number", help: "Dinheiro recebido na entrega ainda não depositado. Acima disto, deixa de aceitar pagamento na entrega" },
        { key: "requirePhoneVerification", label: "Exigir telemóvel confirmado por SMS para comprar", type: "boolean" },
    ] },
    { title: "Empresa (documentos legais e faturas da DUBANING)", icon: "bi-building", fields: [
        { key: "companyLegalName", label: "Denominação social", help: "Aparece nos contratos, termos e faturas de comissões" },
        { key: "companyNuit", label: "NUIT da empresa", help: "9 dígitos. Sem NUIT, as faturas de comissões saem sem IVA" },
        { key: "companyRegistration", label: "Matrícula na Conservatória (NUEL)" },
        { key: "companyVatRegime", label: "Regime de IVA", help: "normal, simplificado ou isento" },
    ] },
    { title: "Alertas e documentos financeiros", icon: "bi-phone-vibrate", fields: [
        { key: "smsMoneyAlerts", label: "Enviar SMS de movimentos de dinheiro (vendas, levantamentos, reembolsos)", type: "boolean" },
        { key: "commissionInvoices", label: "Emitir a fatura-recibo mensal de comissões e taxas", type: "boolean" },
    ] },
    { title: "Antecipação de saldo", icon: "bi-lightning-charge", fields: [
        { key: "earlyReleaseEnabled", label: "Vendedores e transportadoras podem antecipar saldo", type: "boolean" },
        { key: "earlyReleaseFeePct", label: "Taxa de antecipação (%)", type: "number" },
        { key: "earlyReleaseFeeMin", label: "Taxa mínima (MT)", type: "number" },
        { key: "earlyReleaseMinHours", label: "Horas mínimas após a entrega", type: "number", help: "Tempo para o cliente reclamar antes de se poder antecipar" },
        { key: "earlyReleaseAutoMax", label: "Aprovar automaticamente até (MT)", type: "number", help: "0 = o admin analisa todos os pedidos" },
    ] },
    { title: "Conta bancária DUBANING (transferências e depósitos)", icon: "bi-bank", fields: [
        { key: "bankName", label: "Banco" },
        { key: "bankAccountHolder", label: "Titular" },
        { key: "bankNib", label: "NIB", help: "Vazio = transferência bancária desligada no checkout" },
        { key: "bankInstructions", label: "Instruções para o cliente" },
    ] },
    { title: "Vendedores", icon: "bi-person-vcard", fields: [
        { key: "sellerApplicationsOpen", label: "Aceitar novas candidaturas a vendedor", type: "boolean" },
        { key: "kycReapplyDays", label: "Dias até poder candidatar-se de novo após recusa", type: "number" },
    ] },
    { title: "Cotações", icon: "bi-file-earmark-text", fields: [
        { key: "quotesEnabled", label: "Permitir pedidos de cotação", type: "boolean" },
        { key: "quotesMaxOpen", label: "Pedidos em aberto por cliente", type: "number" },
    ] },
    { title: "Assistente IA", icon: "bi-stars", fields: [
        { key: "aiAssistantEnabled", label: "Assistente público e pacote das lojas activos", type: "boolean" },
        { key: "aiPlanPrice", label: "Preço do pacote da loja (MT/mês)", type: "number" },
        { key: "aiPlanQuota", label: "Respostas IA incluídas por mês", type: "number" },
        { key: "aiTrialDays", label: "Dias grátis (uma vez por loja)", type: "number" },
        { key: "aiPublicDailyLimit", label: "Mensagens por dia por visitante", type: "number", help: "Limita o custo da IA e abusos" },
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

/** Comissão (%) por categoria; vazio = usa a comissão geral. */
function CategoryRates({ value, onChange }) {
    return (
        <div className="row g-2">
            {CATEGORIES.map((c) => (
                <div className="col-6 col-md-4" key={c.slug}>
                    <div className="input-group input-group-sm">
                        <span className="input-group-text text-truncate" style={{ maxWidth: 150 }} title={c.name}>{c.name}</span>
                        <input type="number" min="0" max="50" step="0.5" className="form-control" placeholder="geral" aria-label={`Comissão ${c.name}`} value={value[c.name] ?? ""}
                            onChange={(e) => { const v = { ...value }; if (e.target.value === "") delete v[c.name]; else v[c.name] = Number(e.target.value); onChange(v); }} />
                        <span className="input-group-text">%</span>
                    </div>
                </div>
            ))}
        </div>
    );
}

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
                            <div className={f.type === "map" ? "col-12" : g.fields.length > 2 ? "col-md-6" : "col-12"} key={f.key}>
                                <label className="form-label small fw-semibold" htmlFor={`st-${f.key}`}>{f.label}</label>
                                {f.type === "boolean" ? (
                                    <div className="form-check form-switch"><input id={`st-${f.key}`} type="checkbox" className="form-check-input" checked={!!form[f.key]} onChange={(e) => setForm((x) => ({ ...x, [f.key]: e.target.checked }))} /></div>
                                ) : f.type === "map" ? (
                                    <CategoryRates value={form[f.key] || {}} onChange={(v) => setForm((x) => ({ ...x, [f.key]: v }))} />
                                ) : (
                                    <input id={`st-${f.key}`} type={f.type || "text"} className="form-control" value={form[f.key] ?? ""} onChange={(e) => setForm((x) => ({ ...x, [f.key]: e.target.value }))} />
                                )}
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
