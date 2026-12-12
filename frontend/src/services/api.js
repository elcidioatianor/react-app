import { XHR } from './xhr';
import { errors } from './errors';

// Cliente HTTP global. O access token vive apenas em memória; o refresh token é um cookie httpOnly.
const baseURL = import.meta.env.VITE_API_URL;
const xhr = new XHR(baseURL);
let accessToken = null;
let refreshing = null; // pedido de refresh em curso (partilhado entre pedidos concorrentes)

xhr.defaultOptions.timeout = 15000;

export const setAccessToken = (token) => {
    accessToken = token || null;
};

function csrfToken() {
    const c = document.cookie.split('; ').find((cookie) => cookie.startsWith('csrfToken='));
    return c ? c.split('=')[1] : null;
}

xhr.transformRequest(async (config) => {
    config.headers = config.headers || {};
    const csrf = csrfToken();
    if (csrf) config.headers['X-CSRF-Token'] = csrf;
    if (accessToken) config.headers['Authorization'] = `Bearer ${accessToken}`;
    return config;
});

xhr.transformResponse(async (res) => {
    try {
        const { accessToken: newToken } = res.json() || {};
        if (newToken) accessToken = newToken;
    } catch {
        // resposta sem JSON
    }
    return res;
});

async function refreshSession() {
    if (!refreshing) {
        refreshing = xhr
            .post('/auth/refresh', {}, { _isRefresh: true })
            .then((res) => {
                accessToken = res.json().accessToken;
                return accessToken;
            })
            .finally(() => {
                refreshing = null;
            });
    }
    return refreshing;
}

// Access token expirado → renova a sessão uma vez e repete o pedido original
xhr.interceptError(async (error, config) => {
    // Primeiro pedido sem cookie CSRF: a resposta 403 já traz o cookie → repetir uma vez
    if (error.status === 403 && error.response?.message === 'Token CSRF inválido' && !config._csrfRetried) {
        return xhr.request(config.url, { ...config, _csrfRetried: true });
    }
    // Acção que exige aceitar a versão em vigor de um documento legal
    if (error.status === 428) window.dispatchEvent(new Event('legal:required'));
    const expired = error.status === 401 && error.code === errors.EACCESS_EXPIRED;
    if (!expired || config._isRefresh || config._retried) throw error;

    try {
        await refreshSession();
    } catch {
        accessToken = null;
        window.dispatchEvent(new Event('auth:expired'));
        throw error;
    }
    return xhr.request(config.url, { ...config, _retried: true });
});

/** Mensagem de erro legível a partir de um erro do cliente HTTP. */
export function errorMessage(err, fallback = 'Ocorreu um erro. Tente novamente.') {
    if (!err) return fallback;
    if (err.status === 0) return 'Sem ligação ao servidor. Verifique a internet.';
    if (err.status === 429) return err.response?.message || 'Demasiadas tentativas. Aguarde um pouco.';
    return err.response?.message || fallback;
}

export { xhr };

const json = (res) => {
    try {
        return res.json();
    } catch {
        return null;
    }
};

/** Atalhos que devolvem directamente o JSON da resposta. */
export const http = {
    get: (path) => xhr.get(path).then(json),
    post: (path, body = {}) => xhr.post(path, body).then(json),
    put: (path, body = {}) => xhr.put(path, body).then(json),
    patch: (path, body = {}) => xhr.patch(path, body).then(json),
    del: (path) => xhr.delete(path).then(json),
};
