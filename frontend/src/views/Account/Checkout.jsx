import { useEffect, useMemo, useState } from "react";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import { useNotification } from "../../contexts/NotificationContext";
import { useAuthContext } from "../../contexts/AuthContext";
import { useCart } from "../../hooks/useCart";
import { useLoader } from "../../hooks/useLoader";
import { http, errorMessage } from "../../services/api";
import { cartTotal, clearCart, groupByStore } from "../../services/cart";
import { formatCurrency, formatPhone, getCarrier } from "../../services/format";
import { EMPTY_ADDRESS, validateAddress, formatAddress } from "../../services/address";
import { AddressForm } from "../../components/AddressForm";
import { PLACEHOLDER_IMG } from "../../constants/catalog";
import { CARRIER_TYPES } from "../../constants/orders";
import { PaymentStatus } from "../../components/PaymentStatus";
import { PhoneVerifyModal } from "../../components/PhoneVerifyModal";

const PAYMENT_METHODS = [
    { id: "mpesa", short: "MP", label: "M-Pesa", hint: "Vodacom · 84, 85", color: "#E60000", prefixes: ["84", "85"] },
    { id: "emola", short: "eM", label: "e-Mola", hint: "Movitel · 86, 87", color: "#F7941D", prefixes: ["86", "87"] },
    { id: "mkesh", short: "mK", label: "mKesh", hint: "Tmcel · 82, 83", color: "#0072BC", prefixes: ["82", "83"] },
    { id: "bank", label: "Transferência bancária", hint: "NIB e referência após confirmar", color: "#334155" },
    { id: "cash", label: "Pagamento na entrega", hint: "Dinheiro ou carteira ao estafeta", color: "#15803D" },
];

const digits = (s) => (s || "").replace(/\D/g, "").replace(/^258(?=\d{9}$)/, "");
const Step = ({ n, children }) => (
    <h2 className="h6 fw-bold mb-3 d-flex align-items-center gap-2">
        <span className="badge rounded-circle" style={{ background: "var(--dz-orange)", width: 24, height: 24, display: "grid", placeItems: "center" }}>{n}</span>{children}
    </h2>
);

export function Checkout() {
    const { user } = useAuthContext();
    const { addNotification } = useNotification();
    const cartItems = useCart();
    // Cotação aceite (?quotation=ID): itens, preços e portes acordados com a loja
    const [params] = useSearchParams();
    const quotationId = params.get("quotation");
    const { data: quoted, loading: loadingQuote, error: quoteLoadError } = useLoader(quotationId ? `/quotes/quotation/${quotationId}/checkout` : null);
    const items = quotationId ? quoted?.items || [] : cartItems;
    const quotedShipping = quoted?.quotation?.shippingFee ?? null;
    // Fatura em nome de empresa (NUIT)
    const [billingOn, setBillingOn] = useState(false);
    const [billing, setBilling] = useState({ name: "", nuit: "", address: "", city: "" });
    useEffect(() => {
        http.get("/documents/billing").then((r) => { if (r?.billing) { setBilling(r.billing); setBillingOn(true); } }).catch(() => {});
    }, []);
    const { data: saved, loading: loadingAddresses } = useLoader("/account/addresses");
    const [addressId, setAddressId] = useState(null); // id guardado ou "new"
    const [draft, setDraft] = useState({ ...EMPTY_ADDRESS, recipientName: user?.name || "", phone: user?.phone || "" });
    const [saveDraft, setSaveDraft] = useState(true);
    const [addrErrors, setAddrErrors] = useState({});
    const [quotes, setQuotes] = useState(null);
    const [quoteError, setQuoteError] = useState("");
    const [shipping, setShipping] = useState({});
    const [payment, setPayment] = useState("mpesa");
    const [wallet, setWallet] = useState(formatPhone(user?.phone || ""));
    const [walletError, setWalletError] = useState("");
    const [submitting, setSubmitting] = useState(false);
    const [placed, setPlaced] = useState(null);
    const [available, setAvailable] = useState(null); // { mpesa: { available, simulated } }
    const [coupon, setCoupon] = useState("");
    const [couponInfo, setCouponInfo] = useState(null);
    const [couponError, setCouponError] = useState("");
    const [verifyPhone, setVerifyPhone] = useState(false);

    useEffect(() => {
        http.get("/payments/methods")
            .then((r) => setAvailable(Object.fromEntries(r.methods.map((m) => [m.method, m]))))
            .catch(() => setAvailable({}));
    }, []);

    // Seleccionar o endereço predefinido quando a lista chega
    const effectiveId = addressId ?? (saved?.length ? (saved.find((a) => a.isDefault) || saved[0]).id : "new");
    const address = effectiveId === "new" ? draft : saved?.find((a) => a.id === effectiveId) || draft;

    const groups = groupByStore(items);
    const subtotal = cartTotal(items);
    const itemKey = items.map((i) => i.id).join(",");

    // Cotação de envio sempre que muda o destino
    useEffect(() => {
        if (!items.length || !address.province) return;
        let alive = true;
        const t = setTimeout(() => {
            setQuoteError("");
            http.post("/shipping/quote", { items: items.map((i) => ({ id: i.id })), province: address.province, city: address.city })
                .then((res) => {
                    if (!alive) return;
                    setQuotes(res);
                    setShipping((prev) => {
                        const next = {};
                        for (const q of res) {
                            const keep = q.options.find((o) => o.carrierId === prev[q.storeId]);
                            const preferred = q.options.find((o) => o.type !== "pickup") || q.options[0];
                            if (keep || preferred) next[q.storeId] = (keep || preferred).carrierId;
                        }
                        return next;
                    });
                })
                .catch((err) => alive && setQuoteError(errorMessage(err, "Não foi possível calcular os portes.")));
        }, 350);
        return () => { alive = false; clearTimeout(t); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [address.province, address.city, itemKey]);

    const selected = useMemo(() => (quotes || []).map((q) => ({ ...q, option: q.options.find((o) => o.carrierId === shipping[q.storeId]) })), [quotes, shipping]);
    const feeOf = (q) => (quotedShipping != null ? quotedShipping : q.option?.fee || 0);
    const shippingTotal = selected.reduce((a, q) => a + (q.option ? feeOf(q) : 0), 0);
    const codBlocked = selected.some((q) => q.option && !q.option.cashOnDelivery);
    const method = PAYMENT_METHODS.find((m) => m.id === payment);
    const isAvailable = (id) => !available || available[id]?.available !== false;
    const discount = couponInfo?.discount || 0;

    const applyCoupon = async () => {
        setCouponError("");
        if (!coupon.trim()) return;
        try {
            setCouponInfo(await http.post("/coupons/validate", { code: coupon.trim(), items: items.map((i) => ({ id: i.id, quantity: i.quantity })) }));
        } catch (e) {
            setCouponInfo(null);
            setCouponError(errorMessage(e, "Cupão inválido."));
        }
    };

    if (quotationId && !placed && (loadingQuote || quoteLoadError)) {
        return (
            <div className="container py-5" style={{ maxWidth: 560 }}>
                {loadingQuote ? <div className="text-center"><span className="spinner-border text-secondary" /></div> : (
                    <div className="dz-section text-center p-4">
                        <i className="bi bi-file-earmark-x fs-1 text-muted"></i>
                        <p className="mt-2">{quoteLoadError}</p>
                        <Link to="/account/quotes" className="btn btn-dz px-4">As minhas cotações</Link>
                    </div>
                )}
            </div>
        );
    }
    if (!items.length && !placed) return <Navigate to="/cart" replace />;

    const submit = async (ev) => {
        ev?.preventDefault();
        if (!isAvailable(payment)) return addNotification(`${method.label} ainda não está disponível. Escolha outro método.`, "warning");
        if (effectiveId === "new") {
            const e = validateAddress(draft);
            setAddrErrors(e);
            if (Object.keys(e).length) return addNotification("Verifique o endereço de entrega.", "warning");
        }
        if (selected.some((q) => !q.option)) return addNotification("Escolha o método de entrega para cada loja.", "warning");
        if (payment === "cash" && codBlocked) return addNotification("Um dos envios escolhidos não aceita pagamento na entrega.", "warning");
        if (billingOn && (!billing.name.trim() || digits(billing.nuit).length !== 9)) return addNotification("Indique o nome da empresa e um NUIT com 9 dígitos, ou desmarque a fatura em nome de empresa.", "warning");
        if (method.prefixes) {
            const n = digits(wallet);
            if (n.length !== 9) return setWalletError("Número da carteira inválido.");
            if (!method.prefixes.includes(n.slice(0, 2))) return setWalletError(`${method.label} só funciona com números ${method.prefixes.join(" / ")}.`);
        }

        setSubmitting(true);
        try {
            let addressPayload = { addressId: effectiveId };
            if (effectiveId === "new") {
                if (saveDraft) {
                    const created = await http.post("/account/addresses", draft);
                    addressPayload = { addressId: created.id };
                } else {
                    addressPayload = { address: draft };
                }
            }
            const res = await http.post("/orders", {
                quotationId: quotationId || undefined,
                billing: billingOn ? { ...billing, nuit: digits(billing.nuit) } : undefined,
                items: items.map((i) => ({ id: i.id, quantity: i.quantity, variation: i.variation, name: i.name })),
                paymentMethod: payment,
                paymentPhone: method.prefixes ? digits(wallet) : undefined,
                couponCode: couponInfo?.code,
                shipping,
                ...addressPayload,
            });
            setPlaced(res);
            if (!quotationId) clearCart();
            window.dispatchEvent(new Event("notifications:changed"));
        } catch (error) {
            if (error.code === "PHONE_UNVERIFIED") { setVerifyPhone(true); return; }
            addNotification(errorMessage(error, "Não foi possível concluir o pedido. Tente novamente."), "error");
        } finally {
            setSubmitting(false);
        }
    };

    if (placed) {
        return (
            <div className="container py-5" style={{ maxWidth: 680 }}>
                <div className="dz-section text-center p-4 p-md-5">
                    <div className="mx-auto mb-3 rounded-circle d-grid" style={{ width: 72, height: 72, placeItems: "center", background: "#DCFCE7" }}>
                        <i className="bi bi-check-lg fs-1 text-success"></i>
                    </div>
                    <h1 className="h4 fw-bold">Pedido recebido!</h1>
                    <p className="text-muted">Total {formatCurrency(placed.grandTotal)}{placed.discount ? ` (desconto ${formatCurrency(placed.discount)})` : ""}{placed.count > 1 ? ` · ${placed.count} envios (um por loja)` : ""}</p>
                    {placed.payment ? (
                        <div className="text-start"><PaymentStatus payment={placed.payment} /></div>
                    ) : (
                        <p className="small">Pague {formatCurrency(placed.grandTotal)} ao estafeta ou no ponto de recolha.</p>
                    )}
                    <div className="text-start border rounded-3 my-3">
                        {placed.orders.map((o) => (
                            <div key={o.id} className="d-flex justify-content-between align-items-center p-3 border-bottom">
                                <div>
                                    <div className="fw-semibold">Pedido #{o.id}</div>
                                    <small className="text-muted">Rastreio: <span className="font-monospace">{o.trackingCode}</span></small>
                                </div>
                                <Link to={`/account/orders/${o.id}`} className="btn btn-sm btn-outline-secondary">Acompanhar</Link>
                            </div>
                        ))}
                    </div>
                    <div className="d-flex gap-2 justify-content-center flex-wrap">
                        <Link to="/account/orders" className="btn btn-dz px-4">Os meus pedidos</Link>
                        <Link to="/" className="btn btn-dz-outline px-4">Continuar a comprar</Link>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <form className="container py-3" onSubmit={submit} noValidate>
            <h1 className="h4 fw-bold mb-3">Finalizar compra</h1>
            {quoted && (
                <div className="alert alert-info d-flex gap-2 align-items-start small">
                    <i className="bi bi-file-earmark-check fs-5"></i>
                    <div>A pagar a cotação <strong>{quoted.quotation.reference}</strong> (versão {quoted.quotation.version}) de <strong>{quoted.store?.name}</strong>, válida até {new Date(quoted.quotation.validUntil).toLocaleDateString("pt-PT")}. Os preços{quotedShipping != null ? " e os portes" : ""} são os acordados com a loja; escolha a transportadora e o pagamento.</div>
                </div>
            )}
            <div className="row g-3">
                <div className="col-lg-8 d-grid gap-3 align-content-start">
                    {/* 1. Endereço */}
                    <section className="dz-section">
                        <Step n={1}>Endereço de entrega</Step>
                        {loadingAddresses ? (
                            <div className="py-3 text-center"><span className="spinner-border spinner-border-sm text-secondary" /></div>
                        ) : (
                            <>
                                {saved?.map((a) => (
                                    <label key={a.id} className={`dz-option ${effectiveId === a.id ? "selected" : ""}`}>
                                        <input type="radio" name="address" checked={effectiveId === a.id} onChange={() => setAddressId(a.id)} />
                                        <span className="flex-grow-1">
                                            <strong>{a.label}</strong>{a.isDefault && <span className="dz-chip py-0 ms-2">Predefinido</span>}
                                            <span className="d-block small">{a.recipientName} · {formatPhone(a.phone)}</span>
                                            <span className="d-block small text-muted">{formatAddress(a)}{a.reference ? ` · Ref.: ${a.reference}` : ""}</span>
                                        </span>
                                        {a.lat && <i className="bi bi-geo-alt-fill text-success" title="Localização no mapa"></i>}
                                    </label>
                                ))}
                                {saved?.length > 0 && (
                                    <label className={`dz-option ${effectiveId === "new" ? "selected" : ""}`}>
                                        <input type="radio" name="address" checked={effectiveId === "new"} onChange={() => setAddressId("new")} />
                                        <span><strong><i className="bi bi-plus-circle me-1"></i>Usar outro endereço</strong></span>
                                    </label>
                                )}
                                {effectiveId === "new" && (
                                    <div className={saved?.length ? "border rounded-3 p-3 mt-2" : ""}>
                                        <AddressForm value={draft} onChange={setDraft} errors={addrErrors} showDefault={false} showLabel={false} compact />
                                        <div className="form-check mt-3">
                                            <input className="form-check-input" type="checkbox" id="save-addr" checked={saveDraft} onChange={(e) => setSaveDraft(e.target.checked)} />
                                            <label className="form-check-label small" htmlFor="save-addr">Guardar este endereço para próximas compras</label>
                                        </div>
                                    </div>
                                )}
                            </>
                        )}
                    </section>

                    {/* 2. Envio por loja */}
                    <section className="dz-section">
                        <Step n={2}>Método de entrega</Step>
                        {quoteError && <div className="alert alert-danger small">{quoteError}</div>}
                        {!quotes ? (
                            <div className="py-3 text-center"><span className="spinner-border spinner-border-sm text-secondary" /> <small className="text-muted">A calcular portes…</small></div>
                        ) : (
                            quotes.map((q) => (
                                <fieldset key={q.storeId} className="mb-3">
                                    <legend className="small fw-bold text-muted mb-2" style={{ fontSize: ".85rem" }}>
                                        <i className="bi bi-shop me-1"></i>{q.storeName} <span className="fw-normal">· envia de {q.origin.city}</span>
                                    </legend>
                                    {q.options.length === 0 ? (
                                        <div className="alert alert-warning small mb-0">Esta loja ainda não entrega em {address.province}. Remova os produtos dela do carrinho ou escolha outro endereço.</div>
                                    ) : (
                                        q.options.map((o) => {
                                            const ct = CARRIER_TYPES[o.type];
                                            const on = shipping[q.storeId] === o.carrierId;
                                            return (
                                                <label key={o.carrierId} className={`dz-option ${on ? "selected" : ""}`}>
                                                    <input type="radio" name={`ship-${q.storeId}`} checked={on} onChange={() => setShipping((s) => ({ ...s, [q.storeId]: o.carrierId }))} />
                                                    <span className={`dz-option__icon ${ct.tone}`}><i className={`bi ${ct.icon}`}></i></span>
                                                    <span className="flex-grow-1 min-w-0">
                                                        <strong className="d-block small">{o.name}</strong>
                                                        <small className="text-muted d-block">{o.type === "pickup" ? `${o.address} · ${o.openingHours}` : o.description}</small>
                                                        <small className="text-success"><i className="bi bi-clock me-1"></i>{o.eta}</small>
                                                        {!o.cashOnDelivery && <small className="text-muted ms-2">· só pagamento móvel</small>}
                                                    </span>
                                                    <strong className="small">{quotedShipping != null ? <>{formatCurrency(quotedShipping)}<small className="d-block text-muted fw-normal">acordado</small></> : formatCurrency(o.fee)}</strong>
                                                </label>
                                            );
                                        })
                                    )}
                                </fieldset>
                            ))
                        )}
                    </section>

                    {/* 3. Pagamento */}
                    <section className="dz-section">
                        <Step n={3}>Pagamento</Step>
                        <div className="row g-2 mb-3">
                            {PAYMENT_METHODS.map((m) => {
                                const off = !isAvailable(m.id);
                                const disabled = (m.id === "cash" && codBlocked) || off;
                                return (
                                    <div className="col-sm-6" key={m.id}>
                                        <label className={`dz-option h-100 mb-0 ${payment === m.id ? "selected" : ""}`} style={disabled ? { opacity: 0.5, cursor: "not-allowed" } : undefined}>
                                            <input type="radio" name="payment" checked={payment === m.id} disabled={disabled} onChange={() => { setPayment(m.id); setWalletError(""); }} />
                                            <span className="rounded-2 d-grid text-white fw-bold small flex-shrink-0" style={{ width: 36, height: 36, placeItems: "center", background: m.color }}>
                                                {m.id === "cash" ? <i className="bi bi-cash"></i> : m.short}
                                            </span>
                                            <span><strong className="d-block small">{m.label}</strong><small className="text-muted">{off ? "Em breve" : disabled ? "Indisponível para o envio escolhido" : m.hint}</small></span>
                                        </label>
                                    </div>
                                );
                            })}
                        </div>
                        {method.prefixes && (
                            <div className="p-3 rounded-3" style={{ background: "var(--dz-orange-50)" }}>
                                <div className="d-flex justify-content-between align-items-center mb-1">
                                    <label className="form-label small fw-bold mb-0" htmlFor="co-wallet">Número {method.label}</label>
                                    {getCarrier(wallet) && <span className="badge bg-secondary">{getCarrier(wallet)}</span>}
                                </div>
                                <input id="co-wallet" className={`form-control ${walletError ? "is-invalid" : ""}`} type="tel" inputMode="tel" placeholder={`${method.prefixes[0]} 123 4567`} value={wallet} onChange={(e) => { setWallet(formatPhone(e.target.value)); setWalletError(""); }} />
                                <div className="invalid-feedback">{walletError}</div>
                                <small className="text-muted d-block mt-2">Vai receber um pedido de confirmação no telemóvel. Nunca partilhe o seu PIN.</small>
                                {available?.[payment]?.simulated && <small className="d-block text-muted mt-1"><i className="bi bi-info-circle me-1"></i>Servidor de testes: pagamento simulado. Números terminados em 9999 simulam falha.</small>}
                            </div>
                        )}
                        {payment === "bank" && (
                            <div className="p-3 rounded-3 small" style={{ background: "var(--dz-orange-50)" }}>
                                <i className="bi bi-bank me-2"></i>Depois de confirmar, mostramos o NIB e a referência. O pedido avança quando o valor entrar na conta DUBANING.
                            </div>
                        )}
                        <p className="small text-muted mt-3 mb-0"><i className="bi bi-shield-lock me-1 text-success"></i>O pagamento fica retido pela DUBANING e só chega ao vendedor depois de receber o pedido.</p>
                    </section>
                </div>

                <div className="col-lg-4">
                    <aside className="dz-section dz-buybox">
                        <h2 className="h6 fw-bold mb-3">Resumo do pedido</h2>
                        <div className="mb-3" style={{ maxHeight: 280, overflowY: "auto" }}>
                            {groups.map((g) => (
                                <div key={g.storeId ?? "x"} className="mb-2">
                                    <div className="small fw-bold text-muted mb-1"><i className="bi bi-shop me-1"></i>{g.storeName}</div>
                                    {g.items.map((i) => (
                                        <div key={`${i.id}-${i.variation}`} className="d-flex gap-2 align-items-center mb-2">
                                            <img src={i.image || PLACEHOLDER_IMG} alt="" className="rounded" style={{ width: 40, height: 40, objectFit: "cover" }} />
                                            <span className="small flex-grow-1 text-truncate">{i.quantity}× {i.name}{i.variation ? ` (${i.variation})` : ""}</span>
                                            <span className="small">{formatCurrency(i.price * i.quantity)}</span>
                                        </div>
                                    ))}
                                </div>
                            ))}
                        </div>
                        <div className="d-flex justify-content-between small mb-2"><span>Subtotal</span><span>{formatCurrency(subtotal)}</span></div>
                        {selected.map((q) => (
                            <div key={q.storeId} className="d-flex justify-content-between small mb-1 text-muted">
                                <span className="text-truncate me-2">Envio · {q.option?.name || "—"}</span>
                                <span>{q.option ? formatCurrency(feeOf(q)) : "—"}</span>
                            </div>
                        ))}
                        {discount > 0 && <div className="d-flex justify-content-between small mb-1 text-success"><span>Cupão {couponInfo.code}</span><span>−{formatCurrency(discount)}</span></div>}
                        {!quotationId && <div className="input-group input-group-sm mt-2">
                            <input className={`form-control ${couponError ? "is-invalid" : ""}`} placeholder="Código de cupão" value={coupon} onChange={(e) => { setCoupon(e.target.value.toUpperCase()); setCouponError(""); if (couponInfo) setCouponInfo(null); }} aria-label="Código de cupão" />
                            <button type="button" className="btn btn-outline-secondary" onClick={applyCoupon}>Aplicar</button>
                        </div>}
                        {couponError && <small className="text-danger d-block">{couponError}</small>}
                        {couponInfo?.description && <small className="text-success d-block">{couponInfo.description}</small>}
                        <div className="form-check mt-3 small">
                            <input className="form-check-input" type="checkbox" id="co-billing" checked={billingOn} onChange={(e) => setBillingOn(e.target.checked)} />
                            <label className="form-check-label" htmlFor="co-billing">Fatura em nome de empresa (NUIT)</label>
                        </div>
                        {billingOn && (
                            <div className="d-grid gap-2 mt-2">
                                <input className="form-control form-control-sm" placeholder="Nome da empresa" value={billing.name} onChange={(e) => setBilling((b) => ({ ...b, name: e.target.value }))} aria-label="Nome da empresa" />
                                <input className="form-control form-control-sm" placeholder="NUIT (9 dígitos)" inputMode="numeric" value={billing.nuit} onChange={(e) => setBilling((b) => ({ ...b, nuit: e.target.value }))} aria-label="NUIT" />
                                <input className="form-control form-control-sm" placeholder="Endereço fiscal (opcional)" value={billing.address || ""} onChange={(e) => setBilling((b) => ({ ...b, address: e.target.value }))} aria-label="Endereço fiscal" />
                            </div>
                        )}
                        <hr />
                        <div className="d-flex justify-content-between fw-bold mb-3"><span>Total</span><span className="fs-5" style={{ color: "var(--dz-orange)" }}>{formatCurrency(subtotal - discount + shippingTotal)}</span></div>
                        <button type="submit" className="btn btn-dz btn-lg w-100" disabled={submitting || !quotes}>
                            {submitting ? <><span className="spinner-border spinner-border-sm me-2" />A processar…</> : "Confirmar pedido"}
                        </button>
                        <p className="small text-muted mt-3 mb-0"><i className="bi bi-shield-check me-1 text-success"></i>Compra protegida. Ao confirmar aceita os <Link to="/legal/terms" target="_blank">Termos e Condições</Link>. Preços e portes são confirmados pelo servidor.</p>
                    </aside>
                </div>
            </div>
            <PhoneVerifyModal show={verifyPhone} onHide={() => setVerifyPhone(false)} onVerified={() => { setVerifyPhone(false); addNotification("Telemóvel confirmado.", "success"); submit(); }} />
        </form>
    );
}

export default Checkout;
