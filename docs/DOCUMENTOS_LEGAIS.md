# Documentos legais, comprovativos e alertas financeiros

Como a DUBANING regista contratos e aceitações, emite comprovativos e faturas das suas comissões e avisa por SMS cada movimento de dinheiro.

> **Revisão jurídica obrigatória antes do lançamento comercial.** Os textos iniciais são modelos preparados com base na legislação moçambicana: Lei n.º 3/2017 (Transacções Electrónicas), Lei n.º 22/2009 (Defesa do Consumidor), Código do IVA (taxa de 16%), Lei n.º 11/99 (Arbitragem) e art. 71.º da Constituição. Devem ser revistos por um advogado e por um contabilista. Os dados da empresa (denominação, NUIT, NUEL e regime de IVA) preenchem-se em *Admin → Definições → Empresa*.

## 1. Documentos legais versionados

| Documento | Slug | Quem aceita | Quando |
|---|---|---|---|
| Termos e Condições de Utilização | `terms` | Todos | No registo (obrigatório) e quando sai uma versão que exija nova aceitação |
| Política de Privacidade | `privacy` | Todos | Idem |
| Contrato de Intermediação — Vendedores | `seller_agreement` | Dono da loja | Assinado ao enviar a candidatura; volta a ser assinado nas versões novas |
| Contrato de Parceria Logística | `carrier_agreement` | Gestores de transportadora | No primeiro acesso e nas versões novas |

- Páginas públicas em `/legal/:slug`, com índice, impressão e histórico de versões (`?version=1.0`). `/terms` e `/privacy` redireccionam para elas.
- Na primeira execução, os textos base entram como versão 1.0 (`services/legal/defaults.js`). Depois disso são editados em **Admin → Documentos legais**:
  1. criar um rascunho, como "nova revisão" (1.0 → 1.1) ou como "nova versão principal" (1.x → 2.0);
  2. editar o texto, com pré-visualização. O formato é `## título`, `- lista`, `**negrito**`, mais as variáveis `{{empresa}}`, `{{nuit}}`, `{{morada}}`, `{{email}}`, `{{telefone}}` e `{{site}}`;
  3. publicar, indicando o resumo das alterações e se é exigida nova aceitação.
- Uma versão publicada é **imutável**. A versão anterior fica arquivada e continua consultável. A impressão digital do texto é `sha256(slug|versão|título|texto)`.
- Todos os abrangidos recebem uma notificação com o resumo. Se for exigida nova aceitação, aparece uma janela no próximo acesso que só fecha depois de aceitar (ou de terminar a sessão).

## 2. Prova de aceitação e assinatura electrónica

Cada aceitação (`legal_acceptances`) guarda:
- o utilizador;
- a versão e a impressão digital do texto aceite;
- o contexto: registo, plataforma, nova versão ou candidatura;
- o IP, o navegador, a data e a hora;
- um código de verificação.

Nos contratos guarda ainda:
- o **signatário**, com o nome completo escrito e a qualidade em que assina (titular, sócio-gerente, administrador…);
- a identificação mascarada;
- a **parte contratante**: nome ou denominação, NUIT, NUEL e morada;
- o **Anexo I**: as condições comerciais em vigor no momento (comissões, retenção, taxas). Alterações posteriores às taxas não mudam o que foi assinado.

O PDF do contrato assinado (`GET /legal/acceptances/:id/pdf`) inclui:
- o texto completo;
- o Anexo I;
- o quadro de assinatura;
- a impressão digital SHA-256;
- um QR para `/verify/:código`, que confirma que o texto não foi alterado depois da assinatura.

O titular descarrega-o em *Carteira → Documentos* e em *Dados pessoais → Documentos legais*. O admin descarrega-o na ficha da candidatura e em *Documentos legais → Ver aceitações*.

**Movimentar dinheiro exige o contrato em vigor.** Levantamentos e antecipações respondem `428` enquanto o titular não assinar, e a janela de assinatura abre-se automaticamente.

## 3. Documentos financeiros

| Documento | Quem emite | Onde |
|---|---|---|
| **Comprovativo de levantamento** (PDF) | DUBANING, quando o levantamento fica pago | Carteira → Levantamentos → "Comprovativo" |
| **Extracto mensal** (PDF) | Gerado a pedido, para qualquer mês com movimentos | Carteira → Documentos → Extracto mensal |
| **Fatura-recibo de comissões e taxas** (FR da DUBANING) | Automaticamente no início de cada mês, para o mês anterior | Carteira → Documentos; Admin → Documentos fiscais |

- O comprovativo mostra o valor, o destino mascarado, a referência do operador e a taxa. Tem QR de verificação pública. No servidor de testes leva a faixa "transferência simulada".
- O extracto mostra o saldo inicial, cada movimento com o saldo corrido, o saldo final e um resumo por tipo.
- A fatura-recibo junta a comissão das vendas entregues no mês (menos os estornos), as taxas de levantamento, as taxas de antecipação e o Assistente IA:
  - é emitida pela DUBANING para a loja ou transportadora, com o NUIT do cliente;
  - como os valores já foram cobrados por retenção no saldo, é uma fatura-recibo;
  - tem numeração própria da DUBANING (`FR 2026/000001`), com a mesma cadeia de integridade dos documentos das lojas;
  - leva IVA de 16% incluído **só** se o regime da empresa for "normal" e o NUIT estiver preenchido;
  - é emitida uma única vez por conta e por mês. O admin pode emitir à mão em *Finanças → Livro-razão → Faturar comissões*. A emissão desliga-se em `commissionInvoices`.

## 4. Alertas SMS

São mensagens curtas, sem acentos (até 160 caracteres num só SMS), com data e hora, como os alertas bancários (`services/alerts.js`):

| Categoria | Alertas | Pode desligar? |
|---|---|---|
| Segurança | Pedido de levantamento, nova conta de recebimento, senha alterada ("Não foi você? Ligue …") | Não |
| Dinheiro | Venda creditada (com data de disponibilidade), portes creditados, levantamento pago (com saldo), falhado ou recusado, antecipação aprovada ou recusada, saldo libertado, depósito confirmado, reembolso, ajuste | Sim (*Dados pessoais → Alertas por SMS*); também globalmente em `smsMoneyAlerts` |
| Pedidos | Pagamento recebido pelo comprador | Sim |

- Os SMS são enviados depois do commit, em segundo plano, e nunca bloqueiam a operação.
- Fora de produção só recebem SMS reais os números de `SMS_DEV_ALLOWLIST`. Os restantes ficam simulados no log.
- **Nunca** se pedem códigos nem senhas por SMS.

## 5. Ficheiros

- Backend:
  - serviços `services/legal.js`, `services/legal/defaults.js`, `services/accountPdf.js`, `services/commissionInvoices.js` e `services/alerts.js`;
  - `controllers/legal.js` e `routes/legal.js`;
  - modelos `legal_documents` e `legal_acceptances`;
  - campos novos `users.notification_prefs`, `payouts.receipt_code` e `fiscal_documents.account_type/account_id/period_key`.
- Frontend:
  - componentes `LegalGate` (janela de aceitação) e `LegalText`;
  - páginas `views/Info/LegalPage.jsx` e `views/Admin/Legal.jsx`;
  - secção "Documentos" no `FinancePanel`;
  - alertas e documentos legais em `ProfileSettings`;
  - assinatura do contrato na candidatura.
