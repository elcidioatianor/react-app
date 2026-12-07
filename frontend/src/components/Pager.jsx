export function Pager({ page, pages, onPage }) {
    if (!pages || pages <= 1) return null;
    const nums = [];
    for (let i = Math.max(1, page - 2); i <= Math.min(pages, page + 2); i++) nums.push(i);
    return (
        <nav className="d-flex justify-content-center gap-1 py-3" aria-label="Paginação">
            <button type="button" className="dz-pill-btn" disabled={page <= 1} onClick={() => onPage(page - 1)} aria-label="Página anterior"><i className="bi bi-chevron-left"></i></button>
            {nums.map((n) => (
                <button type="button" key={n} className={`dz-pill-btn ${n === page ? "active" : ""}`} onClick={() => onPage(n)} aria-current={n === page ? "page" : undefined}>{n}</button>
            ))}
            <button type="button" className="dz-pill-btn" disabled={page >= pages} onClick={() => onPage(page + 1)} aria-label="Página seguinte"><i className="bi bi-chevron-right"></i></button>
        </nav>
    );
}

export default Pager;
