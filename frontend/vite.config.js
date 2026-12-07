// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
//import tailwindcss from '@tailwindcss/vite';

// https://vite.dev/config/
export default defineConfig({
    plugins: [
        react({
            babel: {
                plugins: ['babel-plugin-react-compiler'],
            },
        }),
        //tailwindcss()
    ],
    server: {
        port: 5173,
        // Navegações do browser (Accept: text/html) são servidas pela SPA; só as chamadas XHR vão para a API
        proxy: Object.fromEntries(
            ["/api", "/auth", "/products", "/orders", "/chat", "/stores", "/users", "/profile","/account","/shipping","/courier","/admin","/uploads","/content","/logistics"].map((p) => [
                p,
                {
                    target: 'http://localhost:3001',
                    changeOrigin: true,
                    secure: false,
                    bypass: (req) => (req.headers.accept?.includes('text/html') ? '/index.html' : undefined),
                },
            ])
        ),
        headers: {
            'Cache-Control': 'no-store'
        },
        hmr: {
            protocol: 'ws',
            host: 'localhost'
        }
    },
    envDir: './env',
    build: {
        sourcemap: true,
        rollupOptions: {
            output: {
                manualChunks: {
                    vendor: ['react', 'react-dom'],
                    xhr: ['./src/services/xhr.js']
                }
            }
        }
    }
});
