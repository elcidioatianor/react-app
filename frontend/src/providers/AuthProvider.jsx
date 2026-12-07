import { useState, useEffect, useCallback } from "react";
import { AuthContext } from "../contexts/AuthContext";
import { xhr, setAccessToken, errorMessage } from "../services/api";
import { LoadingOverlay } from "../components/LoadingOverlay";
import { startCartSync, stopCartSync } from "../services/cartSync";

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(null);

    const refreshUser = useCallback(async () => {
        const res = await xhr.post("/auth/profile", {});
        const profile = res.json();
        setUser(profile);
        return profile;
    }, []);

    // Restaurar sessão (o interceptor renova o access token a partir do cookie de refresh)
    useEffect(() => {
        xhr.post("/auth/profile", {})
            .then((res) => setUser(res.json()))
            .catch(() => setUser(null))
            .finally(() => setLoading(false));

        const onExpired = () => { stopCartSync({ clear: true }); setUser(null); };
        window.addEventListener("auth:expired", onExpired);
        return () => window.removeEventListener("auth:expired", onExpired);
    }, []);

    const register = async (formData) => {
        try {
            const res = await xhr.post("/auth/register", formData);
            const { user: userData } = res.json();
            setUser(userData);
            setError(null);
            return { done: true, user: userData };
        } catch (err) {
            const text = errorMessage(err, "Erro ao criar conta");
            setError(text);
            return { done: false, error: text };
        }
    };

    const login = async (credentials) => {
        try {
            const res = await xhr.post("/auth/login", credentials);
            const { user: userData } = res.json();
            setUser(userData);
            setError(null);
            return { done: true, user: userData };
        } catch (err) {
            const text = errorMessage(err, "Erro ao entrar");
            setError(text);
            return { done: false, error: text };
        }
    };

    /** Usado após redefinir a senha (a API já devolve uma sessão nova). */
    const loginWithSession = (userData) => {
        setUser(userData);
        setError(null);
    };

    // Carrinho ligado à conta: sincroniza ao entrar
    const userId = user?.id;
    useEffect(() => {
        if (userId) startCartSync();
        return () => stopCartSync();
    }, [userId]);

    const logout = async () => {
        try {
            await xhr.post("/auth/logout", {});
        } catch {
            // mesmo que a API falhe, terminamos a sessão local
        }
        stopCartSync({ clear: true });
        setAccessToken(null);
        setUser(null);
        return true;
    };

    const contextValue = {
        user,
        error,
        setError,
        loading,
        register,
        login,
        loginWithSession,
        logout,
        refreshUser,
        updateUser: setUser,
        isAuthenticated: !!user,
    };

    return (
        <AuthContext value={contextValue}>
            {loading ? <LoadingOverlay isLoading={loading} message="A carregar…" /> : children}
        </AuthContext>
    );
}
