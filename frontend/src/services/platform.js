import { useEffect, useState } from "react";
import { http } from "./api";
import { PLATFORM } from "../views/Info/content";

// Definições públicas da plataforma (comissão, contactos, anúncio do topo), geridas no painel admin
let cache = null;
let promise = null;

export function loadPlatform() {
    if (!promise) {
        promise = http.get("/content/settings")
            .then((s) => (cache = { ...PLATFORM, ...s }))
            .catch(() => { promise = null; return (cache = cache || { ...PLATFORM }); });
    }
    return promise;
}

export function refreshPlatform() {
    promise = null;
    return loadPlatform();
}

export function usePlatform() {
    const [value, setValue] = useState(cache || PLATFORM);
    useEffect(() => {
        let alive = true;
        loadPlatform().then((v) => alive && setValue(v));
        return () => { alive = false; };
    }, []);
    return value;
}
