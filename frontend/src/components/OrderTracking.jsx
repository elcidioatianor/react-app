import { TRACK_STEPS } from "../constants/orders";

const fmt = (d) => new Date(d).toLocaleString("pt-PT", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });

/** Barra de progresso horizontal do pedido. */
export function OrderStepper({ status }) {
    const cancelled = status === "cancelado";
    const idx = cancelled ? 0 : TRACK_STEPS.findIndex((s) => s.key === status);
    const pct = idx <= 0 ? 0 : (idx / (TRACK_STEPS.length - 1)) * 84;
    return (
        <div className={`dz-stepper ${cancelled ? "cancelled" : ""}`} role="list" aria-label="Progresso do pedido">
            <div className="dz-stepper__bar" style={{ width: `${pct}%` }} />
            {TRACK_STEPS.map((s, i) => {
                const state = i < idx || (status === "entregue" && i === idx) ? "done" : i === idx ? "current" : "";
                return (
                    <div key={s.key} className={`dz-stepper__step ${state}`} role="listitem" aria-current={state === "current" ? "step" : undefined}>
                        <div className="dz-stepper__dot"><i className={`bi ${state === "done" ? "bi-check-lg" : s.icon}`} aria-hidden="true"></i></div>
                        <span>{s.label}</span>
                    </div>
                );
            })}
        </div>
    );
}

/** Linha do tempo vertical com os eventos (mais recente no topo). */
export function OrderTimeline({ events = [] }) {
    if (!events.length) return <p className="text-muted small mb-0">Sem actualizações ainda.</p>;
    const list = [...events].reverse();
    return (
        <ul className="dz-timeline">
            {list.map((e, i) => (
                <li key={e.id || `${e.createdAt}-${i}`} className={`${i === 0 ? "latest" : ""} ${e.status === "cancelado" && i === 0 ? "cancel" : ""}`}>
                    <div className="dz-timeline__title">{e.title}</div>
                    {e.note && <div className="small text-secondary">{e.note}</div>}
                    <div className="dz-timeline__meta">
                        {fmt(e.createdAt)}
                        {e.location ? ` · ${e.location}` : ""}
                        {e.lat && e.lng ? <> · <i className="bi bi-geo-alt-fill"></i> GPS</> : null}
                    </div>
                </li>
            ))}
        </ul>
    );
}
