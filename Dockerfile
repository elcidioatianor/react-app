# DUBANING — imagem única: API (Express) + site compilado (React/Vite)
# Usada pelo Railway (railway.json) e por qualquer servidor com Docker.

# 1) Compilar o frontend
FROM node:22-alpine AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npx vite build

# 2) Dependências de produção do backend (sqlite3 só serve em dev: --ignore-scripts evita compilá-lo)
FROM node:22-alpine AS backend-deps
WORKDIR /app
COPY backend/package.json backend/package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

# 3) Imagem final
FROM node:22-alpine
ENV NODE_ENV=production \
    FRONTEND_DIST=frontend_dist \
    PORT=3001
WORKDIR /app
COPY --from=backend-deps /app/node_modules ./node_modules
COPY backend/ ./
COPY --from=frontend /src/frontend/dist ./frontend_dist
# Fotos carregadas: montar aqui um volume persistente (Railway → Volume em /app/public/uploads).
# Corre como root porque os volumes do Railway são montados como root.
RUN mkdir -p public/uploads/products public/uploads/stores public/uploads/avatars \
    && rm -f frontend_dist/assets/*.map
EXPOSE 3001
CMD ["node", "server"]
