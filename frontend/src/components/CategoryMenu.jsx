import React from "react";
import { Link } from "react-router-dom";

export function CategoryMenu() {
    const categories = [
        { name: "Eletrónicos", icon: "bi-laptop", slug: "eletronicos" },
        { name: "Moda Feminina", icon: "bi-gender-female", slug: "moda-feminina" },
        { name: "Moda Masculina", icon: "bi-gender-male", slug: "moda-masculina" },
        { name: "Casa & Jardim", icon: "bi-house", slug: "casa-jardim" },
        { name: "Bebés & Brinquedos", icon: "bi-robot", slug: "bebes-brinquedos" },
        { name: "Desporto & Lazer", icon: "bi-bicycle", slug: "desporto-lazer" },
        { name: "Automóveis", icon: "bi-car-front", slug: "automoveis" },
        { name: "Ferramentas", icon: "bi-tools", slug: "ferramentas" },
        { name: "Saúde & Beleza", icon: "bi-heart", slug: "saude-beleza" },
    ];

    return (
        <div className="bg-white rounded-3 shadow-sm h-100 py-2 category-menu">
            <div className="px-3 pb-2 border-bottom">
                <h6 className="fw-bold mb-0"><i className="bi bi-list me-2"></i>Categorias</h6>
            </div>
            <ul className="list-unstyled mb-0 py-1">
                {categories.map((cat) => (
                    <li key={cat.slug} className="category-item">
                        <Link
                            to={`/search?category=${cat.slug}`}
                            className="text-decoration-none text-dark d-flex align-items-center px-3 py-2"
                            style={{ fontSize: '14px' }}
                        >
                            <i className={`bi ${cat.icon} me-3 text-secondary opacity-75`} style={{ width: '20px' }}></i>
                            <span className="flex-grow-1">{cat.name}</span>
                            <i className="bi bi-chevron-right text-secondary" style={{ fontSize: '10px' }}></i>
                        </Link>
                    </li>
                ))}
            </ul>
        </div>
    );
}
