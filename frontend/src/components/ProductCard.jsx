import { Link } from "react-router-dom";
import { formatCurrency } from "../services/format";
import { PLACEHOLDER_IMG } from "../constants/catalog";
import { discountPercent, finalPrice, formatSold } from "../services/product";

/**
 * Cartão de produto padrão do marketplace.
 * variant="compact" esconde loja/localização (para carrosséis de ofertas).
 */
export function ProductCard({ product, variant = "default" }) {
    const pct = discountPercent(product);
    const img = product.images?.[0] || PLACEHOLDER_IMG;
    const lowStock = product.stock > 0 && product.stock <= 5;
    const outOfStock = product.stock === 0;

    return (
        <Link to={`/product/${product.id}`} className="dz-card text-decoration-none" aria-label={product.name}>
            <div className="dz-card__media">
                <img src={img} alt={product.name} loading="lazy" onError={(e) => (e.currentTarget.src = PLACEHOLDER_IMG)} />
                {pct > 0 && <span className="dz-badge-discount">-{pct}%</span>}
                {outOfStock && <span className="dz-card__overlay">Esgotado</span>}
            </div>
            <div className="dz-card__body">
                <h3 className="dz-card__title" title={product.name}>{product.name}</h3>
                <div className="d-flex align-items-baseline flex-wrap gap-1">
                    <span className="dz-price">{formatCurrency(finalPrice(product))}</span>
                    {pct > 0 && <span className="dz-price-old">{formatCurrency(product.price)}</span>}
                </div>
                {variant !== "compact" && (
                    <>
                        <div className="dz-card__meta">
                            {product.rating ? (
                                <span className="dz-rating">
                                    <i className="bi bi-star-fill" aria-hidden="true"></i> {product.rating.toFixed(1)}
                                </span>
                            ) : null}
                            {product.rating && product.sold ? <span className="dz-dot" aria-hidden="true" /> : null}
                            {formatSold(product.sold) && <span>{formatSold(product.sold)}</span>}
                        </div>
                        <div className="dz-card__tags">
                            {product.store?.verified && (
                                <span className="dz-tag dz-tag--verified"><i className="bi bi-patch-check-fill"></i> Verificado</span>
                            )}
                            {lowStock && <span className="dz-tag dz-tag--warn">Só {product.stock} em stock</span>}
                        </div>
                        {product.store?.city && (
                            <div className="dz-card__loc">
                                <i className="bi bi-geo-alt" aria-hidden="true"></i> {product.store.city}
                            </div>
                        )}
                    </>
                )}
            </div>
        </Link>
    );
}

export function ProductCardSkeleton() {
    return (
        <div className="dz-card" aria-hidden="true">
            <div className="dz-card__media dz-skeleton" />
            <div className="dz-card__body">
                <div className="dz-skeleton mb-2" style={{ height: 14, width: "90%" }} />
                <div className="dz-skeleton mb-2" style={{ height: 14, width: "60%" }} />
                <div className="dz-skeleton" style={{ height: 18, width: "40%" }} />
            </div>
        </div>
    );
}

export function ProductGrid({ products, loading, skeletons = 10, className = "" }) {
    return (
        <div className={`dz-grid ${className}`}>
            {loading && products.length === 0
                ? Array.from({ length: skeletons }).map((_, i) => <ProductCardSkeleton key={i} />)
                : products.map((p) => <ProductCard key={p.id} product={p} />)}
        </div>
    );
}

export default ProductCard;
