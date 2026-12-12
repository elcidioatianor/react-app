import { CouponManager } from "../../components/CouponManager";

export function SellerCoupons() {
    return (
        <div>
            <div className="dz-page-head"><div><h1>Cupões da loja</h1><p>Crie códigos de desconto para os seus clientes (redes sociais, WhatsApp, clientes fiéis). Só se aplicam aos produtos da sua loja.</p></div></div>
            <CouponManager base="/coupons/store" fundedBy="O desconto dos cupões da loja sai do valor que recebe; a comissão é calculada sobre o valor já com desconto." />
        </div>
    );
}

export default SellerCoupons;
