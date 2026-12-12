import { useEffect, useRef, useState } from "react";
import { useLoader } from "../hooks/useLoader";
import { http, errorMessage } from "../services/api";
import { useNotification } from "../contexts/NotificationContext";
import { formatPhone } from "../services/format";

const STATUS = { waiting_human: ["À espera", "bg-warning text-dark"], human: ["Em atendimento", "bg-primary"], bot: ["Com o bot", "bg-secondary"], closed: ["Encerrada", "bg-light text-dark border"] };
const ROLE = { user: "Cliente", assistant: "Bot", agent: "Atendente", system: "Sistema", note: "Nota interna" };

function Thread({ id, onChanged }) {
    const { addNotification } = useNotification();
    const { data, reload } = useLoader(`/assistant/inbox/${id}`);
    const [text, setText] = useState("");
    const [internal, setInternal] = useState(false);
    const [busy, setBusy] = useState(false);
    const end = useRef(null);
    const c = data?.conversation;

    useEffect(() => {
        const t = setInterval(reload, 6000);
        return () => clearInterval(t);
    }, [reload]);
    useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [c?.messages?.length]);

    const run = async (fn, ok) => {
        setBusy(true);
        try { await fn(); if (ok) addNotification(ok, "success"); reload(); onChanged(); } catch (e) { addNotification(errorMessage(e), "error"); } finally { setBusy(false); }
    };
    if (!c) return <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>;

    return (
        <div className="d-flex flex-column h-100">
            <div className="d-flex flex-wrap align-items-center gap-2 border-bottom pb-2 mb-2">
                <div className="flex-grow-1">
                    <div className="fw-semibold">{c.customer.name}{c.customer.guest && <span className="badge bg-light text-dark border ms-2">visitante</span>}</div>
                    <small className="text-muted">{c.customer.phone ? formatPhone(c.customer.phone) : "sem telefone"}{c.handoffReason ? ` · ${c.handoffReason}` : ""}{c.context?.page ? ` · página ${c.context.page}` : ""}</small>
                </div>
                <span className={`badge ${STATUS[c.status]?.[1]}`}>{STATUS[c.status]?.[0]}</span>
                {c.status !== "closed" && c.status !== "bot" && <button type="button" className="btn btn-sm btn-outline-secondary" disabled={busy} onClick={() => run(() => http.post(`/assistant/inbox/${id}/bot`, {}), "O bot voltou a responder.")}>Devolver ao bot</button>}
                {c.status !== "closed" && <button type="button" className="btn btn-sm btn-outline-danger" disabled={busy} onClick={() => run(() => http.post(`/assistant/inbox/${id}/close`, {}), "Conversa encerrada.")}>Encerrar</button>}
            </div>
            <div className="flex-grow-1 overflow-auto small d-grid gap-2 align-content-start" style={{ maxHeight: 460 }}>
                {c.messages.map((m, i) => (
                    <div key={i} className={`p-2 rounded-3 ${m.role === "user" ? "bg-light" : m.role === "agent" ? "border border-success" : m.role === "note" ? "border border-warning bg-warning-subtle" : m.role === "system" ? "text-center text-muted" : "border"}`}>
                        {m.role !== "system" && <div className="fw-semibold" style={{ fontSize: ".72rem" }}>{ROLE[m.role]}{m.byName ? ` · ${m.byName}` : ""} <span className="text-muted fw-normal">{new Date(m.at).toLocaleString("pt-PT")}</span></div>}
                        <div style={{ whiteSpace: "pre-wrap" }}>{m.text}</div>
                        {m.products?.length > 0 && <div className="text-muted mt-1">Produtos mostrados: {m.products.map((p) => p.name).join(", ")}</div>}
                    </div>
                ))}
                <div ref={end} />
            </div>
            {c.status !== "closed" && (
                <form className="mt-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) run(() => http.post(`/assistant/inbox/${id}/reply`, { text, internal }), null).then(() => setText("")); }}>
                    <textarea className="form-control form-control-sm" rows={2} maxLength={2000} placeholder={internal ? "Nota interna (o cliente não vê)" : "Responder ao cliente…"} value={text} onChange={(e) => setText(e.target.value)} aria-label="Resposta" />
                    <div className="d-flex align-items-center gap-2 mt-1">
                        <div className="form-check small mb-0">
                            <input className="form-check-input" type="checkbox" id={`int-${id}`} checked={internal} onChange={(e) => setInternal(e.target.checked)} />
                            <label className="form-check-label" htmlFor={`int-${id}`}>Nota interna</label>
                        </div>
                        <button type="submit" className="btn btn-sm btn-dz ms-auto px-3" disabled={busy || !text.trim()}><i className="bi bi-send me-1"></i>Enviar</button>
                    </div>
                </form>
            )}
        </div>
    );
}

/** Caixa de atendimento: conversas passadas do bot para uma pessoa (admin: plataforma; vendedor: a sua loja). */
export function SupportInbox({ scope = "platform" }) {
    const [status, setStatus] = useState("pending");
    const { data, loading, reload } = useLoader(`/assistant/inbox?scope=${scope}&status=${status}`);
    const [selected, setSelected] = useState(null);
    const c = data?.counts || {};

    useEffect(() => {
        const t = setInterval(reload, 15000);
        return () => clearInterval(t);
    }, [reload]);

    return (
        <div className="row g-3">
            <div className="col-lg-4">
                <div className="btn-group btn-group-sm w-100 mb-2">
                    {[["pending", `Pendentes (${(c.waiting_human || 0) + (c.human || 0)})`], ["bot", `Bot (${c.bot || 0})`], ["closed", "Encerradas"]].map(([k, l]) => (
                        <button key={k} type="button" className={`btn ${status === k ? "btn-dark" : "btn-outline-secondary"}`} onClick={() => { setStatus(k); setSelected(null); }}>{l}</button>
                    ))}
                </div>
                {loading && !data ? <div className="text-center py-3"><span className="spinner-border spinner-border-sm text-secondary" /></div>
                    : !data?.conversations?.length ? <div className="text-muted small text-center py-4">Sem conversas.</div>
                        : (
                            <div className="list-group small">
                                {data.conversations.map((x) => (
                                    <button key={x.id} type="button" className={`list-group-item list-group-item-action ${selected === x.id ? "active" : ""}`} onClick={() => setSelected(x.id)}>
                                        <div className="d-flex align-items-center gap-2">
                                            <strong className="flex-grow-1 text-truncate">{x.customer.name}</strong>
                                            {x.unread > 0 && <span className="badge bg-danger rounded-pill">{x.unread}</span>}
                                        </div>
                                        <div className="text-truncate opacity-75">{x.preview || "—"}</div>
                                        <div className="opacity-50" style={{ fontSize: ".7rem" }}>{STATUS[x.status]?.[0]} · {x.lastMessageAt ? new Date(x.lastMessageAt).toLocaleString("pt-PT") : ""}</div>
                                    </button>
                                ))}
                            </div>
                        )}
            </div>
            <div className="col-lg-8">
                <div className="border rounded-3 p-3 h-100" style={{ minHeight: 360 }}>
                    {selected ? <Thread key={selected} id={selected} onChanged={reload} /> : <div className="text-muted small text-center py-5"><i className="bi bi-chat-square-text fs-2 d-block mb-2"></i>Escolha uma conversa.</div>}
                </div>
            </div>
        </div>
    );
}
