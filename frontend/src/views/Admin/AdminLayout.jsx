import { DashboardShell } from "../../components/DashboardShell";

const NAV = [
    { group: "Geral" },
    { to: "/admin", end: true, icon: "bi-speedometer2", label: "Visão geral" },
    { to: "/admin/orders", icon: "bi-bag-check", label: "Pedidos" },
    { group: "Marketplace" },
    { to: "/admin/stores", icon: "bi-shop", label: "Lojas" },
    { to: "/admin/products", icon: "bi-box-seam", label: "Produtos" },
    { to: "/admin/users", icon: "bi-people", label: "Utilizadores" },
    { group: "Logística" },
    { to: "/admin/carriers", icon: "bi-truck", label: "Transportadoras" },
    { group: "Marketing" },
    { to: "/admin/campaigns", icon: "bi-megaphone", label: "Campanhas" },
    { to: "/admin/banners", icon: "bi-images", label: "Banners" },
    { group: "Plataforma" },
    { to: "/admin/settings", icon: "bi-sliders", label: "Definições" },
];

export function AdminLayout() {
    return <DashboardShell badge="Administração" nav={NAV} title="Administração DUBANING" />;
}

export default AdminLayout;
