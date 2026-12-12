import { useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { Dropdown } from "react-bootstrap";
import { useAuthContext } from "../contexts/AuthContext";
import { NotificationBell } from "./NotificationBell";
import { ROLE_LABELS } from "../services/roles";
import { BrandMark } from "./BrandMark";

/**
 * Layout dos painéis (vendedor, administração, estafeta).
 * nav: [{ group?: string, to, icon, label, end?, badge? }]
 */
export function DashboardShell({ badge, nav, title, actions, notificationsLink = "/account/notifications" }) {
    const { user, logout } = useAuthContext();
    const navigate = useNavigate();
    const [open, setOpen] = useState(false);

    const handleLogout = async () => {
        await logout();
        navigate("/login");
    };

    const initials = (user?.name || "?").split(" ").map((p) => p[0]).slice(0, 2).join("").toUpperCase();

    return (
        <div className={`dz-shell ${open ? "open" : ""}`}>
            <aside className="dz-shell__side" aria-label="Menu do painel">
                <div className="dz-shell__brand">
                    <Link to="/" className="dz-logo" style={{ fontSize: "1.5rem" }}><BrandMark size="1.25em" /><span>DUBA</span><span>NING</span></Link>
                    <div><span className="dz-shell__badge">{badge}</span></div>
                </div>
                <nav className="dz-shell__nav">
                    {nav.map((item, i) =>
                        item.group ? (
                            <div className="dz-shell__group" key={`g-${i}`}>{item.group}</div>
                        ) : (
                            <NavLink key={item.to} to={item.to} end={item.end} className={({ isActive }) => `dz-shell__link ${isActive ? "active" : ""}`} onClick={() => setOpen(false)}>
                                <i className={`bi ${item.icon}`} aria-hidden="true"></i>
                                {item.label}
                                {item.badge ? <span className="badge rounded-pill bg-danger">{item.badge}</span> : null}
                            </NavLink>
                        )
                    )}
                </nav>
                <div className="dz-shell__foot">
                    <Link to="/" className="dz-shell__link"><i className="bi bi-shop"></i>Ir para a loja</Link>
                    <button type="button" className="dz-shell__link w-100 border-0 bg-transparent" onClick={handleLogout}><i className="bi bi-box-arrow-left"></i>Terminar sessão</button>
                </div>
            </aside>
            <div className="dz-shell__scrim" onClick={() => setOpen(false)} aria-hidden="true" />

            <div className="dz-shell__main">
                <header className="dz-shell__top">
                    <button type="button" className="dz-shell__burger" onClick={() => setOpen(true)} aria-label="Abrir menu"><i className="bi bi-list"></i></button>
                    <div className="fw-bold text-truncate">{title}</div>
                    <div className="ms-auto d-flex align-items-center gap-2">
                        {actions}
                        <NotificationBell allLink={notificationsLink} />
                        <Dropdown align="end">
                            <Dropdown.Toggle as="button" bsPrefix="x" className="btn btn-link p-0 d-flex align-items-center gap-2 text-decoration-none text-body">
                                <span className="dz-avatar-sm" style={{ width: 36, height: 36, fontSize: ".85rem" }}>
                                    {user?.avatarUrl ? <img src={user.avatarUrl} alt="" /> : initials}
                                </span>
                                <span className="d-none d-md-block text-start lh-sm">
                                    <span className="d-block fw-semibold small">{user?.name}</span>
                                    <span className="d-block text-muted" style={{ fontSize: ".72rem" }}>{ROLE_LABELS[user?.role]}</span>
                                </span>
                            </Dropdown.Toggle>
                            <Dropdown.Menu>
                                <Dropdown.Item as={Link} to="/account/profile"><i className="bi bi-person me-2"></i>Meus dados</Dropdown.Item>
                                <Dropdown.Item as={Link} to="/account/security"><i className="bi bi-shield-lock me-2"></i>Segurança</Dropdown.Item>
                                <Dropdown.Divider />
                                <Dropdown.Item onClick={handleLogout} className="text-danger"><i className="bi bi-box-arrow-left me-2"></i>Terminar sessão</Dropdown.Item>
                            </Dropdown.Menu>
                        </Dropdown>
                    </div>
                </header>
                <main className="dz-shell__content">
                    <Outlet />
                </main>
            </div>
        </div>
    );
}

export default DashboardShell;
