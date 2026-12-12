# Cotações e faturação

Como a DUBANING trata os pedidos de cotação (RFQ) e os documentos comerciais e fiscais.

## 1. Pedidos de cotação

| Passo | Quem | O que acontece |
|---|---|---|
| Pedir | Cliente | Na página do produto, **Pedir cotação**: quantidade, especificações, prazo, destino, mensagem e, opcionalmente, empresa + NUIT. Exige telemóvel confirmado. |
| Responder | Loja | Em **Cotações**: preço unitário e desconto por linha, portes (valor fixo ou "calculados no checkout"), validade (1–60 dias), prazo de entrega, condições e observações. Gera o documento **QT** em PDF. |
| Rever | Cliente / loja | O cliente pode pedir revisão. A loja envia uma nova versão; a anterior fica "substituída" e deixa de poder ser paga. |
| Aceitar | Cliente | **Aceitar e pagar** abre o checkout com os itens, preços e portes da cotação. Não se aplicam cupões. O pedido fica ligado à cotação (`orders.quotation_id`). |
| Recusar / cancelar | Loja / cliente | Com motivo. As duas partes são notificadas (notificação + SMS quando o telemóvel está confirmado). |
| Expirar | Sistema | De hora a hora: cotações fora de validade passam a expiradas; pedidos sem resposta há 14 dias também. |

Regras de protecção:
- Só se podem cotar produtos da própria loja. A loja não pode pedir cotação a si própria.
- Há um limite de pedidos em aberto por cliente (definição `quotesMaxOpen`, por omissão 10). Pedidos repetidos à mesma loja em menos de 10 minutos são recusados.
- No checkout, o servidor volta a validar tudo: dono, versão activa, validade e stock. Os preços do browser são ignorados.
- As lojas podem desligar as cotações em **Definições da loja → Dados fiscais**.

## 2. Documentos

Os documentos são emitidos **em nome da loja**. A DUBANING apenas os gera.

| Código | Documento | Quando |
|---|---|---|
| QT | Cotação | Cada versão enviada pela loja |
| PF | Fatura pró-forma | A pedido do cliente, para pedidos por pagar (aprovação interna em empresas). Não tem valor fiscal. |
| FR | Fatura-recibo | Pagamento confirmado (carteira móvel/banco) ou entrega paga em dinheiro, **se a loja tiver NUIT** |
| RC | Recibo | O mesmo caso que a FR, para lojas sem NUIT |
| NC | Nota de crédito | Pedido cancelado ou reembolsado que já tinha FR/RC. Anula o documento original. |

Características:
- **Numeração** própria por loja, tipo e ano, sem saltos (ex.: `FR 2026/000123`). O número é reservado com um bloqueio na tabela `document_sequences`, por isso dois pagamentos ao mesmo tempo nunca recebem o mesmo número.
- **Imutáveis**: o emitente, o cliente, as linhas e os totais ficam gravados no momento da emissão. Uma correcção faz-se com nota de crédito, nunca editando o documento.
- **Cadeia de integridade**: `hash = sha256(hash anterior + conteúdo)`. Uma alteração directa na base de dados é detectada na verificação.
- **QR de verificação** em cada PDF. Aponta para `/verify/<código>`, uma página pública que mostra o tipo, o número, a data, o emitente, o total e se o documento está autêntico, alterado ou anulado. Não mostra dados pessoais do cliente.
- **Idempotentes**: pedir duas vezes a fatura do mesmo pedido devolve o mesmo documento. Os pedidos pagos antes desta funcionalidade recebem o documento na primeira vez que alguém o abre.

### IVA

Os preços na plataforma são **finais**.

| Regime da loja | Tratamento na fatura |
|---|---|
| Normal (com NUIT) | IVA de 16% **incluído** e discriminado: base = preço ÷ 1,16 |
| Simplificado ou isento | Sem IVA, com o motivo indicado pela loja (ex.: "Isento ao abrigo do art. 9 do CIVA") |

Como cada linha aparece:
- **Portes**: 0% de IVA, com a nota "cobrados em nome da transportadora".
- **Desconto de cupão pago pela loja**: reparte-se pelas linhas.
- **Cupão pago pela DUBANING**: aparece só nas observações.

### Dados do cliente

- Por omissão a fatura é de **consumidor final**: nome, telefone e morada de entrega.
- Para faturas de **empresa**, o cliente indica o nome e o NUIT de 9 dígitos em **Dados pessoais → Dados de faturação**, no checkout ou no pedido de cotação. Os dados ficam fixados no pedido (`orders.billing`).

### Onde se vêem

| Quem | Onde |
|---|---|
| Cliente | Detalhe do pedido → **Documentos** (PDF e botão de pró-forma). Na cotação: PDF de cada versão. |
| Loja | **Documentos fiscais**: filtros por tipo e período, totais faturados e IVA, exportação CSV para o contabilista. |
| Admin | **Documentos fiscais**: todos os documentos, com filtro por loja e exportação CSV. |

## 3. API

Ver [API.md](API.md), secções "Cotações" e "Documentos".

## 4. Antes de usar em produção (confirmar com um contabilista)

1. **Certificação do software de faturação.** Confirme se a Autoridade Tributária exige software certificado ou faturação electrónica para as lojas que faturam através da plataforma. A cadeia de hashes e a numeração sem saltos estão preparadas para isso. A comunicação à AT e a assinatura com certificado ficam por integrar quando houver especificação oficial.
2. **Séries e numeração.** A série actual é o ano. Se uma loja já fatura noutro sistema, deve usar uma série diferente para não repetir números.
3. **Taxa de IVA.** A taxa é de 16%, definida em `services/invoicing.js` (`VAT_RATE`). Produtos isentos ou com taxa reduzida ainda não têm taxa por produto.
4. **Fatura da DUBANING às lojas.** A comissão da plataforma é receita da DUBANING. A fatura da DUBANING às lojas (emitente `platform`) já está prevista no modelo, mas ainda não é emitida automaticamente.
5. **Arquivo.** Os documentos não se apagam. Faça cópias de segurança da tabela `fiscal_documents` com a mesma política dos pagamentos.
