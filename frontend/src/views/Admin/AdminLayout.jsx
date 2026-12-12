import { DashboardShell } from "../../components/DashboardShell";

const NAV = [
    { group: "Geral" },
    { to: "/admin", end: true, icon: "bi-speedometer2", label: "Visão geral" },
    { to: "/admin/orders", icon: "bi-bag-check", label: "Pedidos" },
    { to: "/admin/finance", icon: "bi-cash-coin", label: "Finanças" },
    { to: "/admin/documents", icon: "bi-files", label: "Documentos fiscais" },
    { to: "/admin/legal", icon: "bi-file-earmark-check", label: "Documentos legais" },
    { to: "/admin/support", icon: "bi-headset", label: "Atendimento" },
    { group: "Marketplace" },
    { to: "/admin/applications", icon: "bi-person-vcard", label: "Candidaturas" },
    { to: "/admin/stores", icon: "bi-shop", label: "Lojas" },
    { to: "/admin/products", icon: "bi-box-seam", label: "Produtos" },
    { to: "/admin/users", icon: "bi-people", label: "Utilizadores" },
    { to: "/admin/reports", icon: "bi-flag", label: "Denúncias" },
    { group: "Logística" },
    { to: "/admin/carriers", icon: "bi-truck", label: "Transportadoras" },
    { group: "Marketing" },
    { to: "/admin/campaigns", icon: "bi-megaphone", label: "Campanhas" },
    { to: "/admin/banners", icon: "bi-images", label: "Banners" },
    { to: "/admin/coupons", icon: "bi-ticket-perforated", label: "Cupões" },
    { group: "Plataforma" },
    { to: "/admin/settings", icon: "bi-sliders", label: "Definições" },
    { to: "/admin/audit", icon: "bi-journal-check", label: "Auditoria" },
];

export function AdminLayout() {
    return <DashboardShell badge="Administração" nav={NAV} title="Administração DUBANING" />;
}

export default AdminLayout;
