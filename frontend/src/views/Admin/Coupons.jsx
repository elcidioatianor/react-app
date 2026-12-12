import { CouponManager } from "../../components/CouponManager";

export function AdminCoupons() {
    return (
        <div>
            <div className="dz-page-head"><div><h1>Cupões DUBANING</h1><p>Códigos de desconto da plataforma para campanhas (Black November, Natal, primeira compra…).</p></div></div>
            <CouponManager base="/admin/coupons" fundedBy="Cupões DUBANING: o desconto é pago pela plataforma (o vendedor recebe o valor cheio). Os cupões das lojas aparecem aqui com o número da loja." />
        </div>
    );
}

export default AdminCoupons;
