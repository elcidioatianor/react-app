import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Dropdown } from "react-bootstrap";
import { http } from "../services/api";
import { NOTIF_TYPES } from "../constants/orders";

const ago = (d) => {
    const s = Math.floor((Date.now() - new Date(d)) / 1000);
    if (s < 60) return "agora";
    if (s < 3600) return `há ${Math.floor(s / 60)} min`;
    if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
    return new Date(d).toLocaleDateString("pt-PT", { day: "numeric", month: "short" });
};

/** Sino com contador de notificações não lidas (actualiza a cada 60 s). */
export function NotificationBell({ allLink = "/account/notifications", className = "", dark = false }) {
    const [unread, setUnread] = useState(0);
    const [items, setItems] = useState(null);
    const navigate = useNavigate();

    const poll = useCallback(() => {
        http.get("/account/notifications/unread-count").then((d) => setUnread(d?.unread || 0)).catch(() => {});
    }, []);

    useEffect(() => {
        poll();
        const t = setInterval(poll, 60000);
        window.addEventListener("notifications:changed", poll);
        return () => {
            clearInterval(t);
            window.removeEventListener("notifications:changed", poll);
        };
    }, [poll]);

    const onToggle = (open) => {
        if (open) http.get("/account/notifications?limit=8").then((d) => { setItems(d.items); setUnread(d.unread); }).catch(() => setItems([]));
    };

    const open = async (n) => {
        if (!n.readAt) {
            const d = await http.post("/account/notifications/read", { ids: [n.id] }).catch(() => null);
            if (d) setUnread(d.unread);
        }
        if (n.link) navigate(n.link);
    };

    const readAll = async () => {
        const d = await http.post("/account/notifications/read", {}).catch(() => null);
        if (d) {
            setUnread(0);
            setItems((list) => list?.map((n) => ({ ...n, readAt: n.readAt || new Date().toISOString() })));
        }
    };

    return (
        <Dropdown align="end" onToggle={onToggle} className={className}>
            <Dropdown.Toggle as="button" className={`btn btn-link p-1 dz-bell text-decoration-none ${dark ? "text-white" : "text-body"}`} aria-label={`Notificações${unread ? `, ${unread} por ler` : ""}`} bsPrefix="x">
                <i className="bi bi-bell fs-5"></i>
                {unread > 0 && <span className="badge rounded-pill bg-danger">{unread > 9 ? "9+" : unread}</span>}
            </Dropdown.Toggle>
            <Dropdown.Menu className="dz-notif-menu shadow">
                <div className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom">
                    <strong>Notificações</strong>
                    {unread > 0 && <button type="button" className="btn btn-link btn-sm p-0 text-decoration-none" style={{ color: "var(--dz-orange)" }} onClick={readAll}>Marcar todas como lidas</button>}
                </div>
                <div style={{ maxHeight: 380, overflowY: "auto" }}>
                    {items === null ? (
                        <div className="text-center py-4"><span className="spinner-border spinner-border-sm text-secondary" /></div>
                    ) : items.length === 0 ? (
                        <div className="dz-empty py-4"><i className="bi bi-bell-slash"></i>Sem notificações</div>
                    ) : (
                        items.map((n) => {
                            const t = NOTIF_TYPES[n.type] || NOTIF_TYPES.info;
                            return (
                                <button type="button" key={n.id} className={`dz-notif w-100 text-start border-0 bg-transparent ${n.readAt ? "" : "unread"}`} onClick={() => open(n)}>
                                    <span className={`dz-notif__icon ${t.tone}`}><i className={`bi ${t.icon}`}></i></span>
                                    <span className="flex-grow-1 min-w-0">
                                        <span className="dz-notif__title d-block">{n.title}</span>
                                        {n.body && <span className="small text-muted d-block text-truncate">{n.body}</span>}
                                        <span className="small text-muted">{ago(n.createdAt)}</span>
                                    </span>
                                </button>
                            );
                        })
                    )}
                </div>
                <Link to={allLink} className="d-block text-center py-2 border-top small fw-semibold text-decoration-none" style={{ color: "var(--dz-orange)" }}>Ver todas</Link>
            </Dropdown.Menu>
        </Dropdown>
    );
}

export default NotificationBell;
