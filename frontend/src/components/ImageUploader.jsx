import { useRef, useState } from "react";
import { xhr, errorMessage } from "../services/api";

const ACCEPT = "image/jpeg,image/png,image/webp";
const MAX_MB = 5;

/**
 * Carregamento de fotos com pré-visualização, capa (1.ª foto), reordenação e remoção.
 * value: string[] (URLs) · onChange(urls) · folder: products | stores | avatars
 */
export function ImageUploader({ value = [], onChange, folder = "products", max = 8, single = false, error }) {
    const inputRef = useRef(null);
    const [uploading, setUploading] = useState(0);
    const [problem, setProblem] = useState("");
    const [dragOver, setDragOver] = useState(false);
    const [urlMode, setUrlMode] = useState(false);
    const [url, setUrl] = useState("");
    const limit = single ? 1 : max;

    const upload = async (fileList) => {
        setProblem("");
        let files = [...fileList].filter((f) => f.type.startsWith("image/"));
        const tooBig = files.find((f) => f.size > MAX_MB * 1024 * 1024);
        if (tooBig) return setProblem(`"${tooBig.name}" tem mais de ${MAX_MB} MB.`);
        if (!files.length) return setProblem("Escolha imagens JPG, PNG ou WebP.");
        const room = single ? 1 : limit - value.length;
        if (room <= 0) return setProblem(`Máximo de ${limit} fotos.`);
        files = files.slice(0, room);

        const form = new FormData();
        files.forEach((f) => form.append("images", f));
        setUploading(files.length);
        try {
            const res = await xhr.post(`/uploads/${folder}`, form, { timeout: 60000 });
            const { urls } = res.json();
            onChange(single ? urls.slice(0, 1) : [...value, ...urls]);
        } catch (err) {
            setProblem(errorMessage(err, "Não foi possível carregar as fotos."));
        } finally {
            setUploading(0);
            if (inputRef.current) inputRef.current.value = "";
        }
    };

    const remove = (i) => onChange(value.filter((_, idx) => idx !== i));
    const makeCover = (i) => onChange([value[i], ...value.filter((_, idx) => idx !== i)]);
    const move = (i, dir) => {
        const j = i + dir;
        if (j < 0 || j >= value.length) return;
        const next = [...value];
        [next[i], next[j]] = [next[j], next[i]];
        onChange(next);
    };
    const addUrl = () => {
        const u = url.trim();
        if (!/^https?:\/\/\S+$/i.test(u)) return setProblem("Endereço inválido (deve começar por https://).");
        onChange(single ? [u] : [...value, u].slice(0, limit));
        setUrl("");
        setUrlMode(false);
        setProblem("");
    };

    const canAdd = single || value.length < limit;

    return (
        <div>
            <div className="dz-uploader">
                {value.map((src, i) => (
                    <div className={`dz-uploader__item ${i === 0 && !single ? "cover" : ""}`} key={`${src}-${i}`}>
                        <img src={src} alt={`Foto ${i + 1}`} />
                        {i === 0 && !single && <span className="dz-uploader__badge">Capa</span>}
                        <div className="dz-uploader__tools">
                            {!single && i > 0 && <button type="button" onClick={() => makeCover(i)} title="Usar como capa" aria-label={`Usar foto ${i + 1} como capa`}><i className="bi bi-star"></i></button>}
                            {!single && i > 0 && <button type="button" onClick={() => move(i, -1)} title="Mover para a esquerda" aria-label={`Mover foto ${i + 1} para a esquerda`}><i className="bi bi-arrow-left"></i></button>}
                            {!single && i < value.length - 1 && <button type="button" onClick={() => move(i, 1)} title="Mover para a direita" aria-label={`Mover foto ${i + 1} para a direita`}><i className="bi bi-arrow-right"></i></button>}
                            <button type="button" onClick={() => remove(i)} title="Remover" aria-label={`Remover foto ${i + 1}`} className="danger"><i className="bi bi-trash"></i></button>
                        </div>
                    </div>
                ))}
                {Array.from({ length: uploading }).map((_, i) => (
                    <div className="dz-uploader__item dz-skeleton d-grid" style={{ placeItems: "center" }} key={`up-${i}`}>
                        <span className="spinner-border spinner-border-sm text-secondary" />
                    </div>
                ))}
                {canAdd && !uploading && (
                    <button
                        type="button"
                        className={`dz-uploader__drop ${dragOver ? "over" : ""} ${error ? "invalid" : ""}`}
                        onClick={() => inputRef.current?.click()}
                        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
                        onDragLeave={() => setDragOver(false)}
                        onDrop={(e) => { e.preventDefault(); setDragOver(false); upload(e.dataTransfer.files); }}
                    >
                        <i className="bi bi-camera"></i>
                        <span>{value.length ? (single ? "Trocar foto" : "Adicionar") : single ? "Carregar foto" : "Adicionar fotos"}</span>
                        <small>{single ? "JPG, PNG ou WebP" : `${value.length}/${limit} · arraste ou toque`}</small>
                    </button>
                )}
            </div>
            <input ref={inputRef} type="file" accept={ACCEPT} multiple={!single} hidden onChange={(e) => upload(e.target.files)} />

            {(problem || error) && <div className="text-danger small mt-2"><i className="bi bi-exclamation-circle me-1"></i>{problem || error}</div>}
            <div className="d-flex flex-wrap align-items-center gap-2 mt-2">
                {!single && <small className="text-muted">A primeira foto é a capa. Fotos nítidas com fundo claro vendem mais.</small>}
                {!urlMode ? (
                    <button type="button" className="btn btn-link btn-sm p-0 ms-auto text-decoration-none" onClick={() => setUrlMode(true)}>Usar endereço de imagem</button>
                ) : (
                    <div className="input-group input-group-sm mt-1">
                        <input className="form-control" placeholder="https://…" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addUrl())} aria-label="Endereço da imagem" autoFocus />
                        <button type="button" className="btn btn-outline-secondary" onClick={addUrl}>Adicionar</button>
                        <button type="button" className="btn btn-light" onClick={() => setUrlMode(false)} aria-label="Cancelar"><i className="bi bi-x"></i></button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default ImageUploader;
