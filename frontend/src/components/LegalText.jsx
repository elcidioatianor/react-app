import { legalAnchor } from "../constants/legal";

/**
 * Mostra o texto de um documento legal (markdown simples: ## / ### / - / **negrito**).
 * Sem HTML: o texto é convertido em elementos React.
 */
function inline(text, key) {
    return String(text).split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((p, i) => (p.startsWith("**") && p.endsWith("**") ? <strong key={`${key}-${i}`}>{p.slice(2, -2)}</strong> : p));
}

export function LegalText({ body, compact = false }) {
    const blocks = String(body || "").split(/\n\s*\n/);
    return (
        <div className={`dz-legal ${compact ? "dz-legal--compact" : ""}`}>
            {blocks.map((block, i) => {
                const lines = block.split("\n");
                if (lines.every((l) => /^\s*- /.test(l))) return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*- /, ""), `${i}-${j}`)}</li>)}</ul>;
                if (/^## /.test(lines[0])) {
                    const id = legalAnchor(lines[0].slice(3));
                    return <div key={i}><h2 id={id}>{lines[0].slice(3)}</h2>{lines.slice(1).map((l, j) => <p key={j}>{inline(l, `${i}-h${j}`)}</p>)}</div>;
                }
                if (/^### /.test(lines[0])) return <h3 key={i}>{lines[0].slice(4)}</h3>;
                if (lines.length > 1 && lines.every((l) => /^\d+\. /.test(l))) return <div key={i}>{lines.map((l, j) => <p key={j}>{inline(l, `${i}-${j}`)}</p>)}</div>;
                return <p key={i}>{inline(lines.join(" "), i)}</p>;
            })}
        </div>
    );
}

export default LegalText;
