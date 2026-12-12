# DUBANING — Marketplace de Moçambique

Marketplace multi-vendedor ao estilo AliExpress/eBay, pensado para Moçambique (e, numa segunda fase, para outros países africanos): pagamentos com carteira móvel, entregas por motoboy, transportadora ou ponto de recolha, rastreio com mapa e códigos de entrega.

| | |
|---|---|
| **Frontend** | React 19, Vite 5, React Router 7, Bootstrap 5 + design system `dz-*`, Leaflet/OpenStreetMap |
| **Backend** | Node.js, Express 5, Sequelize 6, MariaDB, JWT (access + refresh em cookie httpOnly), CSRF |
| **Integrações** | httpSMS (SMS), Google Identity Services (login), multer (upload de imagens) |

Documentação complementar:
- [docs/API.md](docs/API.md) — referência de todos os endpoints
- [docs/PROJECT_CHECKLIST.md](docs/PROJECT_CHECKLIST.md) — estado de cada funcionalidade e pendentes
- [docs/DEPLOY.md](docs/DEPLOY.md) — servidor de testes https://dubaning.zbizplus.online (Docker + Railway)
- [docs/AVALIACAO.md](docs/AVALIACAO.md) — avaliação do sistema, comparação com outros marketplaces, comissões e levantamentos
- [docs/PAGAMENTOS.md](docs/PAGAMENTOS.md) — M-Pesa, e-Mola, mKesh, banco, livro-razão e levantamentos (como ligar as APIs reais)
- [docs/KYC.md](docs/KYC.md) — candidaturas a vendedor, verificação de identidade e documentos
- [docs/COTACOES_FATURACAO.md](docs/COTACOES_FATURACAO.md) — pedidos de cotação, faturas, recibos, notas de crédito e IVA
- [docs/ASSISTENTE_IA.md](docs/ASSISTENTE_IA.md) — assistente virtual, atendimento humano e pacote IA das lojas
- [design-system/dubaning/MASTER.md](design-system/dubaning/MASTER.md) — regras de design

---

## 1. Arranque rápido

Pré-requisitos: Node.js 20+, MariaDB 10.6+.

```bash
# 1. Backend
cd backend
cp .env.example .env          # preencher base de dados e JWT_SECRET / JWT_REFRESH_SECRET
npm install
npm run dev                   # http://localhost:3001 — cria/actualiza as tabelas no arranque

# 2. Dados de demonstração (noutro terminal, com o backend já a ter arrancado uma vez)
node seed_catalog.js          # lojas, produtos, compradores, avaliações e pedidos
node seed_logistics.js        # transportadoras, pontos de recolha, estafetas, admin, tracking
node seed_content.js          # banners da página inicial e campanhas (Natal, Black November)

# 3. Frontend
cd ../frontend
npm install
npm run dev                   # http://localhost:5173 (faz proxy da API para a porta 3001)
```

Os três seeds são idempotentes (podem ser corridos várias vezes).

### Contas de demonstração

Senha de todas: **`Dubaning@2025`**

| Perfil | Telemóvel | Entra em |
|---|---|---|
| Administrador | 840000099 | `/admin` |
| Vendedor (Digital Maputo) | 841000001 | `/seller/dashboard` |
| Comprador | 841000101 | `/` e `/account` |
| Estafeta (DUBANING Flash) | 840000201 | `/courier` |
| Gestor de transportadora (DUBANING Flash) | 840000301 | `/logistics` |

> Os números de demonstração são fictícios mas podem pertencer a pessoas reais — por isso, fora de produção, o SMS só é enviado para números em `SMS_DEV_ALLOWLIST` (os restantes são simulados e o código aparece no ecrã).

---

## 2. Configuração (`backend/.env`)

| Variável | Obrigatória | Descrição |
|---|---|---|
| `DB_*`, `DEV_DATABASE` | sim | Ligação ao MariaDB |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | sim | Segredos dos tokens (valores longos e aleatórios) |
| `CLIENT_ORIGIN` | produção | Origem(ns) do frontend autorizadas a renovar a sessão |
| `GOOGLE_CLIENT_ID` | não | Activa o botão "Iniciar sessão com Google" |
| `SMS_PROVIDER=httpsms`, `HTTPSMS_KEY`, `HTTPSMS_FROM` | não | Envio real de SMS (recuperação de senha) |
| `SMS_DEV_ALLOWLIST` | não | Números que recebem SMS reais fora de produção (e em staging) |
| `FRONTEND_DIST` | produção | Pasta do frontend compilado; a API passa a servir também o site |
| `MYSQL_URL` | não | Alternativa às `DB_*` em produção (Railway) |
| `RUN_SEEDS=true` | não | Carrega os dados demo no arranque |
| `APP_STAGE=staging` | não | Servidor de testes: SMS só para a allowlist e código de recuperação no ecrã |

Valores de negócio (comissão, prazos, contactos de apoio, anúncio do topo) **não** estão no `.env`: são editados em **Administração → Definições**.

---

## 3. Perfis e áreas

| Perfil (`role`) | Área | O que faz |
|---|---|---|
| `client` | `/account` (separador **Compras**) | Pedidos, rastreio, endereços com mapa, favoritos, notificações, segurança |
| `seller` | `/account` + `/seller/*` (separador **A minha loja**) | Painel com dados reais, produtos com fotos, pedidos recebidos, estafetas, etiquetas, carteira |
| `courier` | `/courier` (mobile) | Recolher, partilhar posição GPS, tentativa falhada, confirmar entrega com o código do cliente |
| `carrier` | `/logistics` | Portal da transportadora: envios da empresa, atribuição de estafetas, equipa, desempenho |
| `admin` | `/admin` | Utilizadores, lojas, produtos, pedidos, transportadoras, campanhas, banners, definições |

Comprador e vendedor partilham a mesma área pessoal (como o *My eBay*): o selector **Compras / A minha loja** alterna entre os dois modos.

---

## 4. Fluxos principais

**Compra.** Carrinho (guardado na conta e sincronizado entre dispositivos; apagado do dispositivo ao terminar sessão) → checkout com livro de endereços e pin no mapa → escolha do envio **por loja** com preço calculado no servidor → pagamento (M-Pesa, e-Mola, mKesh ou na entrega) → um pedido por loja, cada um com código de rastreio `DZ…MZ` e código de entrega de 4 dígitos.

**Entrega.** Vendedor confirma → prepara → atribui estafeta (ou a transportadora atribui no seu portal) → estafeta recolhe e sai para entrega → o cliente acompanha no mapa → o estafeta confirma com o código do cliente. Cada passo gera um evento na linha do tempo e uma notificação.

**Portes.** Cada transportadora tem tarifas por escalão de distância (mesma cidade / mesma província / outra província), cobertura por província e opção de pagamento na entrega. Maputo Cidade e Maputo Província contam como a mesma área.

**Parceiros de entrega.** Uma empresa candidata-se em `/partners/logistics` → aparece em **Admin → Transportadoras → Candidaturas** → o admin define tarifas, cria o acesso do gestor e aprova → o gestor entra em `/logistics`, cria os seus estafetas e começa a receber envios.

**Campanhas.** Em **Admin → Campanhas** (modelos: Black November, Natal, Regresso às aulas, 25 de Junho) define-se período, cores, desconto mínimo, categorias e/ou produtos escolhidos. A campanha em destaque aparece na página inicial com contagem decrescente e tem página própria em `/campaign/:slug`.

---

## 5. Estrutura

```
backend/
  app.js, server             Express e arranque (sync do Sequelize)
  config/                    catálogo (categorias, províncias, coordenadas), BD, passport
  controllers/               auth, social (Google), product, store, order, courier, logistics,
                             account, admin, content, review, upload, chat
  middleware/auth.js         authenticate, requireRole, rateLimit
  services/                  shipping (portes), orderEvents (tracking + notificações),
                             notifier (httpSMS), settings (definições da plataforma)
  database/models/           User, Store, Product, Order, OrderItem, OrderEvent, Review, Carrier,
                             Address, Notification, Wishlist, Cart, PasswordReset, Banner,
                             Campaign, Setting, ChatMessage
  public/uploads/            fotos carregadas (ignorado pelo git)
  seed_*.js                  dados de demonstração

frontend/src/
  router.jsx                 rotas (painéis admin/vendedor/estafeta/transportadora com lazy load)
  layouts/                   MainLayout, AccountLayout (compras + loja)
  components/                ProductCard, DashboardShell, NotificationBell, ImageUploader,
                             GoogleButton, OrderTracking, maps/, CampaignStrip, …
  views/                     Marketplace, Account, Auth, Seller, Admin, Courier, Logistics, Info
  services/                  api (cliente HTTP + renovação de sessão), cart, cartSync, platform, …
  styles/                    marketplace.css, panels.css (design system dz-*)
```

---

## 6. Segurança (resumo)

- Access token em memória (15 min) + refresh token httpOnly com rotação e detecção de reutilização.
- CSRF por cookie + cabeçalho em todas as escritas de autenticação e uploads.
- Preços, portes e totais sempre calculados no servidor; stock com bloqueio de linha em transacção.
- Uploads: só JPG/PNG/WebP validados pelos bytes reais, máx. 5 MB, nomes aleatórios.
- Recuperação de senha: código de 6 dígitos com hash, 15 min, 5 tentativas, resposta igual exista ou não a conta.
- Limitação de pedidos em login, registo, recuperação de senha e candidaturas.
- Contas e lojas suspensas pela administração deixam de ter acesso / visibilidade.

---

## 7. Deploy

Servidor de testes da equipa: **https://dubaning.zbizplus.online**. Corre no Railway a partir do `Dockerfile` (API e site na mesma imagem, MySQL do Railway). Configuração e comandos em [docs/DEPLOY.md](docs/DEPLOY.md); no dia-a-dia basta `npx @railway/cli up --service dubaning`.

## 8. Antes de ir para produção

Ver a secção **Pendentes** em [docs/PROJECT_CHECKLIST.md](docs/PROJECT_CHECKLIST.md). Os mais importantes: integração real M-Pesa/e-Mola/mKesh, migrações em vez de `sync({ alter: true })`, CORS e `CLIENT_ORIGIN` para o domínio final, HTTPS, armazenamento de imagens em CDN e revisão jurídica dos Termos e da Privacidade.
