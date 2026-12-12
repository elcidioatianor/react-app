import { Link } from "react-router-dom";
import { FinancePanel } from "../../components/FinancePanel";

export function Wallet() {
    return (
        <div>
            <div className="dz-page-head">
                <div>
                    <h1>Carteira</h1>
                    <p>O dinheiro dos clientes fica protegido pela DUBANING até à entrega. Depois do prazo de reclamação, o valor das vendas (menos a comissão) fica disponível para levantar. <Link to="/fees">Taxas e prazos</Link></p>
                </div>
                <Link to="/seller/coupons" className="btn btn-dz-outline px-3"><i className="bi bi-ticket-perforated me-1"></i>Cupões da loja</Link>
            </div>
            <FinancePanel owner="store" />
        </div>
    );
}

export default Wallet;
