import { DashboardShell } from "../../components/DashboardShell";

const NAV = [
    { group: "Operação" },
    { to: "/logistics", end: true, icon: "bi-speedometer2", label: "Visão geral" },
    { to: "/logistics/shipments", icon: "bi-box-seam", label: "Envios" },
    { to: "/logistics/couriers", icon: "bi-person-badge", label: "Estafetas" },
    { group: "Empresa" },
    { to: "/logistics/finance", icon: "bi-cash-coin", label: "Finanças" },
    { to: "/logistics/company", icon: "bi-building", label: "Perfil e tarifas" },
];

export function LogisticsLayout() {
    return <DashboardShell badge="Portal da Transportadora" nav={NAV} title="Portal da Transportadora" />;
}

export default LogisticsLayout;
