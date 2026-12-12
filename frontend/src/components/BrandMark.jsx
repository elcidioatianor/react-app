/** Símbolo DUBANING: saco de compras com o D recortado. Mesmo desenho de public/favicon.svg. */
export function BrandMark({ size = 32, className = "" }) {
    return (
        <svg width={size} height={size} viewBox="0 0 64 64" className={`dz-brandmark ${className}`} aria-hidden="true" focusable="false">
            <rect width="64" height="64" rx="14" fill="#EA580C" />
            <path d="M25 21v-3.5a7 7 0 0 1 14 0V21" fill="none" stroke="#fff" strokeWidth="3.6" strokeLinecap="round" />
            <path fill="#fff" fillRule="evenodd" d="M16.5 21h31a2 2 0 0 1 2 1.8l2.3 27a3.6 3.6 0 0 1-3.6 3.9H15.8a3.6 3.6 0 0 1-3.6-3.9l2.3-27a2 2 0 0 1 2-1.8z M25 28.5v17h6.5a8.5 8.5 0 0 0 0-17z" />
            <path fill="#EA580C" fillRule="evenodd" d="M25 28.5h6.5a8.5 8.5 0 0 1 0 17H25z M29.6 33v8h1.9a4 4 0 0 0 0-8z" />
        </svg>
    );
}
