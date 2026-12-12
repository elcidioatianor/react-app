# DUBANING — Referência da API

Base em desenvolvimento: `http://localhost:3001` (o frontend usa o proxy do Vite em `http://localhost:5173`).

**Convenções**
- JSON em pedidos e respostas; erros no formato `{ "message": "…" }` (autenticação inclui também `code`).
- **Auth**: cabeçalho `Authorization: Bearer <accessToken>`. Um `401` com `code: "E800"` significa sessão expirada → chamar `POST /auth/refresh` e repetir.
- **CSRF**: rotas marcadas com *CSRF* exigem o cabeçalho `X-CSRF-Token` igual ao cookie `csrfToken` (definido em qualquer resposta).
- Listagens paginadas devolvem `{ items, total, page, pages }`.
- Perfis: `client`, `seller`, `courier`, `carrier` (gestor de transportadora), `admin`.

---

## Autenticação — `/auth`

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| POST | `/register` | CSRF | `{ name, phone, email?, password, role: client\|seller, acceptTerms: true }` → `{ user, accessToken }` (regista a aceitação dos termos e da privacidade) |
| POST | `/login` | CSRF | `{ credential (telemóvel ou e-mail), password }` |
| POST | `/refresh` | cookie | Roda o refresh token e devolve novo `accessToken` |
| POST | `/logout` | Auth, CSRF | Invalida a sessão |
| POST | `/profile` | Auth, CSRF | Utilizador actual (+ loja, se tiver) |
| PUT | `/profile` | Auth, CSRF | `{ name?, email?, avatarUrl? }` |
| PUT | `/password` | Auth, CSRF | `{ currentPassword, newPassword }` |
| POST | `/forgot` | CSRF | `{ credential }` → envia código por SMS (`devCode` só em dev com SMS simulado) |
| POST | `/reset` | CSRF | `{ credential, code, newPassword? }` (sem `newPassword` só valida o código) |
| GET | `/providers` | público | `{ google: clientId \| null }` |
| POST | `/google` | CSRF | `{ credential }` (ID token Google) → sessão ou `{ needsPhone, signupToken, profile }` |
| POST | `/google/complete` | CSRF | `{ signupToken, phone, role, acceptTerms: true }` → cria a conta |
| GET/PUT | `/preferences` | Auth, CSRF | Alertas SMS `{ smsMoney, smsOrders, smsMarketing }` (os de segurança são sempre enviados) |

## Catálogo — `/products`, `/stores`

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| GET | `/products` | público | Filtros `q, category, province, city, storeId, minPrice, maxPrice, deals, inStock, verified, sort, page, limit` |
| GET | `/products/categories` | público | Categorias com contagem |
| GET | `/products/:id` | público | Produto + loja + relacionados |
| GET | `/products/:id/reviews` | público | Avaliações |
| POST | `/products/:id/reviews` | Auth | Só quem recebeu o produto |
| GET | `/products/my-products` | vendedor | Produtos da loja |
| POST / PUT / DELETE | `/products[/:id]` | vendedor | Criar exige pelo menos 1 foto (`images`: `/uploads/...` ou `https://`) |
| GET | `/stores` | público | `featured, province, q, limit` |
| GET | `/stores/:id`, `/stores/:id/reviews` | público | Perfil público |
| POST / PUT | `/stores` | Auth | Criar / editar a própria loja (`address, phone, lat, lng`, …) |
| GET | `/stores/my-store`, `/stores/dashboard-stats`, `/stores/wallet` | vendedor | Painel com métricas reais |

## Uploads — `/uploads`

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| POST | `/uploads/:folder` | Auth, CSRF | `multipart/form-data`, campo `images` (até 8, 5 MB, JPG/PNG/WebP). `folder`: `products`, `stores`, `avatars`. → `{ urls }` |

## Conta — `/account` (Auth)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/summary` | Contadores (pedidos, favoritos, notificações, loja) |
| GET / POST / PUT / DELETE | `/addresses[/:id]` | Livro de endereços (com `lat`, `lng`) |
| GET | `/notifications` | `?unread=1&limit=` |
| GET | `/notifications/unread-count` | |
| POST | `/notifications/read` | `{ ids? }` (sem ids = todas) |
| GET / PUT | `/cart` | Carrinho guardado na conta `{ items }` |
| GET | `/wishlist`, `/wishlist/ids` | Favoritos |
| POST | `/wishlist/:productId` | Alterna favorito |

## Pedidos — `/orders` (Auth)

| Método | Rota | Acesso | Descrição |
|---|---|---|---|
| POST | `/` | comprador | `{ items[{id,quantity,variation}], paymentMethod, addressId \| address, shipping{storeId: carrierId} }` → um pedido por loja |
| GET | `/my` | comprador | Os meus pedidos |
| GET | `/store` | vendedor | Pedidos da loja |
| GET | `/:id` | comprador, vendedor, estafeta, transportadora, admin | Detalhe + eventos (`deliveryCode` só para o comprador) |
| PATCH | `/:id/status` | vendedor | Transições válidas: novo→confirmado→preparacao→enviado→em_rota→entregue (ou cancelado) |
| POST | `/:id/events` | vendedor, estafeta | Actualização manual de tracking |
| GET / PATCH | `/:id/couriers`, `/:id/courier` | vendedor | Estafetas disponíveis / atribuir |
| POST | `/:id/cancel` | comprador | Antes da preparação; repõe stock |
| POST | `/:id/confirm-receipt` | comprador | Confirma recepção |

## Envios — `/shipping` (público)

| Método | Rota | Descrição |
|---|---|---|
| POST | `/quote` | `{ items[{id}], province, city }` → opções de envio por loja |
| GET | `/track/:code` | Rastreio público (sem dados pessoais; destino ao nível da cidade) |
| GET | `/carriers`, `/partners` | Transportadoras e pontos de recolha activos |
| POST | `/partners/apply` | CSRF, limitado. Candidatura de empresa de transporte |

## Estafeta — `/courier` (perfil `courier`)

`GET /summary` · `GET /orders?scope=active|done` · `POST /orders/:id/pickup` · `POST /orders/:id/location {lat,lng}` · `POST /orders/:id/fail {reason}` · `POST /orders/:id/deliver {code}`

## Portal da transportadora — `/logistics` (perfil `carrier`)

| Método | Rota | Descrição |
|---|---|---|
| GET | `/summary` | Empresa + KPIs (em curso, entregues, dentro do prazo, tentativas falhadas, portes) |
| GET | `/shipments?scope=active\|unassigned\|done\|all&q=` | Envios da empresa |
| PATCH | `/shipments/:id/courier` | Atribuir estafeta da empresa |
| GET / POST / PATCH | `/couriers[/:id]` | Gerir estafetas da empresa |
| PUT | `/profile` | Contactos, logótipo, descrição (tarifas só pelo admin) |

## Conteúdos — `/content` (público)

`GET /home` (banners activos, campanha em destaque, definições) · `GET /settings` · `GET /campaigns/:slug?page=` · `POST /banners/:id/click`

## Administração — `/admin` (perfil `admin`)

| Área | Rotas |
|---|---|
| Painel | `GET /stats` |
| Utilizadores | `GET /users`, `PATCH /users/:id {role, isSuspended, carrierId}`, `POST /couriers` |
| Lojas | `GET /stores`, `PATCH /stores/:id {verified, isActive}` |
| Produtos | `GET /products`, `PATCH /products/:id {isActive, reason}` |
| Pedidos | `GET /orders`, `PATCH /orders/:id/status {status, note}` |
| Transportadoras | `GET /carriers`, `POST /carriers`, `GET /carriers/:id` (ficha + KPIs + equipa), `PUT /carriers/:id` (inclui `status: pending\|active\|suspended`), `POST /carriers/:id/managers` |
| Marketing | `GET/POST/PUT/DELETE /banners[/:id]`, `GET/POST/PUT/DELETE /campaigns[/:id]` |
| Plataforma | `GET /settings`, `PUT /settings` (comissão, prazos, contactos, anúncio) |
| Finanças | `GET /finance/summary`, `GET /finance/ledger`, `POST /finance/adjust`, `GET /finance/payouts`, `POST /finance/payouts/:id/{approve,reject,mark-paid,mark-failed}`, `GET /finance/remittances`, `POST /finance/remittances/:id/{confirm,reject}`, `GET /finance/payments`, `POST /finance/payments/:id/{confirm,reject}`, `GET /finance/releases?status=`, `POST /finance/releases/:id/{approve,reject}`, `GET /finance/accounts?type=store|carrier&q=`, `PUT /finance/accounts/:type/:id/policy` (`payoutDaysOverride`, `applyToPending`), `POST /finance/accounts/:type/:id/release-now`, `POST /finance/invoices/run` (`period`) |
| Cupões | `GET/POST /coupons`, `PUT /coupons/:id` |
| Denúncias | `GET /reports`, `POST /reports/:id/resolve` |
| Auditoria | `GET /audit` |

## Pagamentos — `/payments`

`GET /methods` (público) · `GET /:id` e `POST /:id/retry` (Auth, dono) · `POST /webhook/:method` (agregadores, assinado com `X-Signature` HMAC-SHA256). Ver [PAGAMENTOS.md](PAGAMENTOS.md).

## Finanças — `/finance` (dono da loja ou gestor da transportadora)

`GET /wallet` (inclui `rules.payoutDays` efectivo, `earlyRelease` com o calendário, taxa e pedido em curso, e `releases`) · `POST /early-release` (`owner`, `entryIds?`) · `POST /early-release/:id/cancel` · `GET /documents` (faturas de comissões, meses com extracto, contrato) · `GET /statement?month=AAAA-MM` (PDF) · `GET /payouts/:id/receipt` (PDF) · `POST /accounts/code` · `POST /accounts` · `DELETE /accounts/:id` · `POST /payouts` · `GET /cod` e `POST /cod/remittances` (transportadora)

## Cupões e denúncias — `/`

`POST /coupons/validate` · `GET/POST /coupons/store`, `PUT /coupons/store/:id` (vendedor) · `GET /reports/reasons` · `POST /reports`

Também: `POST /auth/phone/code`, `POST /auth/phone/verify`, `POST /products/:id/duplicate`.

## Candidatura a vendedor — `/seller-application` (Auth)

`GET /` · `PUT /` · `POST /documents/:key` (multipart `file`) · `GET /documents/:key` · `DELETE /documents/:key` · `POST /submit`. Admin: `/admin/seller-applications[...]`. `POST /stores` está desactivado (`403 APPLICATION_REQUIRED`). Ver [KYC.md](KYC.md).

## Cotações — `/quotes` (Auth)

`POST /` (pedido: `storeId`, `items[{productId, quantity, notes}]`, `message`, `neededBy`, `deliveryProvince/City`, `billing`) · `GET /?as=buyer|seller&status=open|quoted|accepted…` · `GET /:id` · `POST /:id/cancel` · `POST /:id/revision` (cliente) · `POST /:id/quotation` (loja: `lines[{productId, quantity, unitPrice, discountPct}]`, `shippingFee` ou `null`, `validDays`, `deliveryDays`, `paymentTerms`, `notes`) · `POST /:id/decline` (loja) · `GET /quotation/:id/checkout`. Checkout: `POST /orders` com `quotationId` (sem cupão). Ver [COTACOES_FATURACAO.md](COTACOES_FATURACAO.md).

## Documentos — `/documents`

`GET /verify/:code` (público) · `GET /?scope=buyer|store|admin&type=&from=&to=&q=&page=` · `GET /export.csv` (loja/admin) · `GET /:id` · `GET /:id/pdf` · `GET /order/:orderId` · `POST /order/:orderId/proforma` · `GET/PUT /billing` (dados de faturação da conta). `PUT /stores` aceita `legalName`, `nuit`, `vatRegime`, `vatExemptionReason`, `invoiceFooter`, `acceptsQuotes`.

## Documentos legais — `/legal`

`GET /` (em vigor) · `GET /:slug?version=` (texto, histórico de versões; slugs `terms`, `privacy`, `seller_agreement`, `carrier_agreement`) · Auth: `GET /me/pending` · `POST /accept` (`slugs`, `signerName` e `signerCapacity` nos contratos) · `GET /me/acceptances` · `GET /acceptances/:id/pdf`. Admin: `GET /admin/legal`, `POST /admin/legal/:slug/draft` (`major`), `GET|PUT|DELETE /admin/legal/doc/:id`, `POST /admin/legal/doc/:id/publish` (`requiresReaccept`), `GET /admin/legal/doc/:id/acceptances`, `GET /admin/legal/user/:userId`. Ver [DOCUMENTOS_LEGAIS.md](DOCUMENTOS_LEGAIS.md).

## Assistente — `/assistant`

Cliente (visitante com `guestKey` ou sessão): `GET /status` · `GET /store/:id/info` · `GET /latest` · `POST /messages` (`scope`, `storeId`, `conversationId`, `text`) · `GET /conversations/:id?after=` · `POST /conversations/:id/handoff`. Atendentes: `GET /inbox?scope=platform|store&status=pending|bot|closed` · `GET /inbox/:id` · `POST /inbox/:id/reply` (`internal` para nota) · `POST /inbox/:id/close` · `POST /inbox/:id/bot`. Loja: `GET/PUT /plan` · `POST /plan/subscribe` (`trial`). Admin: `GET /admin/usage` · `POST /admin/stores/:id/plan` (`days`). Ver [ASSISTENTE_IA.md](ASSISTENTE_IA.md).

## Chat — `/chat` (Auth)

`POST /send` · `GET /history/:otherId` · `GET /conversations`
