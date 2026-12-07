/** Página inicial de cada perfil depois do login. */
export function homeForRole(role) {
    if (role === "admin") return "/admin";
    if (role === "courier") return "/courier";
    if (role === "carrier") return "/logistics";
    if (role === "seller") return "/seller/dashboard";
    return "/";
}

export const ROLE_LABELS = { client: "Cliente", seller: "Vendedor", admin: "Administrador", courier: "Estafeta", carrier: "Transportadora" };
