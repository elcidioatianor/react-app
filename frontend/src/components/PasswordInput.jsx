import { useId, useState } from "react";

function strength(pwd) {
    let s = 0;
    if (pwd.length >= 8) s++;
    if (/\d/.test(pwd) && /[A-Za-z]/.test(pwd)) s++;
    if (/[a-z]/.test(pwd) && /[A-Z]/.test(pwd)) s++;
    if (/[^A-Za-z0-9]/.test(pwd) || pwd.length >= 12) s++;
    return s;
}
const COLORS = ["#E2E8F0", "#DC2626", "#F59E0B", "#2563EB", "#15803D"];
const LABELS = ["", "Fraca", "Razoável", "Boa", "Forte"];

/** Campo de senha com mostrar/ocultar e, opcionalmente, medidor de força. */
export function PasswordInput({ label, value, onChange, error, showStrength = false, autoComplete = "current-password", name = "password", disabled, placeholder = "••••••••" }) {
    const id = useId();
    const [visible, setVisible] = useState(false);
    const s = showStrength && value ? strength(value) : 0;
    return (
        <div className="dz-field">
            {label && <label htmlFor={id}>{label}</label>}
            <div className="dz-pwd">
                <input
                    id={id}
                    name={name}
                    type={visible ? "text" : "password"}
                    className={`form-control ${error ? "is-invalid" : ""}`}
                    value={value}
                    onChange={onChange}
                    autoComplete={autoComplete}
                    disabled={disabled}
                    placeholder={placeholder}
                    aria-invalid={!!error}
                    aria-describedby={error ? `${id}-err` : undefined}
                />
                <button type="button" className="dz-pwd__toggle" onClick={() => setVisible((v) => !v)} aria-label={visible ? "Ocultar senha" : "Mostrar senha"}>
                    <i className={`bi ${visible ? "bi-eye-slash" : "bi-eye"}`}></i>
                </button>
            </div>
            {showStrength && value && (
                <>
                    <div className="dz-strength" aria-hidden="true">
                        {[1, 2, 3, 4].map((i) => <span key={i} style={{ background: i <= s ? COLORS[s] : undefined }} />)}
                    </div>
                    <small className="d-block mt-1" style={{ color: COLORS[s] }}>Força: {LABELS[s]}</small>
                </>
            )}
            {error && <div id={`${id}-err`} className="invalid-feedback">{error}</div>}
        </div>
    );
}

export default PasswordInput;
