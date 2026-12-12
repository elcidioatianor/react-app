# DUBANING — Pagamentos, livro-razão e levantamentos

> Público: equipa de desenvolvimento e gestão financeira.
> Estado: **pronto para ligar às APIs reais.** Hoje o servidor de testes corre em modo simulado: nenhum dinheiro real se move.

## 1. Como o dinheiro circula

```
Cliente paga (M-Pesa / e-Mola / mKesh / transferência)   →  retido na DUBANING (tabela payments)
        │ vendedor só pode preparar o pedido depois do pagamento confirmado
        ▼ pedido entregue
Livro-razão (ledger_entries) divide o pedido:
   loja           + produtos − desconto da loja − comissão   (disponível após payoutDays)
   DUBANING       + comissão − cupões DUBANING
   transportadora + portes                                    (disponível após payoutDays)
        ▼
Levantamento (payouts): B2C para a carteira, ou transferência bancária marcada pelo admin
```

**Pagamento na entrega (dinheiro).** O estafeta cobra o valor e a transportadora fica a dever esse total no livro-razão. A venda da loja fica **retida** até à confirmação do depósito. A transportadora deposita o total cobrado menos os seus portes e regista a referência em *Portal da transportadora → Finanças*. O admin confirma em *Admin → Finanças → Depósitos*. Acima de `codLimit` em dívida, a transportadora deixa de aceitar pagamento na entrega.

**Cancelamentos e reembolsos.** Um pedido pago que é cancelado é devolvido automaticamente pela mesma via (estorno M-Pesa, ou API do agregador). Se a devolução automática falhar, ou se o pagamento foi por banco, o admin recebe uma notificação para devolver à mão. Se o pedido já tinha sido entregue, a venda e a comissão também são estornadas no livro-razão.

**Pedidos não pagos** são cancelados após `paymentExpiryHours` e o stock é reposto (tarefa automática a cada 10 min).

## 2. Ficheiros

| Peça | Ficheiro |
|---|---|
| Escolha do driver, cobrança, estorno, levantamento | `backend/services/payments/index.js` |
| M-Pesa (Vodacom Open API: C2B, B2C, reversal, query) | `backend/services/payments/mpesa.js` |
| e-Mola / mKesh / agregador genérico + webhooks HMAC | `backend/services/payments/gateway.js` |
| Transferência bancária (manual) | `backend/services/payments/bank.js` |
| Simulado (testes; números terminados em 9999 falham) | `backend/services/payments/simulated.js` |
| Livro-razão e saldos | `backend/services/ledger.js` |
| Efeitos da entrega e do cancelamento | `backend/services/orderLifecycle.js` |
| Carteira, contas, levantamentos, depósitos, admin | `backend/controllers/finance.js` |
| Estado do pagamento, webhook, transferências | `backend/controllers/payments.js` |
| Cupões | `backend/services/coupons.js`, `backend/controllers/coupons.js` |

## 3. Ligar cada método

O modo é definido por `PAYMENTS_MODE`. Por omissão é `simulated` em desenvolvimento e com `APP_STAGE=staging`, e `live` em produção. Em `live`, um método sem credenciais **não aparece** no checkout.

### M-Pesa (Vodacom) — directo
1. Criar conta em developer.mpesa.vm.co.mz e testar em sandbox (shortcode `171717`).
2. Definir `MPESA_ENV=sandbox`, `MPESA_API_KEY`, `MPESA_PUBLIC_KEY` (base64, sem cabeçalhos PEM) e `MPESA_SERVICE_PROVIDER_CODE`.
3. Para estornos, definir também `MPESA_INITIATOR_IDENTIFIER` e `MPESA_SECURITY_CREDENTIAL`, que a Vodacom fornece com o contrato.
4. Pedir à Vodacom a activação em produção e o código de comerciante real. Depois mudar para `MPESA_ENV=live`.
5. A API C2B só responde depois de o cliente aprovar no telemóvel (até cerca de 90 s), por isso corre em segundo plano e o checkout acompanha o estado sozinho.
6. Os levantamentos (B2C) exigem que a conta de comerciante tenha **saldo B2C**. Manter essa conta abastecida a partir da conta de cobranças.

### e-Mola (Movitel) e mKesh (Tmcel)
Estas operadoras não têm uma API pública padronizada. O acesso é feito com contrato directo ou através de um **agregador licenciado**. O driver `gateway.js` já trata da cobrança, do levantamento, do estorno e das notificações assinadas.
1. Definir `EMOLA_GATEWAY_URL`, `EMOLA_GATEWAY_KEY` e `EMOLA_WEBHOOK_SECRET` (o mesmo para `MKESH_*`).
2. Definir `PUBLIC_URL`. As notificações chegam a `POST {PUBLIC_URL}/payments/webhook/emola` com o cabeçalho `X-Signature` = HMAC-SHA256 hex do corpo.
3. **Adaptar o contrato:** os nomes dos campos e os caminhos (`/charges`, `/payouts`, `/refunds`) estão nas funções `make()` e `fromResponse()` de `gateway.js`. Ajustar ali à documentação do agregador escolhido; o resto do sistema não muda.
4. Um agregador também pode ser usado para o M-Pesa (`MPESA_GATEWAY_*`), em vez da ligação directa.

### Transferência bancária
1. Em *Admin → Definições → Conta bancária DUBANING*, preencher o banco, o titular e o NIB. Com o NIB vazio, a opção fica escondida no checkout.
2. O cliente vê o NIB e uma **referência única**. O admin confirma em *Admin → Finanças → Transferências* quando o valor aparecer no extracto.
3. Os levantamentos para banco são pagos à mão e marcados como pagos com a referência da transferência.

## 4. Regras configuráveis (Admin → Definições)

| Definição | Omissão | Efeito |
|---|---|---|
| `commissionPct` / `categoryCommissions` | 8% / — | Comissão fixada no pedido no momento da compra |
| `payoutDays` | 7 | Dias após a entrega até a venda ficar disponível (regra geral; há excepções por conta, ver 4.1) |
| `payoutMin` / `payoutFee` | 500 / 0 MT | Levantamento mínimo e taxa |
| `payoutAutoApproveMax` | 0 | 0 = o admin aprova todos os levantamentos |
| `payoutAccountHoldHours` | 48 | Uma conta de recebimento nova espera este prazo (antifraude) |
| `codLimit` | 50 000 MT | Dívida máxima de uma transportadora |
| `paymentExpiryHours` | 24 | Prazo para pagar antes do cancelamento |
| `requirePhoneVerification` | sim | Telemóvel confirmado por SMS antes da primeira compra |
| `earlyReleaseEnabled` | sim | Vendedores e transportadoras podem pedir antecipação |
| `earlyReleaseFeePct` / `earlyReleaseFeeMin` | 2,5% / 25 MT | Taxa de antecipação (nunca mais de metade do valor) |
| `earlyReleaseMinHours` | 24 | Horas após a entrega antes de uma venda poder ser antecipada |
| `earlyReleaseAutoMax` | 0 | Aprovação automática até este valor (0 = o admin analisa todos; não é público) |

### 4.1 Retenção do saldo e antecipação

O dinheiro de cada venda entregue fica **a libertar** durante a retenção, tempo para o cliente reclamar. Há três formas de mexer nesse prazo:

1. **Regra geral** (`payoutDays`, em *Admin → Definições*).
2. **Excepção por conta** (*Admin → Finanças → Contas e retenção*): dias próprios para uma loja ou transportadora (0 a 60; vazio = regra geral). Contas de confiança podem ter 0 (liberta na entrega); contas com risco, mais dias. Com "Aplicar também ao saldo a libertar", as vendas já entregues são reagendadas para *data da entrega + novos dias*. O titular é notificado e vê "condição da sua conta" na carteira.
3. **Libertar agora** (mesma página): o admin liberta todo o saldo a libertar de uma conta, **sem taxa** (compensações, contas de confiança, testes). Cancela pedidos de antecipação em curso.

**Antecipação pedida pelo titular** (*Carteira → Saldo a libertar → Antecipar saldo*):
- A carteira mostra o calendário do que liberta em cada dia e quanto pode ser antecipado já, com a taxa e o líquido.
- Entram só vendas e portes entregues há pelo menos `earlyReleaseMinHours`, sem reembolso, e **nunca** dinheiro de pagamento na entrega ainda não depositado.
- Um pedido de cada vez; o titular pode cancelar enquanto está em análise.
- Até `earlyReleaseAutoMax` é aprovado na hora; acima disso aparece em *Admin → Finanças → Antecipações* (aprovar ou recusar com motivo).
- Na aprovação, tudo é revalidado dentro de uma transacção (vendas reembolsadas ou já libertadas saem e a taxa é recalculada). Os movimentos passam a disponíveis e é lançada a `early_release_fee`: −taxa na conta do titular, +taxa na DUBANING (aparece na receita líquida).
- Tudo fica em `audit_logs` (`early_release.*`, `hold_policy.set`, `hold.release_now`).

## 5. Segurança

- Valores, portes, descontos e comissões são **sempre calculados no servidor**.
- O livro-razão só acrescenta linhas. Correcções são feitas com "Ajuste manual", com motivo obrigatório e registo na auditoria.
- O índice único `(pedido, tipo, conta)` impede que a mesma venda seja lançada duas vezes.
- Os levantamentos bloqueiam a conta durante o cálculo do saldo (`SELECT … FOR UPDATE`) e só pode haver um em curso de cada vez.
- Uma conta de recebimento nova exige um código SMS enviado para o telemóvel da conta DUBANING e fica em espera antes de poder receber.
- O primeiro levantamento de uma loja exige a loja verificada.
- As notificações dos agregadores são validadas por HMAC com comparação em tempo constante.
- Todas as acções de dinheiro e de admin ficam em `audit_logs` (*Admin → Auditoria*).

## 6. Antes de ligar dinheiro real

1. **Jurídico:** confirmar com advogado e com o Banco de Moçambique o enquadramento de receber em nome de terceiros. A alternativa é uma conta de garantia bancária ou um agregador licenciado.
2. **Contabilidade:** confirmar se a comissão anunciada inclui IVA (16%) e emitir a fatura da comissão aos vendedores.
3. **Testes em sandbox** com as credenciais reais: cobrança, falha, estorno e B2C.
4. **Migrações:** substituir `sequelize.sync({ alter: true })` por migrações antes de produção (já está nos pendentes).
5. **Reconciliação diária:** comparar o extracto M-Pesa e o bancário com *Admin → Finanças → Livro-razão* (exportável em CSV).

## 7. Testar no servidor de testes

O modo simulado está activo:
- Qualquer número M-Pesa, e-Mola ou mKesh é aceite em cerca de 4 segundos.
- Números terminados em **9999** simulam falha, para testar o botão "Tentar de novo".
- Os códigos SMS (verificação do telemóvel, nova conta de recebimento) aparecem no ecrã.
- **Levantamentos simulados:** a conta de recebimento nova fica activa de imediato (sem as 48 h). Quando o admin aprova, o levantamento é "pago" na hora, tanto por carteira móvel como por banco. A carteira mostra o aviso "Modo de teste".
- **Simular o ciclo completo sem esperar 7 dias:** entregar um pedido → em *Admin → Finanças → Contas e retenção* pôr a loja com 0 dias (com "aplicar ao saldo a libertar") ou carregar em **Libertar agora** → o vendedor levanta na carteira. Para testar a antecipação paga, deixar a retenção normal e, 24 h após a entrega, carregar em **Antecipar saldo** (ou baixar `earlyReleaseMinHours` para 0).
