# DUBANING — Auditoria do Projecto

> Última auditoria: **05/12/2026** (substitui a de 17/07/2026)
> Referências: [README](../README.md) · [API](API.md) · [Design System](../design-system/dubaning/MASTER.md)

**Legenda:** **Feito** = implementado, ligado à API e testado no browser · **Parcial** = funciona com limitações conhecidas · **Pendente** = não implementado

Verificação desta auditoria: percurso automático no browser (Playwright) com os perfis comprador, vendedor, admin, estafeta e gestor de transportadora; testes directos à API dos fluxos de pedido, stock, recuperação de senha, upload, Google e logística; `vite build` sem erros.

---

## 1. Design e experiência

| Item | Estado | Notas |
|---|---|---|
| Design system `dz-*` (cores, Rubik + Nunito Sans, cartões, painéis) | Feito | `styles/marketplace.css`, `styles/panels.css` |
| Ícones em vez de emojis | Feito | Bootstrap Icons em toda a interface; emoji removido da saudação da conta e das notificações |
| Responsivo 375–1440 px | Feito | Verificado a 390 px: sem deslocamento horizontal em conta, carrinho, checkout, produto, painéis |
| Barra de compra fixa no telemóvel | Feito | Respeita a zona segura do iPhone; botões também no corpo da página |
| Estados de foco, `prefers-reduced-motion`, rótulos acessíveis | Feito | Inputs com `label`, botões de ícone com `aria-label` |
| Consolas de depuração fora da produção | Feito | eruda só com `?debug` em desenvolvimento |
| Code-splitting dos painéis | Feito | Admin, vendedor, estafeta e transportadora carregam a pedido |
| Contraste 4.5:1 auditado | Parcial | Paleta escolhida para cumprir, sem auditoria automática |

## 2. Comprador

| Item | Estado | Notas |
|---|---|---|
| Página inicial (banners geridos pelo admin, ofertas relâmpago, mais vendidos, lojas, feed) | Feito | |
| Pesquisa com filtros (categoria, província, preço, promoção, verificados, stock) e ordenação | Feito | Filtros no URL |
| Página de produto (galeria, variações, stock, portes por província, favoritos) | Feito | |
| Avaliações só de compradores com pedido entregue | Feito | |
| Carrinho por loja, guardado na conta | Feito | Sincroniza entre dispositivos; apagado do dispositivo ao terminar sessão |
| Checkout com livro de endereços e pin no mapa | Feito | |
| Envio escolhido por loja, portes calculados no servidor | Feito | |
| Área pessoal (visão geral, pedidos, detalhe com mapa e linha do tempo, endereços, favoritos, notificações, dados, segurança) | Feito | |
| Cancelar pedido / confirmar recepção | Feito | |
| Rastreio público `/track/:código` | Feito | Destino só ao nível da cidade (privacidade) |
| Campanhas `/campaign/:slug` com contagem decrescente | Feito | |
| Chat com o vendedor | Parcial | Texto com actualização a cada 5 s; sem fotos, áudio ou WebSocket |
| Cupões de desconto | Pendente | |

## 3. Autenticação e segurança

| Item | Estado | Notas |
|---|---|---|
| Registo/login por telemóvel ou e-mail | Feito | Normalização de números +258 |
| JWT com refresh httpOnly, rotação e detecção de reutilização | Feito | Sessão já não cai aos 15 min |
| Sessão restaurada após fechar o browser | Feito | Cookie CSRF com a mesma duração |
| Recuperação de senha por SMS (httpSMS) | Feito | 6 dígitos, 15 min, 5 tentativas; em dev só envia para `SMS_DEV_ALLOWLIST` |
| Login com Google | Feito | Conta nova pede telemóvel; liga a contas existentes pelo e-mail verificado. Falta o teste final com uma conta Google real |
| Alterar senha, terminar sessão | Feito | |
| Limitação de tentativas | Feito | Login, registo, recuperação, candidaturas |
| Perfis e permissões (`client`, `seller`, `courier`, `carrier`, `admin`) | Feito | Protecção por perfil no servidor e no router |
| Verificação do número por SMS no registo | Pendente | A infraestrutura de SMS já existe |
| KYC de vendedores (BI/NUIT, alvará) | Pendente | |
| Login com Facebook | Pendente | Requer app em developers.facebook.com |

## 4. Vendedor

| Item | Estado | Notas |
|---|---|---|
| Área unificada com a conta (selector Compras / A minha loja) | Feito | |
| Criação de loja (onboarding) e definições com localização no mapa | Feito | |
| Painel com dados reais (vendas, em curso, 14 dias, mais vendidos, stock baixo, tarefas) | Feito | Métricas inventadas removidas |
| Produtos com fotos obrigatórias (upload, capa, ordenar) | Feito | Validação pelos bytes do ficheiro |
| Variações, desconto, publicar/ocultar | Feito | |
| Pedidos: estados, estafeta, actualizações de tracking, etiqueta para imprimir | Feito | |
| Documentos comerciais (cotação, factura com NUIT/IVA, recibo, contrato) | Feito | |
| Carteira (saldo e histórico) | Parcial | Levantamento ainda é um aviso (`Wallet.jsx`) |
| Duplicar produto | Pendente | |
| Exportar relatórios (PDF/Excel) | Pendente | |

## 5. Logística e entregas

| Item | Estado | Notas |
|---|---|---|
| Transportadoras, motoboys e pontos de recolha | Feito | Tarifas por escalão, cobertura por província, pagamento na entrega |
| Transportadoras como empresas parceiras (NUIT, contrato, contactos, estado) | Feito | `pending` / `active` / `suspended` |
| Candidatura pública `/partners/logistics` | Feito | Notifica os administradores |
| Ficha da transportadora no admin (desempenho, empresa, tarifas, equipa) | Feito | KPIs: em curso, entregues, dentro do prazo, tentativas falhadas, portes |
| Portal da transportadora `/logistics` | Feito | Envios, atribuição de estafetas, equipa, perfil |
| App do estafeta (recolha, GPS, tentativa falhada, entrega com código) | Feito | |
| Mapa (OpenStreetMap) em rastreio, pedidos, endereços, lojas, pontos de recolha | Feito | Tiles públicos: usar fornecedor próprio em produção |
| Geocodificação de moradas (texto → coordenadas) | Pendente | Hoje: pin manual, GPS ou centro da cidade |
| Faturação/liquidação às transportadoras | Pendente | Os portes já são registados por envio |

## 6. Administração

| Item | Estado | Notas |
|---|---|---|
| Visão geral (volume de vendas, comissão, gráfico, estados, top lojas) | Feito | Comissão vem das Definições |
| Utilizadores (perfil, suspensão, estafetas) | Feito | |
| Lojas (verificação, suspensão) e produtos (moderação com motivo) | Feito | |
| Pedidos (intervenção em disputas) | Feito | |
| Campanhas (Black November, Natal, …) com regras de produtos | Feito | Modelos prontos; pré-visualização |
| Banners da página inicial (agendamento, posição, cliques) | Feito | |
| Definições da plataforma (comissão, prazos, contactos, anúncio do topo) | Feito | Reflectidas nas páginas públicas |
| Registo de auditoria das acções do admin | Pendente | |
| Denúncias de produtos/lojas pelos utilizadores | Pendente | O admin pode suspender, mas não há botão "Denunciar" |

## 7. Pagamentos

| Item | Estado | Notas |
|---|---|---|
| Escolha do método (M-Pesa, e-Mola, mKesh, na entrega) e validação do número por operadora | Feito | |
| Pagamento na entrega marcado como pago na entrega | Feito | |
| Cobrança real M-Pesa / e-Mola / mKesh | **Pendente** | Aguarda acordos com as operadoras; o pedido fica "Pagamento pendente" |
| Reembolsos automáticos | Pendente | Hoje o estado passa a "reembolsado" sem movimento real |

## 8. Conteúdo e apoio

| Item | Estado | Notas |
|---|---|---|
| Páginas: ajuda, FAQ, como comprar, pagamentos, entregas, proteção do comprador, taxas, contacto, sobre, termos, privacidade, vender | Feito | Valores vindos das Definições |
| Revisão jurídica de Termos e Privacidade | Pendente | Modelos base (Lei 3/2017, Lei 22/2009) |
| E-mails transaccionais | Pendente | Envio de e-mail ainda simulado |
| Chat com o apoio DUBANING | Pendente | |

## 9. Engenharia e produção

| Item | Estado | Notas |
|---|---|---|
| Documentação (README, API, `.env.example`, deploy, esta auditoria) | Feito | |
| Servidor de testes `dubaning.zbizplus.online` com deploy automatizado | Parcial | No ar no Railway (https://dubaning-production.up.railway.app); falta o CNAME de `dubaning.zbizplus.online` |
| Seeds de demonstração idempotentes | Feito | `seed_catalog`, `seed_logistics`, `seed_content` |
| Índices únicos estáveis (bug dos 64 índices corrigido) | Feito | Índices com nome nos modelos |
| Migrações em vez de `sync({ alter: true })` | **Pendente** | Obrigatório antes de produção |
| Testes automáticos no repositório (API e E2E) | **Pendente** | Os testes desta auditoria foram feitos com scripts fora do repositório |
| CORS e `CLIENT_ORIGIN` configuráveis para o domínio final | Feito | CORS lê `CLIENT_ORIGIN`; em produção a API serve também o site (mesma origem) |
| Imagens em CDN / compressão | Pendente | Hoje gravadas em `backend/public/uploads` no tamanho original |
| HTTPS, backups, monitorização | Pendente | |
| Multi-país (moeda, idioma, províncias) para a expansão africana | Pendente | Hoje: MZN, Português, 11 províncias |

---

## Resumo

| Área | Feito | Parcial | Pendente |
|---|---|---|---|
| Design e experiência | 7 | 1 | 0 |
| Comprador | 11 | 1 | 1 |
| Autenticação e segurança | 8 | 0 | 3 |
| Vendedor | 7 | 1 | 2 |
| Logística | 7 | 0 | 2 |
| Administração | 7 | 0 | 2 |
| Pagamentos | 2 | 0 | 2 |
| Conteúdo e apoio | 1 | 0 | 3 |
| Engenharia e produção | 4 | 1 | 5 |
| **Total** | **54** | **4** | **20** |

**69% feito · 5% parcial · 26% pendente** (78 itens). A contagem é por funcionalidade, não por esforço: os itens pendentes mais pesados (pagamentos reais, migrações, testes automáticos) valem mais do que muitos dos já feitos.

## Prioridades sugeridas

1. **Antes de abrir ao público:** cobrança real por carteira móvel, migrações de base de dados, HTTPS e domínio definitivo, revisão jurídica, testes automáticos dos fluxos de pedido e pagamento.
2. **Primeiros meses:** levantamentos da carteira do vendedor, verificação do telemóvel no registo, KYC de vendedores, cupões, denúncias, e-mails transaccionais, imagens em CDN.
3. **Expansão:** liquidação às transportadoras, geocodificação, chat em tempo real com fotos, multi-país (moedas e idiomas).
