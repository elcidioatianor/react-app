import { useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";
import { http, xhr, errorMessage } from "../../services/api";
import { openPrivateFile } from "../../services/privateFile";
import { useNotification } from "../../contexts/NotificationContext";
import { CATEGORIES, PROVINCES } from "../../constants/catalog";
import { ImageUploader } from "../../components/ImageUploader";
import { PhoneVerifyModal } from "../../components/PhoneVerifyModal";
import { formatDate } from "../../services/orders";
import { LegalText } from "../../components/LegalText";
import { usePlatform } from "../../services/platform";

const CAPACITIES = ["Sócio-gerente", "Administrador", "Director-geral", "Procurador"];

/** Contrato de vendedor em vigor, Anexo I e quadro de assinatura. */
function ContractSign({ pme, signer, setSigner, capacity, setCapacity }) {
    const { data: doc } = useLoader("/legal/seller_agreement");
    const p = usePlatform();
    const fmt = (n) => `${Number(n || 0).toLocaleString("pt-PT")} MT`;
    return (
        <div className="d-grid gap-2">
            <div className="d-flex justify-content-between align-items-end flex-wrap gap-2">
                <div className="fw-semibold"><i className="bi bi-file-earmark-text me-1"></i>{doc?.title || "Contrato de vendedor"}</div>
                {doc && <small className="text-muted">Versão {doc.version} · <a href="/legal/seller_agreement" target="_blank" rel="noreferrer">abrir numa página</a></small>}
            </div>
            <div className="dz-legal-box">{doc ? <LegalText body={doc.body} compact /> : <span className="spinner-border spinner-border-sm text-secondary" />}</div>
            <div className="border rounded-3 p-3 small" style={{ background: "#FFF7ED" }}>
                <div className="fw-semibold mb-1">Anexo I — Condições comerciais em vigor</div>
                <div className="row g-1">
                    <div className="col-sm-6">Comissão: <strong>{p.commissionPct}%</strong> sobre os produtos{Object.keys(p.categoryCommissions || {}).length ? " (varia por categoria)" : ""}</div>
                    <div className="col-sm-6">Retenção do saldo: <strong>{p.payoutDays} dias</strong> após a entrega</div>
                    <div className="col-sm-6">Levantamento mínimo: <strong>{fmt(p.payoutMin)}</strong> · taxa {p.payoutFee ? fmt(p.payoutFee) : "grátis"}</div>
                    <div className="col-sm-6">Antecipação de saldo: <strong>{p.earlyReleaseFeePct}%</strong> (mín. {fmt(p.earlyReleaseFeeMin)})</div>
                </div>
            </div>
            <div className="row g-2">
                <div className="col-md-7">
                    <label className="form-label small fw-semibold" htmlFor="sa-signer">Assinatura — nome completo do signatário</label>
                    <input id="sa-signer" className="form-control" value={signer} onChange={(e) => setSigner(e.target.value)} autoComplete="name" />
                </div>
                <div className="col-md-5">
                    <label className="form-label small fw-semibold" htmlFor="sa-cap">Qualidade</label>
                    {pme ? (
                        <select id="sa-cap" className="form-select" value={capacity} onChange={(e) => setCapacity(e.target.value)}>{CAPACITIES.map((c) => <option key={c}>{c}</option>)}</select>
                    ) : <input id="sa-cap" className="form-control" value="Titular (empresário em nome individual)" readOnly />}
                </div>
            </div>
            <small className="text-muted">A assinatura electrónica tem o mesmo valor que a assinatura em papel (Lei n.º 3/2017). Guardamos a versão do contrato, a data, o IP e o seu dispositivo; recebe o contrato assinado em PDF na Carteira.</small>
        </div>
    );
}

const STEPS = ["Loja", "Identificação", "Documentos", "Enviar"];
const STATUS_TONE = { draft: "slate", submitted: "blue", changes_requested: "orange", approved: "green", rejected: "red" };

const kb = (n) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.round(n / 1024)} KB`);

function Field({ label, help, children, col = "col-md-6" }) {
    return (
        <div className={col}>
            <label className="form-label small fw-semibold">{label}</label>
            {children}
            {help && <small className="text-muted d-block mt-1">{help}</small>}
        </div>
    );
}

/** Um documento: estado, anexar, ver, substituir, remover. */
function DocSlot({ req, doc, requested, onChange }) {
    const input = useRef(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState("");
    const { addNotification } = useNotification();

    const upload = async (file) => {
        if (!file) return;
        if (file.size > 8 * 1024 * 1024) return setError("O ficheiro pode ter no máximo 8 MB.");
        setError("");
        setBusy(true);
        const form = new FormData();
        form.append("file", file);
        try {
            const res = await xhr.post(`/seller-application/documents/${req.key}`, form, { timeout: 90000 });
            onChange(res.json());
        } catch (e) {
            setError(errorMessage(e, "Não foi possível enviar o ficheiro."));
        } finally {
            setBusy(false);
            if (input.current) input.current.value = "";
        }
    };
    const remove = async () => {
        if (!window.confirm(`Remover "${req.label}"?`)) return;
        try { onChange(await http.del(`/seller-application/documents/${req.key}`)); } catch (e) { addNotification(errorMessage(e), "error"); }
    };
    const view = () => openPrivateFile(`/seller-application/documents/${req.key}`).catch((e) => addNotification(errorMessage(e, "Não foi possível abrir."), "error"));

    return (
        <div className={`dz-doc-slot border rounded-3 p-3 ${requested ? "border-warning bg-warning-subtle" : ""}`}>
            <div className="d-flex align-items-start gap-3">
                <i className={`bi ${doc ? "bi-file-earmark-check-fill text-success" : "bi-file-earmark-arrow-up text-muted"} fs-3`} aria-hidden="true"></i>
                <div className="flex-grow-1 min-w-0">
                    <div className="fw-semibold">{req.label} {req.required ? <span className="text-danger" title="Obrigatório">*</span> : <small className="text-muted">(opcional)</small>}</div>
                    <small className="text-muted d-block">{requested ? <strong className="text-warning-emphasis">A equipa pediu para enviar de novo. </strong> : null}{req.hint}</small>
                    {doc && <small className="d-block text-truncate">{doc.name || "ficheiro"} · {kb(doc.size)} · {formatDate(doc.uploadedAt)}</small>}
                    {error && <small className="text-danger d-block">{error}</small>}
                </div>
                <div className="d-flex gap-1 flex-shrink-0">
                    {doc && <button type="button" className="btn btn-sm btn-outline-secondary" onClick={view} title="Ver"><i className="bi bi-eye"></i></button>}
                    {doc && <button type="button" className="btn btn-sm btn-outline-danger" onClick={remove} title="Remover"><i className="bi bi-trash"></i></button>}
                    <button type="button" className="btn btn-sm btn-dz" disabled={busy} onClick={() => input.current?.click()}>
                        {busy ? <span className="spinner-border spinner-border-sm" /> : doc ? "Substituir" : "Anexar"}
                    </button>
                </div>
            </div>
            <input ref={input} type="file" className="d-none" accept="image/jpeg,image/png,image/webp,application/pdf" capture={req.key === "selfie" ? "user" : undefined} onChange={(e) => upload(e.target.files?.[0])} />
        </div>
    );
}

function Timeline({ events }) {
    const LABEL = { draft: "Candidatura iniciada", submitted: "Enviada para análise", changes_requested: "Correcções pedidas", approved: "Aprovada", rejected: "Recusada" };
    return (
        <ol className="list-unstyled mb-0 small">
            {events.map((e, i) => (
                <li key={i} className="d-flex gap-2 mb-2">
                    <i className={`bi bi-circle-fill text-${{ approved: "success", rejected: "danger", changes_requested: "warning" }[e.status] || "secondary"}`} style={{ fontSize: 8, marginTop: 6 }}></i>
                    <div><strong>{LABEL[e.status] || e.status}</strong> · {new Date(e.at).toLocaleString("pt-PT")}{e.note && <div className="text-muted">{e.note}</div>}</div>
                </li>
            ))}
        </ol>
    );
}

function ApplicationForm({ initial, meta, onSaved }) {
    const { addNotification } = useNotification();
    const [form, setForm] = useState(() => ({
        type: "individual", storeName: "", category: CATEGORIES[0].name, description: "", city: "Maputo", province: "Maputo Cidade",
        address: "", phone: "", logoUrl: null, legalName: "", idType: "bi", idNumber: "", idExpiry: "", nuit: "", companyName: "", companyRegistration: "",
        ...Object.fromEntries(Object.entries(initial || {}).filter(([, v]) => v !== null)),
    }));
    const [app, setApp] = useState(initial);
    const [step, setStep] = useState(0);
    const [busy, setBusy] = useState(false);
    const [terms, setTerms] = useState(false);
    const [signer, setSigner] = useState("");
    const [capacity, setCapacity] = useState(CAPACITIES[0]);
    const [phoneModal, setPhoneModal] = useState(false);
    const [phoneOk, setPhoneOk] = useState(!!meta.phoneVerified);
    const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));

    const save = async () => {
        setBusy(true);
        try {
            const r = await http.put("/seller-application", form);
            setApp(r);
            return r;
        } catch (e) {
            addNotification(errorMessage(e), "error");
            return null;
        } finally {
            setBusy(false);
        }
    };
    const next = async (e) => {
        e?.preventDefault();
        if (await save()) setStep((s) => Math.min(s + 1, STEPS.length - 1));
    };
    const submit = async () => {
        if (!terms) return addNotification("Aceite o contrato de vendedor.", "warning");
        const name = (signer || form.legalName || "").trim();
        if (name.split(/\s+/).length < 2) return addNotification("Escreva o seu nome completo para assinar o contrato.", "warning");
        if (!(await save())) return;
        setBusy(true);
        try {
            await http.post("/seller-application/submit", { acceptTerms: true, signerName: name, signerCapacity: pme ? capacity : undefined });
            addNotification("Candidatura enviada. Vamos analisar e responder em breve.", "success");
            onSaved();
        } catch (e) {
            if (e?.code === "PHONE_UNVERIFIED") setPhoneModal(true);
            else addNotification(errorMessage(e), "error");
        } finally {
            setBusy(false);
        }
    };

    const reqs = app?.requirements || [];
    const docs = app?.documents || {};
    const missingDocs = reqs.filter((r) => r.required && !docs[r.key]);
    const pme = form.type === "pme";

    return (
        <div className="dz-panel">
            <div className="dz-panel__head flex-wrap gap-2">
                <h2><i className="bi bi-shop me-2"></i>Candidatura a vendedor</h2>
                <div className="d-flex gap-1 flex-wrap">
                    {STEPS.map((s, i) => (
                        <button key={s} type="button" className={`dz-pill-btn ${i === step ? "active" : ""}`} disabled={!app && i > 0} onClick={() => (i < step ? setStep(i) : next())}>{i + 1}. {s}</button>
                    ))}
                </div>
            </div>
            <div className="dz-panel__body">
                {app?.status === "changes_requested" && (
                    <div className="alert alert-warning small"><strong>A equipa pediu correcções:</strong> {app.reviewNote}</div>
                )}

                {step === 0 && (
                    <form className="row g-3" onSubmit={next}>
                        <Field label="Tipo de vendedor" col="col-12">
                            <div className="d-flex gap-2 flex-wrap">
                                {[["individual", "Individual", "Vende em nome próprio"], ["pme", "Empresa / PME", "Tem registo comercial e NUIT"]].map(([v, l, h]) => (
                                    <label key={v} className={`border rounded-3 p-3 flex-fill ${form.type === v ? "border-warning bg-warning-subtle" : ""}`} style={{ cursor: "pointer", minWidth: 200 }}>
                                        <input type="radio" className="form-check-input me-2" name="type" value={v} checked={form.type === v} onChange={set("type")} />
                                        <strong>{l}</strong><small className="d-block text-muted">{h}</small>
                                    </label>
                                ))}
                            </div>
                        </Field>
                        <Field label="Nome da loja *"><input className="form-control" required minLength={3} maxLength={100} value={form.storeName} onChange={set("storeName")} placeholder="Ex.: Maputo Gadgets" /></Field>
                        <Field label="Categoria principal *">
                            <select className="form-select" value={form.category} onChange={set("category")}>{CATEGORIES.map((c) => <option key={c.slug} value={c.name}>{c.name}</option>)}</select>
                        </Field>
                        <Field label="Província *"><select className="form-select" value={form.province} onChange={set("province")}>{PROVINCES.map((p) => <option key={p}>{p}</option>)}</select></Field>
                        <Field label="Cidade *"><input className="form-control" required value={form.city} onChange={set("city")} /></Field>
                        <Field label="Morada da loja ou armazém *" col="col-md-8"><input className="form-control" required value={form.address} onChange={set("address")} placeholder="Bairro, avenida/rua, número" /></Field>
                        <Field label="Telefone da loja" col="col-md-4" help="Vazio = o da sua conta"><input className="form-control" inputMode="tel" value={form.phone} onChange={set("phone")} /></Field>
                        <Field label="Descrição" col="col-12"><textarea className="form-control" rows={3} maxLength={2000} value={form.description} onChange={set("description")} placeholder="O que vende e o que diferencia a sua loja" /></Field>
                        <Field label="Logótipo (opcional)" col="col-12">
                            <ImageUploader folder="stores" single value={form.logoUrl ? [form.logoUrl] : []} onChange={(urls) => setForm((f) => ({ ...f, logoUrl: urls[0] || null }))} />
                        </Field>
                        <div className="col-12 text-end"><button className="btn btn-dz px-4" disabled={busy}>Guardar e continuar</button></div>
                    </form>
                )}

                {step === 1 && (
                    <form className="row g-3" onSubmit={next}>
                        <div className="col-12"><div className="alert alert-light small mb-0"><i className="bi bi-shield-lock me-1"></i>Os seus dados de identificação só são vistos pela equipa de verificação da DUBANING e nunca aparecem na loja.</div></div>
                        <Field label="Nome completo (como no documento) *" col="col-12"><input className="form-control" required value={form.legalName} onChange={set("legalName")} /></Field>
                        <Field label="Documento *" col="col-md-4">
                            <select className="form-select" value={form.idType} onChange={set("idType")}>{Object.entries(meta.idTypes).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
                        </Field>
                        <Field label="Número *" col="col-md-4" help={form.idType === "bi" ? "12 algarismos e uma letra" : undefined}><input className="form-control text-uppercase" required value={form.idNumber} onChange={set("idNumber")} /></Field>
                        <Field label="Válido até *" col="col-md-4"><input type="date" className="form-control" required value={form.idExpiry || ""} onChange={set("idExpiry")} /></Field>
                        <Field label={`NUIT ${pme ? "*" : "(opcional)"}`} help="9 algarismos"><input className="form-control" inputMode="numeric" maxLength={9} required={pme} value={form.nuit || ""} onChange={set("nuit")} /></Field>
                        {pme && <>
                            <Field label="Denominação da empresa *"><input className="form-control" required value={form.companyName} onChange={set("companyName")} /></Field>
                            <Field label="N.º de registo comercial (NUEL) *"><input className="form-control" required value={form.companyRegistration} onChange={set("companyRegistration")} /></Field>
                        </>}
                        <div className="col-12 d-flex justify-content-between">
                            <button type="button" className="btn btn-dz-outline" onClick={() => setStep(0)}>Voltar</button>
                            <button className="btn btn-dz px-4" disabled={busy}>Guardar e continuar</button>
                        </div>
                    </form>
                )}

                {step === 2 && (
                    <div className="d-grid gap-2">
                        <p className="small text-muted mb-1">Fotografias nítidas (JPG, PNG ou WebP) ou PDF, até 8 MB cada. Os ficheiros são guardados de forma cifrada.</p>
                        {reqs.map((r) => <DocSlot key={r.key} req={r} doc={docs[r.key]} requested={app.requestedDocs?.includes(r.key)} onChange={setApp} />)}
                        <div className="d-flex justify-content-between mt-2">
                            <button type="button" className="btn btn-dz-outline" onClick={() => setStep(1)}>Voltar</button>
                            <button type="button" className="btn btn-dz px-4" onClick={() => setStep(3)} disabled={missingDocs.length > 0} title={missingDocs.length ? "Anexe os documentos obrigatórios" : undefined}>Continuar</button>
                        </div>
                    </div>
                )}

                {step === 3 && (
                    <div className="d-grid gap-3">
                        <div className="row g-3 small">
                            <div className="col-md-6"><div className="border rounded-3 p-3 h-100"><div className="fw-semibold mb-1">Loja</div>{form.storeName} · {form.category}<br />{form.address}, {form.city}, {form.province}<br />{pme ? "Empresa / PME" : "Individual"}</div></div>
                            <div className="col-md-6"><div className="border rounded-3 p-3 h-100"><div className="fw-semibold mb-1">Identificação</div>{form.legalName}<br />{meta.idTypes[form.idType]} {form.idNumber} · válido até {form.idExpiry || "—"}<br />{form.nuit ? `NUIT ${form.nuit}` : "Sem NUIT"}{pme && <><br />{form.companyName} · NUEL {form.companyRegistration}</>}</div></div>
                        </div>
                        <div className="small"><i className={`bi ${missingDocs.length ? "bi-x-circle text-danger" : "bi-check-circle text-success"} me-1`}></i>{missingDocs.length ? `Faltam documentos: ${missingDocs.map((d) => d.label).join(", ")}` : `${Object.keys(docs).length} documento(s) anexado(s)`}</div>
                        <div className="small"><i className={`bi ${phoneOk ? "bi-check-circle text-success" : "bi-exclamation-circle text-warning"} me-1`}></i>{phoneOk ? "Telemóvel confirmado" : <>Telemóvel por confirmar — <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={() => setPhoneModal(true)}>confirmar agora</button></>}</div>
                        <ContractSign pme={pme} signer={signer || form.legalName || ""} setSigner={setSigner} capacity={capacity} setCapacity={setCapacity} />
                        <label className="form-check small">
                            <input type="checkbox" className="form-check-input" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                            <span className="form-check-label">Declaro que os dados são verdadeiros, que li e aceito o contrato de vendedor e o Anexo I, os <Link to="/legal/terms" target="_blank">Termos e Condições</Link> e a <Link to="/legal/privacy" target="_blank">Política de Privacidade</Link>, e autorizo a verificação da minha identidade pela DUBANING.</span>
                        </label>
                        <div className="d-flex justify-content-between">
                            <button type="button" className="btn btn-dz-outline" onClick={() => setStep(2)}>Voltar</button>
                            <button type="button" className="btn btn-dz btn-lg px-5" disabled={busy || missingDocs.length > 0} onClick={submit}>{busy && <span className="spinner-border spinner-border-sm me-2" />}Assinar e enviar candidatura</button>
                        </div>
                    </div>
                )}
            </div>
            <PhoneVerifyModal show={phoneModal} onHide={() => setPhoneModal(false)} onVerified={() => { setPhoneModal(false); setPhoneOk(true); addNotification("Telemóvel confirmado. Já pode enviar a candidatura.", "success"); }} />
        </div>
    );
}

export function SellerApplication() {
    const { data, loading, error, reload } = useLoader("/seller-application");
    if (loading && !data) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;
    if (error) return <div className="alert alert-warning">{error}</div>;
    if (data.store) return <Navigate to="/seller/dashboard" replace />;
    const app = data.application;
    const status = app?.status;
    const reapply = data.canReapplyAt && new Date(data.canReapplyAt) > new Date();

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Vender na DUBANING</h1><p>Todas as lojas são verificadas pela nossa equipa antes de começarem a vender.</p></div>
                {app && <span className={`dz-status dz-tone-${STATUS_TONE[status]}`}>{app.statusLabel}</span>}
            </div>

            {data.kycMode === "simulated" && (
                <div className="alert alert-info small"><i className="bi bi-cone-striped me-1"></i><strong>Modo de teste:</strong> a verificação automática da identidade é simulada. Números de documento terminados em X simulam um documento recusado.</div>
            )}
            {!data.storageReady && <div className="alert alert-danger small">O envio de documentos está temporariamente indisponível. Tente mais tarde.</div>}

            {status === "submitted" ? (
                <div className="row g-3">
                    <div className="col-lg-7">
                        <div className="dz-panel h-100"><div className="dz-panel__body text-center py-5">
                            <i className="bi bi-hourglass-split fs-1 text-primary"></i>
                            <h2 className="h4 mt-2">Candidatura em análise</h2>
                            <p className="text-muted mb-1">Enviada a {new Date(app.submittedAt).toLocaleString("pt-PT")}. Normalmente respondemos em 1 a 2 dias úteis.</p>
                            <p className="text-muted small">Vai receber uma notificação e um SMS com a decisão.</p>
                        </div></div>
                    </div>
                    <div className="col-lg-5"><div className="dz-panel h-100"><div className="dz-panel__head"><h2>Histórico</h2></div><div className="dz-panel__body"><Timeline events={app.events} /></div></div></div>
                </div>
            ) : status === "rejected" && reapply ? (
                <div className="dz-panel"><div className="dz-panel__body">
                    <h2 className="h5"><i className="bi bi-x-octagon text-danger me-2"></i>A candidatura foi recusada</h2>
                    <p className="mb-1"><strong>Motivo:</strong> {app.reviewNote}</p>
                    <p className="text-muted small">Pode candidatar-se de novo a partir de {new Date(data.canReapplyAt).toLocaleDateString("pt-PT")}. Dúvidas? <Link to="/contact">Contacte o apoio</Link>.</p>
                </div></div>
            ) : !data.open && !app ? (
                <div className="dz-panel"><div className="dz-panel__body text-center py-5"><i className="bi bi-door-closed fs-1 text-muted"></i><h2 className="h5 mt-2">Candidaturas fechadas de momento</h2><p className="text-muted">Volte em breve ou <Link to="/contact">contacte-nos</Link>.</p></div></div>
            ) : (
                <>
                    {!app && (
                        <div className="row g-3 mb-3">
                            {[["bi-person-vcard", "1. Os seus dados", "Loja, identificação (BI, passaporte ou DIRE) e NUIT"], ["bi-camera", "2. Documentos", "Fotografia do documento e uma selfie a segurá-lo"], ["bi-patch-check", "3. Verificação", "A equipa confirma em 1–2 dias úteis e a loja fica activa"]].map(([i, t, d]) => (
                                <div className="col-md-4" key={t}><div className="dz-panel h-100"><div className="dz-panel__body"><i className={`bi ${i} fs-3 text-dubaning-orange`}></i><div className="fw-semibold mt-1">{t}</div><small className="text-muted">{d}</small></div></div></div>
                            ))}
                        </div>
                    )}
                    <ApplicationForm key={app?.id || "new"} initial={status === "rejected" ? null : app} meta={data} onSaved={reload} />
                </>
            )}
        </div>
    );
}

export default SellerApplication;
