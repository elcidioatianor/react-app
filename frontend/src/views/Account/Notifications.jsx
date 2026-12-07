import { useNavigate, useOutletContext } from "react-router-dom";
import { useState } from "react";
import { useLoader } from "../../hooks/useLoader";
import { http } from "../../services/api";
import { NOTIF_TYPES } from "../../constants/orders";
import { formatDateTime } from "../../services/orders";

export function AccountNotifications() {
    const [onlyUnread, setOnlyUnread] = useState(false);
    const { data, loading, reload } = useLoader(`/account/notifications?limit=100${onlyUnread ? "&unread=1" : ""}`);
    const navigate = useNavigate();
    const ctx = useOutletContext();

    const markAll = async () => {
        await http.post("/account/notifications/read", {});
        window.dispatchEvent(new Event("notifications:changed"));
        ctx?.reloadSummary?.();
        reload();
    };

    const open = async (n) => {
        if (!n.readAt) {
            await http.post("/account/notifications/read", { ids: [n.id] }).catch(() => {});
            window.dispatchEvent(new Event("notifications:changed"));
            ctx?.reloadSummary?.();
        }
        if (n.link) navigate(n.link);
        else reload();
    };

    return (
        <div>
            <div className="dz-page-head">
                <div><h1>Notificações</h1><p>Actualizações dos seus pedidos, entregas e conta.</p></div>
                <div className="d-flex gap-2">
                    <button className={`dz-pill-btn ${onlyUnread ? "active" : ""}`} onClick={() => setOnlyUnread((v) => !v)} aria-pressed={onlyUnread}>Só por ler</button>
                    {data?.unread > 0 && <button className="btn btn-sm btn-outline-secondary" onClick={markAll}><i className="bi bi-check2-all me-1"></i>Marcar todas como lidas</button>}
                </div>
            </div>
            <div className="dz-panel overflow-hidden">
                {loading && !data ? (
                    <div className="text-center py-5"><span className="spinner-border text-secondary" /></div>
                ) : !data?.items?.length ? (
                    <div className="dz-empty"><i className="bi bi-bell-slash"></i>Sem notificações{onlyUnread ? " por ler" : ""}.</div>
                ) : (
                    data.items.map((n) => {
                        const t = NOTIF_TYPES[n.type] || NOTIF_TYPES.info;
                        return (
                            <button type="button" key={n.id} className={`dz-notif w-100 text-start border-0 bg-transparent ${n.readAt ? "" : "unread"}`} onClick={() => open(n)}>
                                <span className={`dz-notif__icon ${t.tone}`}><i className={`bi ${t.icon}`}></i></span>
                                <span className="flex-grow-1 min-w-0">
                                    <span className="dz-notif__title d-block">{n.title}</span>
                                    {n.body && <span className="small text-secondary d-block">{n.body}</span>}
                                    <span className="small text-muted">{formatDateTime(n.createdAt)}</span>
                                </span>
                                {n.link && <i className="bi bi-chevron-right text-muted align-self-center"></i>}
                            </button>
                        );
                    })
                )}
            </div>
        </div>
    );
}

export default AccountNotifications;
