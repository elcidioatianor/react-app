import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

//Bootstrap
import 'bootstrap/dist/css/bootstrap.min.css'
import 'bootstrap-icons/font/bootstrap-icons.min.css';
import './index.css'
import './styles/marketplace.css'
import './styles/panels.css'
import 'leaflet/dist/leaflet.css'

//APP PRINCIPAL
import App from "./App";

const rootNode = document.getElementById("root");
const appRoot = createRoot(rootNode);

// Consola de debug móvel apenas em desenvolvimento
// Consola de depuração para telemóvel: só em desenvolvimento e quando pedida (?debug no URL)
if (import.meta.env.DEV && new URLSearchParams(window.location.search).has('debug')) {
    const s = document.createElement('script');
    s.src = '/js/eruda.js';
    s.onload = () => window.eruda?.init();
    document.head.appendChild(s);
}

//
appRoot.render(
    <StrictMode>
        <App />
    </StrictMode>,
);
