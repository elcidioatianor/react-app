import { useSearchParams } from "react-router-dom";
import { useLoader } from "../../hooks/useLoader";

/** Lista paginada do admin, com filtros guardados no URL. */
export function useAdminList(endpoint) {
    const [params, setParams] = useSearchParams();
    const qs = params.toString();
    const loader = useLoader(`${endpoint}${qs ? `?${qs}` : ""}`);
    const setParam = (key, value) => {
        const next = new URLSearchParams(params);
        value ? next.set(key, value) : next.delete(key);
        if (key !== "page") next.delete("page");
        setParams(next);
    };
    return { ...loader, params, setParam };
}
