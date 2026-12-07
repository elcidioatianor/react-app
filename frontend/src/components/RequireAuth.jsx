import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuthContext } from "../contexts/AuthContext";

/**
 * Protege rotas. Sem sessão → /login (com regresso à página pedida).
 * `roles` restringe o acesso a perfis específicos.
 */
export function RequireAuth({ children, roles }) {
    const { isAuthenticated, user } = useAuthContext();
    const location = useLocation();

    if (!isAuthenticated) {
        return <Navigate to="/login" replace state={{ from: location }} />;
    }

    if (roles && !roles.includes(user?.role)) {
        return (
            <div className="container py-5 text-center" style={{ maxWidth: 520 }}>
                <i className="bi bi-shield-lock display-4 text-muted opacity-50" aria-hidden="true"></i>
                <h1 className="h4 fw-bold mt-3">Sem acesso a esta área</h1>
                <p className="text-muted">A sua conta não tem permissão para ver esta página.</p>
                <Link to="/" className="btn btn-dz px-4">Voltar ao início</Link>
            </div>
        );
    }

    return children ?? <Outlet />;
}
