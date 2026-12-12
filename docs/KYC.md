# DUBANING — Registo de lojas e verificação de identidade (KYC)

> Público: equipa de operações (quem analisa candidaturas) e equipa de desenvolvimento.
> Estado: fluxo completo em funcionamento. As verificações que dependem de serviços externos estão marcadas como **por integrar** e são feitas à mão até haver contrato.

## 1. Regra

Nenhuma conta abre loja sozinha. Toda a conta nova é de **cliente**. Para vender, a pessoa envia uma **candidatura**. A equipa DUBANING verifica a identidade e decide. A loja só é criada quando a candidatura é aprovada.

- `POST /stores` (criação directa) está desactivado e devolve `403 APPLICATION_REQUIRED`.
- "Quero vender" no registo apenas encaminha para a candidatura.
- O separador "A minha loja" só aparece a quem tem loja aprovada.

## 2. Percurso do candidato (Conta → Vender na DUBANING)

1. **Loja:** tipo (individual ou PME), nome, categoria, província, cidade, morada, telefone, descrição e logótipo.
2. **Identificação:** nome completo como no documento, tipo de documento (BI, passaporte ou DIRE), número, validade e NUIT. Para empresas pede também a denominação e o NUEL.
3. **Documentos** (fotografia ou PDF, até 8 MB):

   | Documento | Individual | Empresa / PME |
   |---|---|---|
   | Documento de identificação, frente | obrigatório | obrigatório |
   | Documento de identificação, verso | obrigatório (excepto passaporte) | obrigatório (excepto passaporte) |
   | Selfie a segurar o documento | obrigatório | obrigatório |
   | Cartão ou declaração do NUIT | opcional | obrigatório |
   | Certidão de registo comercial | — | obrigatório |
   | Alvará / licença | — | opcional |
   | Comprovativo de morada | opcional | opcional |

4. **Enviar:** confirma o telemóvel por SMS (se ainda não o fez) e aceita os termos.

Estados: **Rascunho** → **Em análise** → **Aprovada**, **Correcções pedidas** ou **Recusada**.

- Durante a análise, a candidatura fica bloqueada para edição.
- Com "Correcções pedidas", o candidato vê a nota da equipa e os documentos a reenviar.
- Depois de uma recusa, só pode candidatar-se de novo ao fim de `kycReapplyDays` dias (30 por omissão).
- Cada decisão chega por notificação na conta e por SMS.

## 3. Análise pela equipa (Admin → Candidaturas)

A ficha da candidatura mostra:
- a conta (telemóvel confirmado, data de criação);
- os dados da loja e a identificação;
- as verificações automáticas;
- os documentos, com pré-visualização.

**Verificações automáticas** (correm ao enviar; botão "Correr de novo"):

| Verificação | Como | Estado |
|---|---|---|
| Telemóvel confirmado por SMS | Conta DUBANING | Automático |
| Formato do número do documento | BI: 12 algarismos + letra | Automático |
| Validade do documento | Data indicada | Automático |
| Nome do documento igual ao da conta | Comparação de nomes | Automático |
| Formato do NUIT | 9 algarismos | Automático |
| Identidade não usada por outra conta | BI/NUIT noutras candidaturas | Automático |
| Nome da loja disponível | Lojas existentes | Automático |
| Documentos obrigatórios anexados | — | Automático |
| NUIT na Autoridade Tributária | Sem API pública | **Por integrar**: confirmar com o cartão anexado |
| Registo comercial (NUEL) | Sem API da Conservatória | **Por integrar**: confirmar com a certidão |
| Autenticidade do documento + selfie | Fornecedor de KYC | **Por integrar**: comparar à mão |
| Listas de sanções / PEP | Fornecedor de KYC ou listas ONU/UE | **Por integrar** |

**Decisões:**
- **Aprovar:** cria a loja já verificada, passa a conta a vendedor e avisa o candidato.
- **Pedir correcções:** envia uma nota obrigatória e, opcionalmente, a lista de documentos a reenviar.
- **Recusar:** envia o motivo obrigatório.

**Lista de controlo para quem analisa:**
1. A foto do documento é legível, não está cortada nem editada.
2. A selfie mostra a mesma pessoa do documento.
3. O nome, o número e a validade coincidem com o que foi escrito.
4. No caso de empresas, a certidão é recente e a denominação coincide.
5. Nenhuma verificação está em "Falhou". Se estiver, só aprove se tiver uma explicação.

Abrir uma candidatura ou um documento fica registado em **Auditoria**.

## 4. Segurança dos documentos

- Ficam **fora da pasta pública**, em `KYC_DIR` (por omissão `public/uploads/.private/kyc`, no mesmo volume persistente). Qualquer pedido directo a `/uploads/.private/…` recebe 404.
- São **cifrados** com AES-256-GCM usando `KYC_FILES_KEY` (64 caracteres hexadecimais). Em produção, sem chave, os envios são recusados.
- Só o próprio candidato e os administradores os abrem, através da API e com sessão iniciada. A resposta leva `Cache-Control: private, no-store`.
- O tipo real do ficheiro é verificado pelos primeiros bytes (JPG, PNG, WebP ou PDF).
- **Atenção:** se `KYC_FILES_KEY` se perder, os documentos já guardados deixam de abrir. Guarde a chave no gestor de segredos e nunca no git.

Para gerar uma chave:
```
openssl rand -hex 32
```

## 5. Modos

| Modo | Quando | Verificação de identidade |
|---|---|---|
| `simulated` | Desenvolvimento e servidor de testes (`APP_STAGE=staging`) | Aprovada automaticamente; números de documento terminados em **X** simulam recusa |
| `manual` | Produção sem fornecedor | "Por integrar": a equipa verifica à mão |
| `live` | `KYC_PROVIDER` definido | Ponto de integração em `verifyIdentity()` de `backend/services/kyc.js` |

## 6. O que falta para ser automático

1. **Fornecedor de verificação de identidade** com cobertura de Moçambique (por exemplo Smile ID, Sumsub ou Onfido). Confirmar com cada um se lê o BI moçambicano e quanto custa por verificação.
   Configuração: `KYC_PROVIDER`, `KYC_PROVIDER_URL` e `KYC_PROVIDER_KEY`. Depois implementar o envio de `id_front`, `id_back` e `selfie` em `verifyIdentity()` e receber o resultado por webhook.
2. **NUIT:** a AT não tem API pública. Pedir acesso institucional, ou manter a verificação pelo documento anexado.
3. **Registo comercial:** consulta na Conservatória do Registo das Entidades Legais. Hoje é feita pela certidão anexada.
4. **Proteção de dados:** definir na política de privacidade por quanto tempo os documentos são guardados e como se apagam a pedido.
5. **Lojas antigas:** as lojas criadas antes deste fluxo não têm candidatura. Pedir-lhes os documentos antes do primeiro levantamento, ou marcá-las como verificadas à mão em Admin → Lojas.

## 7. API

| Rota | Quem | Função |
|---|---|---|
| `GET /seller-application` | Utilizador | Candidatura actual, requisitos e modo |
| `PUT /seller-application` | Utilizador | Guardar rascunho (cria se não existir) |
| `POST /seller-application/documents/:key` | Utilizador | Anexar documento (multipart `file`) |
| `GET /seller-application/documents/:key` | Utilizador | Ver o próprio documento |
| `DELETE /seller-application/documents/:key` | Utilizador | Remover documento |
| `POST /seller-application/submit` | Utilizador | Enviar (`acceptTerms: true`) |
| `GET /admin/seller-applications?status=` | Admin | Lista e contagens |
| `GET /admin/seller-applications/:id` | Admin | Ficha completa |
| `GET /admin/seller-applications/:id/documents/:key` | Admin | Ver documento |
| `POST /admin/seller-applications/:id/checks` | Admin | Correr as verificações de novo |
| `POST /admin/seller-applications/:id/approve` | Admin | Aprovar e criar a loja |
| `POST /admin/seller-applications/:id/request-changes` | Admin | `{ note, docs[] }` |
| `POST /admin/seller-applications/:id/reject` | Admin | `{ note }` |

Definições (Admin → Definições → Vendedores): `sellerApplicationsOpen` (aceitar candidaturas) e `kycReapplyDays`.
