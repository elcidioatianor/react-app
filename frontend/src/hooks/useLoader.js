import { useCallback, useEffect, useRef, useState } from "react";
import { http, errorMessage } from "../services/api";

/**
 * Carrega dados de um endpoint (GET) e expõe { data, loading, error, reload, setData }.
 * Passar `null` como path para não carregar.
 */
export function useLoader(path, { initial = null } = {}) {
    const [state, setState] = useState({ data: initial, loading: !!path, error: null });
    const seq = useRef(0);

    const load = useCallback(async () => {
        if (!path) return;
        const id = ++seq.current;
        setState((s) => ({ ...s, loading: true, error: null }));
        try {
            const data = await http.get(path);
            if (id === seq.current) setState({ data, loading: false, error: null });
        } catch (err) {
            if (id === seq.current) setState((s) => ({ ...s, loading: false, error: errorMessage(err, "Não foi possível carregar os dados.") }));
        }
    }, [path]);

    useEffect(() => {
        load();
    }, [load]);

    const setData = useCallback((updater) => {
        setState((s) => ({ ...s, data: typeof updater === "function" ? updater(s.data) : updater }));
    }, []);

    return { ...state, reload: load, setData };
}
