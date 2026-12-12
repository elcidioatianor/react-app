import { useEffect } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { Navbar } from "../components/Navbar";
import { Footer } from "../components/Footer";
import { AssistantWidget } from "../components/AssistantWidget";

export function MainLayout() {
    const { pathname } = useLocation();

    // Voltar ao topo ao mudar de página
    useEffect(() => {
        window.scrollTo(0, 0);
    }, [pathname]);

    return (
        <div className="d-flex flex-column min-vh-100 dz-page">
            <Navbar />
            <main className="flex-grow-1 dz-main">
                <Outlet />
            </main>
            <Footer />
            <AssistantWidget />
        </div>
    );
}
