import React, { useState } from "react";
import { Star } from "lucide-react";

export function StarRating({ rating = 0, interactive = false, onChange, size = 20 }) {
    const [hoverRating, setHoverRating] = useState(0);

    const handleClick = (value) => {
        if (interactive && onChange) {
            onChange(value);
        }
    };

    const handleMouseEnter = (value) => {
        if (interactive) {
            setHoverRating(value);
        }
    };

    const handleMouseLeave = () => {
        if (interactive) {
            setHoverRating(0);
        }
    };

    const stars = [];
    const activeRating = hoverRating || rating;

    for (let i = 1; i <= 5; i++) {
        const isFilled = i <= activeRating;
        stars.push(
            <Star
                key={i}
                size={size}
                className={interactive ? "cursor-pointer transition-all duration-150 hover:scale-110" : ""}
                color={isFilled ? "#FFB800" : "#E2E8F0"}
                fill={isFilled ? "#FFB800" : "none"}
                onClick={() => handleClick(i)}
                onMouseEnter={() => handleMouseEnter(i)}
                onMouseLeave={handleMouseLeave}
                style={{ cursor: interactive ? "pointer" : "default", marginRight: "2px" }}
            />
        );
    }

    return <div className="d-inline-flex align-items-center">{stars}</div>;
}
