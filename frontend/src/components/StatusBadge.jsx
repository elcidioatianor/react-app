import { ORDER_STATUS } from "../constants/orders";

export function StatusBadge({ status, short = false }) {
    const s = ORDER_STATUS[status] || { label: status, short: status, color: "#475569", bg: "#F1F5F9" };
    return (
        <span className="dz-status" style={{ color: s.color, background: s.bg }}>
            {short ? s.short : s.label}
        </span>
    );
}

export default StatusBadge;
