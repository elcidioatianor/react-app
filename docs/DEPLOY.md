# DUBANING — Deploy do servidor de testes (Railway)

Endereço da equipa: **https://dubaning.zbizplus.online**

O alojamento partilhado HostGator só corre PHP (confirmado no servidor: não há Node.js nem Passenger). Por isso a app corre no **Railway**, numa imagem Docker, e o subdomínio do HostGator aponta para lá por DNS.

```
Dockerfile
  ├─ estágio 1: vite build do frontend
  ├─ estágio 2: npm ci --omit=dev do backend
  └─ imagem final: node server  →  API + site (FRONTEND_DIST) no mesmo processo
Railway: serviço "dubaning" (esta imagem) + serviço "MySQL" + volume /app/public/uploads
```

Ficheiros: [`Dockerfile`](../Dockerfile), [`.dockerignore`](../.dockerignore), [`railway.json`](../railway.json) (build por Dockerfile, healthcheck em `/content/settings`).

---

## 1. Configuração inicial (uma vez)

```bash
npx @railway/cli login                     # abre o browser
npx @railway/cli init -n dubaning          # cria o projecto
npx @railway/cli add -d mysql              # base de dados MySQL
npx @railway/cli add -s dubaning           # serviço da app
npx @railway/cli volume add -m /app/public/uploads   # fotos persistentes (no serviço dubaning)
```

### Variáveis do serviço `dubaning`

| Variável | Valor |
|---|---|
| `MYSQL_URL` | `${{MySQL.MYSQL_URL}}` (referência ao serviço MySQL) |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | valores longos e aleatórios (`openssl rand -hex 48`) |
| `CLIENT_ORIGIN` | `https://dubaning.zbizplus.online,https://<domínio>.up.railway.app` |
| `APP_STAGE` | `staging` |
| `GOOGLE_CLIENT_ID` | o mesmo do `backend/.env` |
| `SMS_PROVIDER`, `HTTPSMS_KEY`, `HTTPSMS_FROM` | os mesmos do `backend/.env` |
| `SMS_DEV_ALLOWLIST` | números da equipa que podem receber SMS reais |
| `RUN_SEEDS` | `true` só no primeiro arranque (dados demo); depois apagar |

`NODE_ENV`, `PORT` e `FRONTEND_DIST` já vêm do Dockerfile (o Railway define o `PORT`).

### Domínio
1. `npx @railway/cli domain` gera um `*.up.railway.app` (para testar logo).
2. `npx @railway/cli domain dubaning.zbizplus.online` mostra o **CNAME** e, às vezes, um **TXT** de verificação.
3. cPanel → **Domínios**: remover o subdomínio `dubaning` (deixa de apontar para o HostGator).
4. cPanel → **Editor de zona DNS** → `zbizplus.online`: adicionar o CNAME `dubaning` → valor dado pelo Railway (e o TXT, se pedido).
5. O Railway emite o certificado HTTPS sozinho depois de o DNS propagar (minutos a 1 hora).

### Google
Google Cloud → Google Auth Platform → Clientes → cliente Web → **Origens JavaScript autorizadas**: `https://dubaning.zbizplus.online` e o domínio `*.up.railway.app`.

---

## 2. Deploy

```bash
npx @railway/cli up --service dubaning      # envia o código local, o Railway constrói a imagem e publica
npx @railway/cli logs --service dubaning    # ver o arranque
```

Na primeira vez a app cria as tabelas (`sync`) e, com `RUN_SEEDS=true`, carrega os dados demo: as contas do [README](../README.md#contas-de-demonstração), senha `Dubaning@2025`.

Alternativa: ligar o repositório GitHub ao serviço no painel do Railway; cada `git push` para `main` faz deploy.

---

## 3. Modo de testes (`APP_STAGE=staging`)

A app corre com `NODE_ENV=production` (cookies seguros, sem detalhes de erro) mas:
- **SMS:** só os números em `SMS_DEV_ALLOWLIST` recebem SMS reais. Os números das contas demo são fictícios, mas podem pertencer a pessoas reais.
- **Recuperação de senha:** quando o SMS é simulado, o código aparece no ecrã.

Para abrir ao público: apagar `APP_STAGE` e `RUN_SEEDS`.

---

## 4. Problemas comuns

| Sintoma | Causa / solução |
|---|---|
| Healthcheck falha no deploy | Ver `railway logs`: quase sempre falta `MYSQL_URL` ou os `JWT_*` |
| Fotos desaparecem após deploy | Falta o volume em `/app/public/uploads` |
| Login com Google: "origin not allowed" | Falta a origem no Google Cloud (secção 1) |
| `dubaning.zbizplus.online` ainda mostra o HostGator | O subdomínio do cPanel não foi removido, ou o DNS ainda está a propagar |
| Sessão cai ao recarregar | `CLIENT_ORIGIN` não inclui o domínio usado no browser |

## 5. Outros servidores
A mesma imagem corre em qualquer VPS com Docker:
`docker build -t dubaning . && docker run -p 3001:3001 --env-file backend/.env -e MYSQL_URL=... dubaning`.

O `deploy.py` (FTPS para HostGator com Passenger) fica no repositório para planos HostGator que tenham "Setup Node.js App"; o plano actual não tem.
