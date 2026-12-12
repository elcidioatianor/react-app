import { xhr } from "./api";

/** Descarrega um ficheiro privado (com o token da sessão) e devolve um URL local (blob:). */
export async function privateFileUrl(path) {
    const res = await xhr.get(path, { responseType: "blob", headers: { Accept: "*/*" }, timeout: 60000 });
    return URL.createObjectURL(res.blob());
}

/** Abre um ficheiro privado num separador novo. */
export async function openPrivateFile(path) {
    const tab = window.open("", "_blank");
    const url = await privateFileUrl(path);
    if (tab) tab.location.href = url;
    else window.location.href = url;
    setTimeout(() => URL.revokeObjectURL(url), 60000);
}
