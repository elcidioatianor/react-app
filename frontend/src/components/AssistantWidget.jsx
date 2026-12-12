import { useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { http, errorMessage } from "../services/api";
import { useAuthContext } from "../contexts/AuthContext";
import { formatCurrency } from "../services/format";
import { PLACEHOLDER_IMG } from "../constants/catalog";
import { BrandMark } from "./BrandMark";
import { openAssistant } from "../services/assistant";

const GUEST_KEY = "dz-assistant-guest";
const SUGGESTIONS = {
    platform: ["Como pago com M-Pesa?", "Onde está o meu pedido?", "Como peço uma cotação?", "Quero vender na DUBANING"],
    store: ["Que produtos recomendam?", "Fazem entregas na minha cidade?", "Têm garantia?", "Preço para grandes quantidades"],
};

function guestKey() {
    let k = localStorage.getItem(GUEST_KEY);
    if (!k || !/^[A-Za-z0-9_-]{16,48}$/.test(k)) {
        const bytes = crypto.getRandomValues(new Uint8Array(18));
        k = btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
        localStorage.setItem(GUEST_KEY, k);
    }
    return k;
}

/** Botão "Assistente da loja": só aparece se a loja tiver o pacote IA activo. */
export function StoreAssistantButton({ storeId, storeName, productId, className = "btn btn-outline-primary btn-sm" }) {
    const [available, setAvailable] = useState(false);
    useEffect(() => {
        if (!storeId) return undefined;
        let alive = true;
        http.get(`/assistant/store/${storeId}/info`).then((r) => alive && setAvailable(!!r.botAvailable)).catch(() => {});
        return () => { alive = false; };
    }, [storeId]);
    if (!available) return null;
    return (
        <button type="button" className={className} onClick={() => openAssistant({ scope: "store", storeId, storeName, productId })}>
            <i className="bi bi-stars me-1"></i>Assistente da loja
        </button>
    );
}

function Bubble({ m, onHandoff, canHandoff }) {
    if (m.role === "system") return <div className="dz-assistant__system">{m.text}</div>;
    const mine = m.role === "user";
    return (
        <div className={`dz-assistant__msg ${mine ? "is-user" : m.role === "agent" ? "is-agent" : "is-bot"}`}>
            {m.role === "agent" && <div className="dz-assistant__who"><i className="bi bi-person-check me-1"></i>{m.byName || "Atendente"}</div>}
            <div className="dz-assistant__text">{String(m.text || "").split(/(\*\*[^*]+\*\*)/g).map((part, k) => (/^\*\*[^*]+\*\*$/.test(part) ? <strong key={k}>{part.slice(2, -2)}</strong> : part.replace(/^#{1,4}\s/gm, "")))}</div>
            {m.products?.length > 0 && (
                <div className="dz-assistant__products">
                    {m.products.map((p) => (
                        <Link key={p.id} to={`/product/${p.id}`} className="dz-assistant__product">
                            <img src={p.image || PLACEHOLDER_IMG} alt="" />
                            <span className="min-w-0">
                                <span className="d-block text-truncate">{p.name}</span>
                                <strong>{formatCurrency(p.price)}</strong>{p.oldPrice ? <s className="ms-1 text-muted small">{formatCurrency(p.oldPrice)}</s> : null}
                                {p.stock <= 0 && <span className="ms-1 text-danger small">esgotado</span>}
                            </span>
                        </Link>
                    ))}
                </div>
            )}
            {m.handoff && canHandoff && <button type="button" className="btn btn-sm btn-dz mt-2" onClick={onHandoff}><i className="bi bi-headset me-1"></i>Falar com atendente</button>}
        </div>
    );
}

export function AssistantWidget() {
    const { isAuthenticated } = useAuthContext();
    const location = useLocation();
    const [enabled, setEnabled] = useState(false);
    const [open, setOpen] = useState(false);
    const [scope, setScope] = useState({ scope: "platform" }); // { scope, storeId, storeName, productId }
    const [conv, setConv] = useState(null); // { id, status, messages }
    const [text, setText] = useState("");
    const [sending, setSending] = useState(false);
    const [error, setError] = useState("");
    const [handoffForm, setHandoffForm] = useState(null); // visitante: { name, phone }
    const listRef = useRef(null);
    const key = scope.scope === "store" ? `store:${scope.storeId}` : "platform";

    useEffect(() => {
        // Redes móveis falham com frequência: tentar de novo antes de esconder o botão
        let alive = true, timer;
        const load = (attempt = 0) => http.get("/assistant/status")
            .then((r) => alive && setEnabled(!!r.enabled))
            .catch(() => { if (alive && attempt < 4) timer = setTimeout(() => load(attempt + 1), 2000 * (attempt + 1)); });
        load();
        const retry = () => load();
        window.addEventListener("online", retry);
        return () => { alive = false; clearTimeout(timer); window.removeEventListener("online", retry); };
    }, []);

    useEffect(() => {
        const onOpen = (e) => {
            const d = e.detail || {};
            setScope(d.scope === "store" ? { scope: "store", storeId: d.storeId, storeName: d.storeName, productId: d.productId } : { scope: "platform" });
            setOpen(true);
        };
        window.addEventListener("assistant:open", onOpen);
        return () => window.removeEventListener("assistant:open", onOpen);
    }, []);

    // Carrega a conversa em curso deste âmbito
    useEffect(() => {
        if (!open) return undefined;
        let alive = true;
        setConv(null);
        setError("");
        setHandoffForm(null);
        const q = new URLSearchParams({ scope: scope.scope, ...(scope.storeId ? { storeId: scope.storeId } : {}), ...(isAuthenticated ? {} : { guestKey: guestKey() }) });
        http.get(`/assistant/latest?${q}`).then((r) => alive && setConv(r.conversation)).catch(() => {});
        return () => { alive = false; };
    }, [open, key, isAuthenticated, scope.scope, scope.storeId]);

    const merge = useCallback((incoming, id) => {
        setConv((c) => {
            if (!c || c.id !== id) return { ...incoming, id };
            const byI = new Map(c.messages.map((m) => [m.i, m]));
            for (const m of incoming.messages) byI.set(m.i, m);
            return { ...c, ...incoming, id, messages: [...byI.values()].sort((a, b) => a.i - b.i) };
        });
    }, []);

    // Com atendente: verifica respostas novas
    const waiting = conv && ["waiting_human", "human"].includes(conv.status);
    useEffect(() => {
        if (!open || !waiting) return undefined;
        const t = setInterval(() => {
            const last = conv.messages.at(-1)?.i ?? -1;
            const q = new URLSearchParams({ after: last, ...(isAuthenticated ? {} : { guestKey: guestKey() }) });
            http.get(`/assistant/conversations/${conv.id}?${q}`).then((r) => merge(r.conversation, conv.id)).catch(() => {});
        }, 5000);
        return () => clearInterval(t);
    }, [open, waiting, conv, isAuthenticated, merge]);

    useEffect(() => {
        listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
    }, [conv?.messages?.length, open]);

    const send = async (value) => {
        const msg = (value ?? text).trim();
        if (!msg || sending) return;
        setSending(true);
        setError("");
        setText("");
        // Mostra já a mensagem do utilizador
        setConv((c) => ({ id: c?.id, status: c?.status || "bot", messages: [...(c?.messages || []), { role: "user", text: msg, i: (c?.messages?.at(-1)?.i ?? -1) + 0.5, pending: true }] }));
        try {
            const r = await http.post("/assistant/messages", {
                scope: scope.scope, storeId: scope.storeId, conversationId: conv?.status === "closed" ? undefined : conv?.id, text: msg,
                guestKey: isAuthenticated ? undefined : guestKey(),
                context: { productId: scope.productId, page: location.pathname },
            });
            setConv((c) => {
                const base = c && c.id === r.conversationId ? c.messages.filter((m) => !m.pending) : [];
                const byI = new Map(base.map((m) => [m.i, m]));
                for (const m of r.conversation.messages) byI.set(m.i, m);
                return { ...r.conversation, id: r.conversationId, messages: [...byI.values()].sort((a, b) => a.i - b.i) };
            });
        } catch (e) {
            setConv((c) => c && { ...c, messages: c.messages.filter((m) => !m.pending) });
            setText(msg);
            setError((e.code || e.response?.code) === "BOT_UNAVAILABLE" ? "O assistente desta loja não está activo. Use \"Falar com o vendedor\"." : errorMessage(e));
        } finally {
            setSending(false);
        }
    };

    const handoff = async (extra = {}) => {
        if (!conv?.id) {
            // Ainda sem conversa: cria-a com o pedido
            return send("Quero falar com um atendente.");
        }
        if (!isAuthenticated && !handoffForm && !extra.confirmed) { setHandoffForm({ name: "", phone: "" }); return; }
        try {
            const r = await http.post(`/assistant/conversations/${conv.id}/handoff`, { guestKey: isAuthenticated ? undefined : guestKey(), name: handoffForm?.name, phone: handoffForm?.phone, reason: extra.reason });
            merge(r.conversation, conv.id);
            setHandoffForm(null);
        } catch (e) {
            setError(errorMessage(e));
        }
    };

    if (!enabled && scope.scope === "platform" && !open) return null;
    // Não mostrar nos painéis de gestão
    if (/^\/(admin|courier|logistics)/.test(location.pathname)) return null;

    const title = scope.scope === "store" ? scope.storeName || "Assistente da loja" : "Assistente DUBANING";
    const canHandoff = conv?.status === "bot";
    const messages = conv?.messages || [];

    return (
        <>
            {!open && (
                <button type="button" className="dz-assistant__fab" onClick={() => { setScope({ scope: "platform" }); setOpen(true); }} aria-label="Abrir assistente IA">
                    <i className="bi bi-stars" aria-hidden="true"></i>
                    <span className="dz-assistant__fab-label">Assistente</span>
                </button>
            )}
            {open && (
                <div className="dz-assistant" role="dialog" aria-label={title}>
                    <div className="dz-assistant__head">
                        {scope.scope === "store" ? <i className="bi bi-shop fs-5"></i> : <BrandMark size={26} />}
                        <div className="flex-grow-1 min-w-0">
                            <div className="fw-bold text-truncate">{title}</div>
                            <small className="opacity-75">{waiting ? (conv.status === "human" ? "A falar com um atendente" : "À espera de um atendente…") : "Assistente virtual · responde na hora"}</small>
                        </div>
                        {canHandoff && <button type="button" className="btn btn-sm btn-light" onClick={() => handoff()} title="Falar com atendente"><i className="bi bi-headset"></i></button>}
                        <button type="button" className="btn btn-sm btn-light" onClick={() => setOpen(false)} aria-label="Fechar"><i className="bi bi-x-lg"></i></button>
                    </div>
                    <div className="dz-assistant__body" ref={listRef}>
                        {!messages.length && (
                            <div className="dz-assistant__welcome">
                                <p className="mb-2">Olá! {scope.scope === "store" ? `Sou o assistente da ${scope.storeName || "loja"}. Posso ajudar a escolher produtos e tirar dúvidas.` : "Sou o assistente da DUBANING. Posso ajudar a encontrar produtos, pagar, seguir pedidos ou começar a vender."}</p>
                                <div className="d-flex flex-wrap gap-1">
                                    {SUGGESTIONS[scope.scope].map((s) => <button key={s} type="button" className="dz-chip" onClick={() => send(s)}>{s}</button>)}
                                </div>
                                <small className="text-muted d-block mt-2"><i className="bi bi-shield-lock me-1"></i>Nunca partilhe o PIN da carteira, senhas ou códigos SMS.</small>
                            </div>
                        )}
                        {messages.map((m) => <Bubble key={m.i} m={m} canHandoff={canHandoff} onHandoff={() => handoff()} />)}
                        {sending && <div className="dz-assistant__msg is-bot"><span className="dz-assistant__typing"><span /><span /><span /></span></div>}
                        {handoffForm && (
                            <div className="dz-assistant__handoff">
                                <div className="small fw-semibold mb-1">Como o podemos contactar? (opcional)</div>
                                <input className="form-control form-control-sm mb-1" placeholder="Nome" value={handoffForm.name} onChange={(e) => setHandoffForm((f) => ({ ...f, name: e.target.value }))} aria-label="Nome" />
                                <input className="form-control form-control-sm mb-2" placeholder="Telemóvel" inputMode="tel" value={handoffForm.phone} onChange={(e) => setHandoffForm((f) => ({ ...f, phone: e.target.value }))} aria-label="Telemóvel" />
                                <div className="d-flex gap-2">
                                    <button type="button" className="btn btn-sm btn-dz" onClick={() => handoff({ confirmed: true })}>Chamar atendente</button>
                                    <button type="button" className="btn btn-sm btn-light" onClick={() => setHandoffForm(null)}>Cancelar</button>
                                </div>
                            </div>
                        )}
                    </div>
                    {error && <div className="dz-assistant__error">{error}</div>}
                    <form className="dz-assistant__input" onSubmit={(e) => { e.preventDefault(); send(); }}>
                        <input className="form-control" placeholder={waiting ? "Escreva ao atendente…" : "Escreva a sua pergunta…"} value={text} maxLength={1500} onChange={(e) => setText(e.target.value)} aria-label="Mensagem" />
                        <button type="submit" className="btn btn-dz" disabled={sending || !text.trim()} aria-label="Enviar"><i className="bi bi-send"></i></button>
                    </form>
                </div>
            )}
        </>
    );
}
