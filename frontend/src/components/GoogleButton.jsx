import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { http, errorMessage } from "../services/api";
import { useAuthContext } from "../contexts/AuthContext";
import { homeForRole } from "../services/roles";

let providersPromise = null;
const getProviders = () => (providersPromise ||= http.get("/auth/providers").catch(() => ({})));

let gsiPromise = null;
function loadGsi() {
    if (!gsiPromise) {
        gsiPromise = new Promise((resolve, reject) => {
            if (window.google?.accounts?.id) return resolve();
            const s = document.createElement("script");
            s.src = "https://accounts.google.com/gsi/client";
            s.async = true;
            s.onload = resolve;
            s.onerror = () => { gsiPromise = null; reject(new Error("Falha ao carregar o Google")); };
            document.head.appendChild(s);
        });
    }
    return gsiPromise;
}

/**
 * Botão oficial "Iniciar sessão com Google". Só aparece se o servidor tiver GOOGLE_CLIENT_ID.
 * onError(msg) recebe mensagens para mostrar no formulário.
 */
export function GoogleButton({ text = "continue_with", from, onError }) {
    const ref = useRef(null);
    const navigate = useNavigate();
    const { loginWithSession } = useAuthContext();
    const [clientId, setClientId] = useState(null);
    const [busy, setBusy] = useState(false);

    useEffect(() => {
        let alive = true;
        getProviders().then((p) => alive && setClientId(p?.google || null));
        return () => { alive = false; };
    }, []);

    useEffect(() => {
        if (!clientId) return;
        let alive = true;
        loadGsi()
            .then(() => {
                if (!alive || !ref.current) return;
                window.google.accounts.id.initialize({
                    client_id: clientId,
                    ux_mode: "popup",
                    callback: async ({ credential }) => {
                        setBusy(true);
                        try {
                            const res = await http.post("/auth/google", { credential });
                            if (res.needsPhone) {
                                navigate("/complete-signup", { state: { signupToken: res.signupToken, profile: res.profile, from } });
                            } else {
                                loginWithSession(res.user);
                                navigate(from || homeForRole(res.user?.role), { replace: true });
                            }
                        } catch (err) {
                            onError?.(errorMessage(err, "Não foi possível entrar com o Google."));
                        } finally {
                            setBusy(false);
                        }
                    },
                });
                window.google.accounts.id.renderButton(ref.current, {
                    theme: "outline", size: "large", shape: "pill", text, logo_alignment: "center",
                    width: Math.min(ref.current.offsetWidth || 360, 400), locale: "pt-PT",
                });
            })
            .catch(() => onError?.("Não foi possível carregar o login com Google."));
        return () => { alive = false; };
    }, [clientId, text, from, navigate, loginWithSession, onError]);

    if (!clientId) return null;
    return (
        <>
            <div className="dz-or"><span>ou</span></div>
            <div className="position-relative d-flex justify-content-center" style={{ minHeight: 44 }}>
                <div ref={ref} className="w-100 d-flex justify-content-center" aria-label="Entrar com Google" />
                {busy && <div className="position-absolute top-0 start-0 w-100 h-100 d-grid bg-white bg-opacity-75" style={{ placeItems: "center" }}><span className="spinner-border spinner-border-sm text-secondary" /></div>}
            </div>
        </>
    );
}

export default GoogleButton;
