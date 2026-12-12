# DUBANING — Avaliação do sistema, comparação e modelo de receitas

> Data: **07/12/2026** · Base: código no ramo `feat/marketplace-railway`, servidor de testes no Railway, documento de conceção ([`frontend/documentacao.md`](../frontend/documentacao.md)) e auditoria ([`PROJECT_CHECKLIST.md`](PROJECT_CHECKLIST.md)).
> Público: equipa DUBANING (gestão e desenvolvimento).

---

## 1. Resumo

- **O produto está maduro para testes internos.** Comprador, vendedor, administrador, transportadora e estafeta funcionam de ponta a ponta. Cerca de 69% da auditoria está feito.
- **O que impede abrir ao público não é o ecrã, é o dinheiro.** Ainda não há cobrança real por M-Pesa, e-Mola ou mKesh, nem levantamentos para vendedores e transportadoras. Também não existe um registo contabilístico (livro-razão) dos valores devidos a cada parte.
- **Diferenciais que os concorrentes não têm:** documentos comerciais (cotação, fatura com NUIT/IVA, recibo, contrato), cadastro só por telefone e pagamento na entrega com código.
- **Corrigido nesta avaliação:**
  - favicon e ícones próprios;
  - três erros nas contas da carteira do vendedor e da comissão (secção 6.1).

---

## 2. HostGator: o que fazer

O plano HostGator atual **não corre Node.js** (verificado no servidor: não existe "Setup Node.js App" nem Passenger). Por isso, a app corre no Railway e o HostGator só aponta o domínio para lá.

**Passos no cPanel:**

1. **Domínios** → apagar o subdomínio `dubaning`. Enquanto ele existir, o cPanel continua a responder com a página do HostGator.
2. **Editor de zona DNS** → `zbizplus.online` → adicionar:

   | Tipo | Nome | Valor |
   |---|---|---|
   | CNAME | `dubaning` | `gn7px5fw.up.railway.app` |
   | TXT | `_railway-verify.dubaning` | o valor `railway-verify=…` (está em `docs/CREDENCIAIS.md`) |

3. Esperar a propagação, que vai de alguns minutos a cerca de uma hora. O Railway emite o certificado HTTPS sozinho.
4. **Google Cloud** → cliente OAuth Web → Origens autorizadas: `https://dubaning.zbizplus.online`.

**Estado em 07/12/2026:** o DNS ainda aponta para o HostGator (`192.185.214.13`). Os passos 1 e 2 estão por fazer.

**Se quiserem tudo no HostGator:** só um plano VPS ou dedicado corre Node. Nesse caso, a mesma imagem Docker serve (ver [`DEPLOY.md`](DEPLOY.md) §5).

A base de dados `fil59537_dubaning` e a pasta `/home2/fil59537/dubaning_app` no HostGator deixaram de ser usadas e podem ser apagadas. Antes disso, mudem a senha da base, que está em commits antigos.

---

## 3. Comparação com marketplaces semelhantes

Referências: **Jumia** (África, o concorrente direto em Moçambique), **AliExpress**, **Amazon**, **Mercado Livre** (América Latina, com realidade de pagamentos parecida) e os grupos de Facebook/WhatsApp, que hoje são o "marketplace" informal de Moçambique.

| Capacidade | Jumia / Amazon / AliExpress / Mercado Livre | DUBANING hoje | Prioridade |
|---|---|---|---|
| Pagamento retido até à entrega (garantia) | Sim, é a base da confiança | Regras escritas; dinheiro real ainda não flui | **Crítica** |
| Pagamento por carteira móvel | Jumia: JumiaPay; Mercado Livre: Mercado Pago | Escolha do método, sem cobrança real | **Crítica** |
| Levantamentos do vendedor | Automáticos, em ciclos fixos | Saldo calculado, botão inativo | **Crítica** |
| Pagamento na entrega com reconciliação | Sim (Jumia), com o estafeta a prestar contas | Estafeta marca "pago", sem prestação de contas | Alta |
| Rede de entregas e pontos de recolha | Sim (Jumia Express, Mercado Envios) | Transportadoras, estafetas, pontos de recolha | Feito |
| Cupões e promoções da plataforma | Sim | Campanhas sim; cupões não | Alta |
| Produtos patrocinados (anúncios pagos) | Fonte de receita principal | Não | Alta (receita) |
| Assinatura de vendedor profissional | Amazon (plano Pro), Mercado Livre | Não | Média (receita) |
| Devoluções com etiqueta e prazo | Sim | Só estado "reembolsado", sem movimento | Alta |
| Verificação do telemóvel no registo | Sim | Não (o SMS já funciona) | Alta |
| KYC do vendedor (BI/NUIT) | Sim | Selo "verificado" manual, sem documentos | Alta |
| Chat com fotos e notificações push | Sim | Texto, atualiza a cada 5 s | Média |
| App instalável / offline | Apps nativas | Agora com manifesto (instalável); falta modo offline | Média |
| Pesquisa com sugestões e erros de escrita | Sim | Pesquisa por texto e filtros | Média |
| Perguntas e respostas no produto | Amazon, Mercado Livre | Não (há chat) | Baixa |
| Programa de afiliados ou revendedores | Jumia (JForce), AliExpress | Não | Média (crescimento em MZ) |
| Documentos comerciais (fatura NUIT/IVA, cotação, contrato) | Não, ou limitados | **Sim** | Diferencial |
| Cadastro só com telefone | Parcial | **Sim** | Diferencial |

**Leitura:** em funcionalidades visíveis, o DUBANING está perto dos grandes. A diferença está nos "canos" do dinheiro (garantia, carteiras, levantamentos, reconciliação) e na confiança (KYC, devoluções, verificação de número). É isso que faz um comprador moçambicano trocar o WhatsApp por uma plataforma.

---

## 4. Pendências face ao documento de conceção

Estado de cada ponto de [`documentacao.md`](../frontend/documentacao.md) no código atual.

| § | Requisito | Estado |
|---|---|---|
| 3.1 / 4.1 | Verificação por SMS **ou WhatsApp** no cadastro | Feito por SMS (antes da primeira compra; WhatsApp pendente) |
| 3.2 | Filtro por avaliação do vendedor | **Pendente** |
| 3.2 / Menu | Sugestões automáticas e histórico de pesquisa | **Pendente** |
| 3.3 | Solicitar cotação / fatura a partir do produto | Parcial (fatura, recibo e cotação saem de um **pedido** feito; falta pedir cotação na página do produto **antes** de comprar, essencial para empresas) |
| 3.4 | M-Pesa, e-Mola, mKesh com cobrança real | Integração pronta ([PAGAMENTOS.md](PAGAMENTOS.md)); falta contrato e credenciais. Também transferência bancária |
| 3.5 | Chat com fotos, localização e áudio curto | **Pendente** (só texto) |
| 4.1 | Tipo de vendedor (individual / PME) | Feito |
| 4.1 | Vendedor verificado (KYC leve) | Feito: candidatura com BI/NUIT, selfie e documentos cifrados, analisada pela equipa ([KYC.md](KYC.md)); verificação automática por fornecedor por integrar |
| 5.2 | Taxa de resposta do vendedor | **Pendente** |
| 5.3 | Alertas (novo pedido, mensagem, stock baixo) | Feito |
| 6 | Foto pela câmera, variações, promoção, ativar/desativar | Feito (no telemóvel, o seletor de fotos oferece a câmara) |
| 6 | Duplicar produto | Feito |
| 7 | Estados do pedido e aceitar/recusar | Feito |
| 8.2 | Saldo DUBANING: recebido, pendente, histórico | Feito (corrigido nesta avaliação) |
| 8.2 | **Solicitar levantamento** | Feito (carteira, banco; aprovação do admin) |
| 9 | Retirada na loja, motoboy, entrega própria | Parcial (transportadoras e pontos de recolha; falta "entrega própria do vendedor" como opção explícita) |
| 9 | Custo por **bairro** | Parcial (por província e escalão) |
| 9 | Confirmação de entrega com PIN **ou foto** | Parcial (PIN feito; foto pendente) |
| 10 | Cotação, fatura, recibo, contrato | Feito |
| 10 | Assinatura digital simples do contrato | Parcial (verificar o fluxo de aceitação) |
| 10 / 17.2 | Envio do documento por WhatsApp | **Pendente** (há PDF/impressão) |
| 11 | Desconto e preço relâmpago | Feito |
| 11 | **Destaque pago** (produto/loja) | **Pendente** |
| 11 | **Cupões DUBANING** | Feito (cupões DUBANING e da loja) |
| 12 | Estrelas e comentários | Feito |
| 12 | Selos "Novo", "Confiável", "Top vendedor" | Parcial (selo verificado; faltam regras automáticas) |
| 13 | Vendas diárias/mensais, mais vendidos | Feito |
| 13 | Horários de maior venda, taxa de conversão | **Pendente** |
| 13 | Exportação PDF / Excel | Parcial (CSV de pedidos e do livro-razão) |
| 14.1 | Central de ajuda e FAQ | Feito |
| 14.1 | Tutoriais em vídeo, chat com apoio | **Pendente** |
| 14.2 | Bloquear vendedores fraudulentos | Feito (suspensão) |
| 14.2 | Monitorização de atividade suspeita, denúncias | Parcial (denúncias e auditoria feitas; alertas automáticos pendentes) |
| Menu | "Respostas rápidas" no chat do vendedor | **Pendente** |
| Menu | "Aprovação automática de documentos" | **Pendente** |
| 15 | **MVP** (telefone, produtos, pedidos, chat, M-Pesa + na entrega, avaliação) | Tudo feito; a cobrança M-Pesa real só precisa das credenciais da Vodacom |

---

## 5. Como a DUBANING ganha dinheiro

### 5.1 Fontes de receita recomendadas

| Fonte | Como funciona | Estado | Notas |
|---|---|---|---|
| **Comissão por venda** | % do valor dos produtos (sem portes), só em pedidos entregues | Definida (8%, configurável pelo admin) | Evoluir para **% por categoria**: eletrónica tem margem baixa (5–6%), moda e acessórios aguentam mais (10–12%) |
| **Destaque pago** | O vendedor paga para aparecer no topo da pesquisa ou na página inicial (por dia ou por clique) | Pendente | Previsto no documento §11; os banners já contam cliques |
| **Plano "Loja Pro"** | Mensalidade fixa: comissão mais baixa, mais destaque, relatórios, selo | Pendente | Receita previsível; bom para PMEs |
| **Margem na logística** | A DUBANING negoceia uma tarifa com a transportadora e cobra ao cliente um pouco acima | Possível já | Hoje os portes vão 100% para a transportadora |
| **Taxa de pagamento na entrega** | Pequeno valor fixo em pedidos pagos em dinheiro (risco e manuseamento) | Pendente | Ou absorvido pela comissão |
| **Taxa de levantamento** | Valor fixo por levantamento abaixo de um mínimo, ou levantamento "imediato" pago | Feito (`payoutFee`, `payoutMin`) | Cobre as taxas B2C da operadora |
| **Assistente IA da loja** | Pacote mensal (750 MT, 1 500 respostas, 14 dias grátis) pago com o saldo da carteira | Feito | Ver [ASSISTENTE_IA.md](ASSISTENTE_IA.md). O custo da IA por resposta é baixo com cache; acompanhar em Admin → Atendimento |
| **Publicidade de marcas** | Banners vendidos a marcas (operadoras, bancos) | Pendente | Os banners com agendamento já existem |

> **IVA:** a comissão é um serviço da DUBANING ao vendedor, por isso a DUBANING fatura-a com IVA (16% em Moçambique). Confirmem com o contabilista se o preço anunciado de 8% inclui ou não o IVA. Isso deve ficar escrito na página "Taxas & Comissões".

### 5.2 Exemplo de um pedido (comissão 8%)

| | Valor |
|---|---|
| Produtos | 33 500 MT |
| Portes (transportadora) | 250 MT |
| **Cliente paga** | **33 750 MT** |
| Comissão DUBANING (8% de 33 500) | 2 680 MT |
| **Vendedor recebe** | **30 820 MT**, disponível 7 dias após a entrega |
| **Transportadora recebe** | **250 MT** (menos a margem DUBANING, se houver) |

São estes os valores que a carteira mostra agora (verificado na API).

---

## 6. Fluxo do dinheiro e levantamentos

### 6.1 Erros corrigidos nesta avaliação

| Erro | Antes | Agora |
|---|---|---|
| Carteira mostrava o valor bruto | Saldo = total do pedido, **com portes e sem descontar a comissão** | Saldo = produtos − comissão |
| Saldo disponível de imediato | Disponível logo que o pedido era entregue | "A libertar" durante `payoutDays` (7 dias) e só depois "Disponível", como prometido em "Taxas & Comissões" |
| Pedidos "em rota" ignorados | Não contavam em nenhum saldo | Contam como "em curso" |
| Comissão do admin sobre o total | Incluía os portes | Só sobre os produtos |
| 8% fixo no formulário de produto | "Recebe ≈ … após comissão de 8%" fixo | Usa a comissão definida pelo admin |

Ficheiros: [`backend/services/earnings.js`](../backend/services/earnings.js) (regras num só sítio), [`backend/controllers/store.js`](../backend/controllers/store.js), [`backend/controllers/admin.js`](../backend/controllers/admin.js), [`frontend/src/views/Seller/Wallet.jsx`](../frontend/src/views/Seller/Wallet.jsx), [`frontend/src/views/Seller/ProductManager.jsx`](../frontend/src/views/Seller/ProductManager.jsx).

### 6.2 Modelo recomendado: garantia (escrow) com livro-razão

```
Cliente paga (M-Pesa / e-Mola / mKesh)
        │
        ▼
Conta DUBANING (conta de clientes, separada da conta operacional)
        │  pedido entregue + prazo de reclamação (payoutDays)
        ▼
Livro-razão divide o pedido:
   ├─ Vendedor ......... produtos − comissão   → saldo do vendedor
   ├─ Transportadora ... portes (− margem)      → saldo da transportadora
   └─ DUBANING ......... comissão (+ margem)    → receita (fatura com IVA)
        │
        ▼
Levantamento (B2C) para a carteira móvel ou o banco do parceiro
```

**O que falta construir:**

1. **Livro-razão (`ledger_entries`).** Cada movimento é uma linha imutável: quem, quanto, porquê (venda, comissão, portes, reembolso, levantamento, ajuste) e o pedido associado. O saldo é sempre a soma das linhas e nunca um número guardado à parte. É assim que se audita e que se resolvem reclamações.
2. **Contas de pagamento do parceiro.** Número M-Pesa/e-Mola/mKesh ou NIB bancário, em nome do titular verificado (KYC). Alterar esta conta exige código por SMS e bloqueia levantamentos durante 48 h (proteção contra roubo de conta).
3. **Pedidos de levantamento (`payouts`):**
   - o parceiro pede um valor ≤ saldo disponível;
   - é aplicado um mínimo (por exemplo 500 MT);
   - o admin aprova (no início) ou o sistema aprova sozinho até um limite;
   - o pagamento é feito por **M-Pesa B2C** (API da Vodacom) ou transferência bancária;
   - o estado passa por `pedido → aprovado → pago | falhado`, com a referência da operadora.
4. **Ciclos de pagamento.** Por exemplo, semanal às sextas, com pedido manual a qualquer momento acima do mínimo. Os grandes marketplaces pagam em ciclos fixos porque isso reduz custos e fraude.
5. **Cobrança real (C2B).** O pedido fica "pagamento pendente" até a operadora confirmar (callback). Com M-Pesa, é o cliente que aprova no telemóvel.

### 6.3 Cada parceiro

| Parceiro | O que ganha | Como recebe |
|---|---|---|
| **Vendedor** | Produtos − comissão | Carteira DUBANING → levantamento B2C ou banco, após `payoutDays` |
| **Transportadora** | Portes de cada envio entregue (o código já os regista por envio) | **Liquidação periódica** (quinzenal ou mensal) com extrato por envio e fatura da transportadora à DUBANING |
| **Estafeta** | Pago **pela transportadora**, não pela DUBANING | Fora da plataforma; o portal da transportadora pode mostrar entregas por estafeta para facilitar |
| **Afiliado / revendedor** (futuro) | % da comissão das vendas que trouxe (ligação com código) | Igual ao vendedor |

### 6.4 Pagamento na entrega (dinheiro)

É o ponto de maior risco, porque o dinheiro fica com o estafeta e não com a DUBANING.

1. O estafeta recebe o dinheiro e o pedido fica "pago na entrega" (já funciona).
2. **Falta:** um "caixa do estafeta" (valor cobrado e ainda não entregue) e um **fecho diário** em que a transportadora deposita na conta DUBANING (M-Pesa ou banco) o total cobrado, menos os portes dela, se assim for combinado.
3. A DUBANING só liberta o saldo do vendedor quando o depósito da transportadora for confirmado.
4. Limite de valor em dívida por estafeta e por transportadora. Acima do limite, deixam de receber pedidos pagos em dinheiro.

### 6.5 Atenção legal

- Guardar dinheiro de clientes para pagar a terceiros pode ser uma atividade regulada pelo **Banco de Moçambique**. Antes de cobrar em nome dos vendedores, confirmem com um advogado se a DUBANING precisa de licença ou se deve usar uma **conta de garantia num banco** ou um **agregador de pagamentos licenciado**.
- Os contratos com vendedores e transportadoras devem prever: comissão, prazos de pagamento, retenção em caso de reclamação, compensação de reembolsos e responsabilidade pelo dinheiro cobrado na entrega.

---

## 7. Feito nesta avaliação

| Item | Detalhe |
|---|---|
| Favicon e ícones | [`frontend/public/favicon.svg`](../frontend/public/favicon.svg) (símbolo "saco com D": saco de compras branco com o D recortado, sobre laranja; componente `BrandMark` no logótipo do site) e imagem de partilha `og-image.png` 1200×630, `favicon.ico`, `apple-touch-icon.png`, ícones 192/512 e "maskable" para Android; `vite.svg` removido |
| App instalável | [`site.webmanifest`](../frontend/public/site.webmanifest): "Adicionar ao ecrã principal" com nome, cor e ícones DUBANING |
| Pré-visualização ao partilhar | Meta tags Open Graph (WhatsApp, Facebook). Imagem 1200×630 já criada; quando o domínio final estiver ativo, usar o URL absoluto em `og:image` |
| Contas da carteira e comissão | Secção 6.1 |

### 7.1 Fase A e Fase B (implementadas)

| Item | Detalhe |
|---|---|
| Pagamentos | M-Pesa (Vodacom Open API), e-Mola/mKesh por agregador, transferência bancária; modo simulado no servidor de testes. Ver [PAGAMENTOS.md](PAGAMENTOS.md) |
| Garantia (escrow) | O vendedor só prepara o pedido depois de pago; o dinheiro é dividido no livro-razão quando o pedido é entregue |
| Livro-razão | Loja, transportadora e DUBANING; saldos disponível / a libertar / retido / levantado |
| Levantamentos | Contas de recebimento com código SMS e espera de 48 h; mínimo, taxa, aprovação do admin, estorno se falhar |
| Pagamento na entrega | Dívida da transportadora, depósito com referência, confirmação do admin, limite `codLimit` |
| Reembolsos | Automáticos ao cancelar um pedido pago (estorno M-Pesa / agregador) ou aviso ao admin |
| Telemóvel verificado | Código SMS antes da primeira compra |
| Cupões | DUBANING (custo da plataforma) e da loja |
| Comissão por categoria | Fixada em cada pedido no momento da compra |
| Denúncias e auditoria | Botão "Denunciar" em produtos e lojas; registo de todas as acções do admin |
| Vendedor | Duplicar produto; exportar pedidos em CSV |

### 7.2 Cotações, faturação e assistente (implementados)

| Item | Detalhe |
|---|---|
| Pedidos de cotação | RFQ na página do produto; proposta formal da loja com versões, validade e portes acordados; aceitar → checkout ao preço cotado. Ver [COTACOES_FATURACAO.md](COTACOES_FATURACAO.md) |
| Documentos fiscais | Cotação, pró-forma, fatura-recibo / recibo e nota de crédito em PDF, com numeração sequencial por loja, IVA 16% discriminado, NUIT do cliente, QR de verificação pública e cadeia de hashes |
| Assistente público | Guia compradores e vendedores; mostra produtos; chama um atendente DUBANING (caixa de atendimento no admin) |
| Assistente da loja | Pacote pago; conhece o catálogo e as instruções da loja; chama o vendedor |

---

## 8. Plano recomendado

**Fase A — Abrir ao público (bloqueadores)** — pontos 1–5 implementados (secção 7.1); faltam 6, 7 e as credenciais reais
1. Cobrança real M-Pesa (C2B) com callback; depois e-Mola e mKesh.
2. Livro-razão e conta de pagamento do parceiro, com KYC (BI/NUIT).
3. Levantamentos de vendedores (B2C), primeiro com aprovação do admin.
4. Reconciliação do pagamento na entrega (caixa do estafeta e fecho diário).
5. Verificação do telemóvel por SMS no registo.
6. Migrações da base de dados, backups e testes automáticos do fluxo pedido → pagamento → levantamento.
7. Revisão jurídica: termos, privacidade, enquadramento no Banco de Moçambique, IVA da comissão.

**Fase B — Receita e confiança (primeiros 3 meses)** — implementado, exceto destaque pago, devoluções com recolha do produto, filtro por avaliação e PDF
1. Liquidação às transportadoras.
2. Destaque pago e cupões.
3. Devoluções e reembolsos reais.
4. Denúncias e registo de auditoria do admin.
5. Comissão por categoria.
6. Duplicar produto, exportação Excel/PDF, filtro por avaliação.

**Fase C — Crescimento**
1. Chat com fotos e áudio, e notificações push.
2. Plano "Loja Pro".
3. Afiliados e revendedores.
4. Envio de documentos por WhatsApp.
5. Métricas de conversão e horários.
6. Imagens em CDN.
7. Multi-país.
