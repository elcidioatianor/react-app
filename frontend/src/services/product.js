// Helpers de apresentação de produtos (preço final, desconto, vendidos)
export const discountPercent = (p) =>
    p.discount > 0 && p.price > 0 ? Math.round((p.discount / p.price) * 100) : 0;

export const finalPrice = (p) => p.finalPrice ?? Math.max(0, p.price - (p.discount || 0));

export function formatSold(n) {
    if (!n) return null;
    if (n >= 1000) return `${(n / 1000).toFixed(1).replace(".", ",")} mil vendidos`;
    return `${n} vendido${n === 1 ? "" : "s"}`;
}
