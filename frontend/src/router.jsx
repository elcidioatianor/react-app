import { createBrowserRouter, Navigate, useParams } from "react-router-dom";

// Layouts
import { MainLayout } from "./layouts/MainLayout";
import { AccountLayout } from "./layouts/AccountLayout";
import { RequireAuth } from "./components/RequireAuth";

// Erros
import { NotFound } from "./errors/NotFound";
import { ErrorBoundary } from "./errors/ErrorBoundary";

// Marketplace
import { Home } from "./views/Marketplace/Home";
import { ProductDetails } from "./views/Marketplace/ProductDetails";
import { Search } from "./views/Marketplace/Search";
import { StorePage } from "./views/Marketplace/StorePage";
import { Stores } from "./views/Marketplace/Stores";
import { Track } from "./views/Marketplace/Track";
import { InfoPage } from "./views/Info/InfoPage";
import { Sell } from "./views/Info/Sell";
import { PAGES } from "./views/Info/content";
import { LogisticsPartners } from "./views/Info/LogisticsPartners";
import { CampaignPage } from "./views/Marketplace/CampaignPage";

// Autenticação
import { Login } from "./views/Auth/Login";
import { Register } from "./views/Auth/Register";
import { ForgotPassword } from "./views/Auth/ForgotPassword";
import { CompleteSignup } from "./views/Auth/CompleteSignup";

// Conta do comprador
import { Cart } from "./views/Account/Cart";
import { Checkout } from "./views/Account/Checkout";
import { Chat } from "./views/Account/Chat";
import { AccountOverview } from "./views/Account/Overview";
import { AccountOrders } from "./views/Account/Orders";
import { OrderDetail } from "./views/Account/OrderDetail";
import { AccountAddresses } from "./views/Account/Addresses";
import { AccountWishlist } from "./views/Account/Wishlist";
import { AccountNotifications } from "./views/Account/Notifications";
import { AccountSecurity } from "./views/Account/Security";
import { ProfileSettings } from "./views/Account/ProfileSettings";


// Painéis carregados a pedido (code-splitting): só descarregam quando são abertos
const lazy = (loader, name) => () => loader().then((m) => ({ Component: m[name] }));
const seller = (name) => lazy(() => import("./views/Seller/panel"), name);
const admin = (name) => lazy(() => import("./views/Admin/panel"), name);
const courier = (name) => lazy(() => import("./views/Courier/panel"), name);
const logistics = (name) => lazy(() => import("./views/Logistics/panel"), name);

function LegacyOrderRedirect() {
    const { id } = useParams();
    return <Navigate to={`/account/orders/${id}`} replace />;
}

export const AppRouter = createBrowserRouter([
    {
        element: <MainLayout />,
        errorElement: <ErrorBoundary />,
        children: [
            { path: "/", element: <Home /> },
            { path: "/product/:id", element: <ProductDetails /> },
            { path: "/cart", element: <Cart /> },
            { path: "/search", element: <Search /> },
            { path: "/store/:id", element: <StorePage /> },
            { path: "/stores", element: <Stores /> },
            { path: "/sell", element: <Sell /> },
            { path: "/track", element: <Track /> },
            { path: "/track/:code", element: <Track /> },
            { path: "/campaign/:slug", element: <CampaignPage /> },
            { path: "/partners/logistics", element: <LogisticsPartners /> },
            { path: "/verify/:code", lazy: lazy(() => import("./views/Info/VerifyDocument"), "VerifyDocument") },
            { path: "/legal/:slug", lazy: lazy(() => import("./views/Info/LegalPage"), "LegalPage") },
            { path: "/terms", element: <Navigate to="/legal/terms" replace /> },
            { path: "/privacy", element: <Navigate to="/legal/privacy" replace /> },
            ...Object.keys(PAGES).map((slug) => ({ path: `/${slug}`, element: <InfoPage /> })),
            {
                element: <RequireAuth />,
                children: [
                    { path: "/checkout", element: <Checkout /> },
                    { path: "/chat/:partnerId", element: <Chat /> },
                    { path: "/orders/:id/document", element: <LegacyOrderRedirect /> },
                    {
                        // Área pessoal unificada: compras (/account) + loja (/seller)
                        element: <AccountLayout />,
                        children: [
                            {
                                path: "/account",
                                children: [
                                    { index: true, element: <AccountOverview /> },
                                    { path: "orders", element: <AccountOrders /> },
                                    { path: "orders/:id", element: <OrderDetail /> },
                                    { path: "addresses", element: <AccountAddresses /> },
                                    { path: "wishlist", element: <AccountWishlist /> },
                                    { path: "notifications", element: <AccountNotifications /> },
                                    { path: "security", element: <AccountSecurity /> },
                                    { path: "profile", element: <ProfileSettings /> },
                                    { path: "quotes", lazy: lazy(() => import("./views/Account/Quotes"), "AccountQuotes") },
                                    { path: "quotes/:id", lazy: lazy(() => import("./views/Account/Quotes"), "AccountQuoteDetail") },
                                    { path: "sell", lazy: lazy(() => import("./views/Account/SellerApplication"), "SellerApplication") },
                                ],
                            },
                            {
                                path: "/seller",
                                children: [
                                    { index: true, element: <Navigate to="/seller/dashboard" replace /> },
                                    { path: "dashboard", lazy: seller("SellerDashboard") },
                                    { path: "onboarding", element: <Navigate to="/account/sell" replace /> },
                                    { path: "products", lazy: seller("ProductManager") },
                                    { path: "orders", lazy: seller("OrderManager") },
                                    { path: "wallet", lazy: seller("Wallet") },
                                    { path: "coupons", lazy: seller("SellerCoupons") },
                                    { path: "documents", lazy: seller("Documents") },
                                    { path: "quotes", lazy: seller("SellerQuotes") },
                                    { path: "quotes/:id", lazy: seller("SellerQuoteDetail") },
                                    { path: "assistant", lazy: seller("SellerAssistant") },
                                    { path: "settings", lazy: seller("Settings") },
                                ],
                            },
                        ],
                    },
                    // Rotas antigas
                    { path: "/dashboard", element: <Navigate to="/account" replace /> },
                    { path: "/profile", element: <Navigate to="/account/profile" replace /> },
                    { path: "/orders", element: <Navigate to="/account/orders" replace /> },
                    { path: "/orders/:id", element: <LegacyOrderRedirect /> },
                ],
            },
        ],
    },

    // Autenticação (sem navbar)
    { path: "/login", element: <Login />, errorElement: <ErrorBoundary /> },
    { path: "/register", element: <Register />, errorElement: <ErrorBoundary /> },
    { path: "/forgot-password", element: <ForgotPassword />, errorElement: <ErrorBoundary /> },
    { path: "/complete-signup", element: <CompleteSignup />, errorElement: <ErrorBoundary /> },

    {
        path: "/admin",
        element: <RequireAuth roles={["admin"]} />,
        errorElement: <ErrorBoundary />,
        children: [
            {
                lazy: admin("AdminLayout"),
                children: [
                    { index: true, lazy: admin("AdminOverview") },
                    { path: "orders", lazy: admin("AdminOrders") },
                    { path: "stores", lazy: admin("AdminStores") },
                    { path: "applications", lazy: admin("AdminSellerApplications") },
                    { path: "products", lazy: admin("AdminProducts") },
                    { path: "users", lazy: admin("AdminUsers") },
                    { path: "carriers", lazy: admin("AdminCarriers") },
                    { path: "carriers/:id", lazy: admin("AdminCarrierDetail") },
                    { path: "campaigns", lazy: admin("AdminCampaigns") },
                    { path: "banners", lazy: admin("AdminBanners") },
                    { path: "settings", lazy: admin("AdminSettings") },
                    { path: "finance", lazy: admin("AdminFinance") },
                    { path: "coupons", lazy: admin("AdminCoupons") },
                    { path: "reports", lazy: admin("AdminReports") },
                    { path: "audit", lazy: admin("AdminAudit") },
                    { path: "support", lazy: admin("AdminSupport") },
                    { path: "documents", lazy: admin("AdminDocuments") },
                    { path: "legal", lazy: admin("AdminLegal") },
                ],
            },
        ],
    },

    {
        path: "/courier",
        element: <RequireAuth roles={["courier", "admin"]} />,
        errorElement: <ErrorBoundary />,
        children: [
            {
                lazy: courier("CourierLayout"),
                children: [
                    { index: true, lazy: courier("CourierActive") },
                    { path: "done", lazy: courier("CourierDone") },
                ],
            },
        ],
    },

    {
        path: "/logistics",
        element: <RequireAuth roles={["carrier"]} />,
        errorElement: <ErrorBoundary />,
        children: [
            {
                lazy: logistics("LogisticsLayout"),
                children: [
                    { index: true, lazy: logistics("LogisticsOverview") },
                    { path: "shipments", lazy: logistics("LogisticsShipments") },
                    { path: "couriers", lazy: logistics("LogisticsCouriers") },
                    { path: "company", lazy: logistics("LogisticsCompany") },
                    { path: "finance", lazy: logistics("LogisticsFinance") },
                ],
            },
        ],
    },

    { path: "*", element: <NotFound /> },
]);
