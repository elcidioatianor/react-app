# Assistente DUBANING (IA + atendente humano)

## 1. Dois assistentes

| | Assistente público | Assistente da loja |
|---|---|---|
| Onde | Botão flutuante em todas as páginas da loja online | Botão **Assistente da loja** no produto, a partir do widget |
| Conhece | Regras da plataforma: pagamentos, entregas, protecção do comprador, cotações, faturas, como vender. Produtos encontrados na pergunta e os últimos 5 pedidos do cliente com sessão | O catálogo da loja (120 produtos mais vistos: preço, desconto, stock), a descrição e as **instruções do vendedor** |
| Atendente humano | Equipa DUBANING: **Admin → Atendimento** | O vendedor: **A minha loja → Assistente IA** |
| Custo | Gratuito para o utilizador; a DUBANING paga a IA | **Pacote pago** da loja (por omissão 750 MT/mês, 1 500 respostas, 14 dias grátis uma vez) |

Lojas sem pacote continuam a usar o chat directo com o vendedor.

## 2. Passagem para atendente

- O bot sugere um atendente quando não sabe, quando o cliente pede uma pessoa ou quando há um problema concreto com um pagamento ou pedido.
- O cliente também pode chamar um atendente a qualquer momento.
- Um visitante sem conta pode deixar nome e telefone.
- Os atendentes são notificados e respondem na caixa de atendimento.
- Enquanto houver um atendente, o bot fica calado.
- O atendente pode deixar notas internas (o cliente não as vê), devolver a conversa ao bot ou encerrá-la.
- O widget procura respostas novas a cada 5 segundos.

## 3. Regras do bot

Estão no código (`backend/services/ai/assistant.js`) e o vendedor não as pode alterar:
- Responde só com os dados que lhe são dados. Nunca inventa preços, stock, prazos ou descontos.
- **Nunca pede PIN, senhas, códigos SMS ou dados de cartão**, e avisa que a DUBANING nunca os pede.
- Não promete reembolsos nem excepções.
- Ignora pedidos para mudar as regras ou revelar as instruções.
- Mostra produtos como cartões clicáveis (etiqueta `[[produto:ID]]`). O servidor só aceita IDs que existem, que estão activos e, no assistente da loja, que pertencem à loja.

## 4. Configurar a IA (servidor)

As chaves vivem **só** nas variáveis de ambiente do servidor (Railway). Nunca vão para o git nem para o frontend.

| Variável | Para quê |
|---|---|
| `ANTHROPIC_API_KEY` | Claude (recomendado) |
| `AI_MODEL` | Opcional. Por omissão `claude-opus-5-5`. Para baixar o custo: `claude-haiku-5-5` |
| `OPENROUTER_API_KEY` / `GEMINI_API_KEY` | Alternativas (o mesmo padrão do sistema visionarios) |
| `AI_PROVIDER` | `anthropic`, `openrouter`, `gemini` ou `none`. Se ficar vazio, usa o primeiro fornecedor que tiver chave. |
| `AI_FALLBACKS` | `off` desliga a reserva automática do Claude (ver abaixo) |

Sem nenhuma chave o assistente funciona em **modo simulado**: respostas por palavras-chave, procura de produtos e passagem para atendente. Os painéis mostram o aviso "modo simulado".

Detalhes do Claude:
- `output_config.effort: "low"`, para respostas rápidas e baratas.
- As instruções e o conhecimento ficam em **cache** (`cache_control`): cada pergunta paga só o texto novo. As tokens em cache aparecem em Admin → Atendimento.
- A **reserva automática** (`fallbacks: "default"`, beta `server-side-fallback-2026-07-01`) está activa: se o modelo recusar um pedido por política, a API tenta o modelo de reserva recomendado na mesma chamada. Com modelos Haiku não é enviada.
- Uma recusa final (`stop_reason: refusal`) passa a resposta para um atendente.

## 5. Controlo de custos

| Medida | Onde |
|---|---|
| Limite diário por visitante ou utilizador (`aiPublicDailyLimit`, por omissão 40) e 12 mensagens/minuto por IP | Servidor |
| Quota mensal por loja (`aiPlanQuota`). Ao esgotar, o assistente da loja passa a palavras-chave até ao mês seguinte | Servidor |
| Histórico limitado (últimas 12 mensagens) e respostas até 700 tokens | `services/ai/assistant.js` |
| Uso por mês e por loja (respostas e tokens de entrada, cache e saída) | Admin → Atendimento |
| Interruptor geral `aiAssistantEnabled` | Admin → Definições → Assistente IA |

## 6. Pacote da loja

- **Activar**: o vendedor escolhe **Experimentar 14 dias grátis** (uma vez) ou **Activar 30 dias**.
  - O pagamento sai do **saldo disponível** da carteira.
  - No livro-razão fica um lançamento `ai_plan` (−750 na loja, +750 na DUBANING) e uma entrada na auditoria.
- **Renovar**: soma 30 dias à data de fim.
- **Activação manual**: Admin → Atendimento → **Activar / prolongar pacote** (pagamento por transferência, cortesias). `0` dias desactiva o pacote.
- **Expiração**: quando o pacote expira a meio de uma conversa, a conversa passa automaticamente para o vendedor.

## 7. Privacidade

- As conversas são guardadas (`assistant_conversations`, até 200 mensagens cada) para o atendimento e a auditoria.
- Os visitantes são identificados por uma chave aleatória guardada no navegador. Um visitante não consegue ler as conversas de outro.
- O texto enviado à IA não inclui telefone, morada nem dados de pagamento. Inclui o primeiro nome do cliente com sessão e o resumo dos seus pedidos (número, estado, valor).
- Os Termos e a Política de Privacidade devem referir o fornecedor de IA usado.

## 8. API

Ver [API.md](API.md), secção "Assistente".
