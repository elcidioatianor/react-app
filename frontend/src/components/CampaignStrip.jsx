import { useEffect, useState } from "react";
import { Link } from "react-router-dom";

function parts(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
}

/** Faixa da campanha em destaque (em curso ou agendada) com contagem decrescente. */
export function CampaignStrip({ campaign }) {
    const live = campaign.state === "live";
    const target = new Date(live ? campaign.endsAt : campaign.startsAt).getTime();
    const [left, setLeft] = useState(() => target - Date.now());
    useEffect(() => {
        const t = setInterval(() => setLeft(target - Date.now()), 1000);
        return () => clearInterval(t);
    }, [target]);
    const p = parts(left);
    const pad = (n) => String(n).padStart(2, "0");

    return (
        <Link to={`/campaign/${campaign.slug}`} className="dz-campaign-strip" style={{ "--c-bg": campaign.color, "--c-accent": campaign.accent }}>
            <span className="dz-campaign-strip__icon"><i className={`bi ${live ? "bi-lightning-charge-fill" : "bi-calendar-event"}`}></i></span>
            <span className="flex-grow-1 min-w-0">
                <span className="dz-campaign-strip__kicker">{live ? "A decorrer agora" : "Brevemente"}</span>
                <strong className="d-block text-truncate">{campaign.name}</strong>
                <span className="small opacity-75 d-none d-md-block text-truncate">{campaign.tagline}</span>
            </span>
            <span className="dz-campaign-strip__timer" aria-label={live ? "Termina em" : "Começa em"}>
                <small>{live ? "Termina em" : "Começa em"}</small>
                <span>
                    {p.d > 0 && <><b>{p.d}</b><em>d</em></>}
                    <b>{pad(p.h)}</b><em>:</em><b>{pad(p.m)}</b><em>:</em><b>{pad(p.s)}</b>
                </span>
            </span>
            <i className="bi bi-chevron-right d-none d-sm-block"></i>
        </Link>
    );
}

export default CampaignStrip;
