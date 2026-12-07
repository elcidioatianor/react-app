import { DashboardShell } from "../../components/DashboardShell";

const NAV = [
    { group: "Entregas" },
    { to: "/courier", end: true, icon: "bi-bicycle", label: "Em curso" },
    { to: "/courier/done", icon: "bi-check2-all", label: "Concluídas" },
];

export function CourierLayout() {
    return <DashboardShell badge="Estafeta" nav={NAV} title="As minhas entregas" />;
}

export default CourierLayout;
