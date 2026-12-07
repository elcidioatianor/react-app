#!/usr/bin/env python3
"""
Deploy — DUBANING (Node.js + React) → HostGator (cPanel "Setup Node.js App" / Passenger)

Adaptado do deploy do ZBIZ+: envia por FTPS (ou SFTP) um pacote .tar.gz para a área de staging
da conta FTP e chama um script PHP temporário (protegido por token e auto-apagado) que o extrai
na pasta da aplicação Node, escreve o .env e reinicia o Passenger (tmp/restart.txt).

Layout remoto (REMOTE_APP_BASE, ex.: /home2/fil59537/dubaning_app):
    app.js, server, server.js, controllers/, routes/, ...   ← backend/
    frontend_dist/                                          ← frontend/dist (vite build)
    node_modules/                                           ← npm ci --omit=dev (feito localmente)
    public/uploads/                                         ← fotos (nunca sobrescritas)
    .env                                                    ← gerado a partir do perfil (APP__*)
    tmp/restart.txt                                         ← reinício do Passenger

Uso:
    python3 deploy.py --init            # Cria o perfil .deploy.hostgator.dubaning.env (segredos gerados)
    python3 deploy.py --status          # O que mudou desde o último deploy
    python3 deploy.py --full --yes      # 1.º deploy: build + tudo + node_modules + .env + reinício
    python3 deploy.py                   # Build + só ficheiros alterados + reinício
    python3 deploy.py --no-build        # Igual, sem correr o vite build
    python3 deploy.py --deps            # Reenviar node_modules (após mudar package.json)
    python3 deploy.py --env             # Reescrever o .env remoto a partir do perfil + reinício
    python3 deploy.py --restart         # Só reiniciar a aplicação
    python3 deploy.py --check           # Verificar se o site e a API respondem
    python3 deploy.py --seed            # Correr os seeds demo NESTE PC contra a BD remota (Remote MySQL)
    python3 deploy.py --dry             # Simular (mostra o que seria enviado)
    python3 deploy.py --clear-cache     # Esquecer o estado local (o próximo deploy envia tudo)
    python3 deploy.py --target outro    # Usa .deploy.hostgator.outro.env

Passos únicos no cPanel e explicação completa: docs/DEPLOY.md
"""

import base64
import fnmatch
import ftplib
import hashlib
import io
import json
import os
import secrets
import shutil
import ssl
import subprocess
import sys
import tarfile
import tempfile
import time
from datetime import datetime
from urllib.parse import urlencode, urlparse

LOCAL_BASE = os.path.dirname(os.path.abspath(__file__))
BACKEND_DIR = os.path.join(LOCAL_BASE, "backend")
FRONTEND_DIR = os.path.join(LOCAL_BASE, "frontend")
FRONTEND_DIST = os.path.join(FRONTEND_DIR, "dist")
REMOTE_DIST_DIR = "frontend_dist"


def _arg_value(name: str, default: str = "") -> str:
    argv = sys.argv[1:]
    for i, a in enumerate(argv):
        if a.startswith(f"--{name}="):
            return a.split("=", 1)[1].strip()
        if a == f"--{name}" and i + 1 < len(argv):
            return argv[i + 1].strip()
    return default


TARGET = _arg_value("target", "dubaning")
ENV_FILE = os.path.join(LOCAL_BASE, f".deploy.hostgator.{TARGET}.env")
CACHE_FILE = os.path.join(LOCAL_BASE, f".deploy-cache.{TARGET}.json")
LOG_FILE = os.path.join(LOCAL_BASE, f".deploy-log.{TARGET}.txt")


def _load_env_file(filepath: str) -> dict:
    data = {}
    if not os.path.isfile(filepath):
        return data
    with open(filepath, "r", encoding="utf-8") as f:
        for raw in f:
            line = raw.strip()
            if not line or line.startswith("#") or "=" not in line:
                continue
            key, val = line.split("=", 1)
            val = val.strip()
            if len(val) >= 2 and val[0] == val[-1] and val[0] in "\"'":
                val = val[1:-1]
            data[key.strip()] = val
    return data


PROFILE = _load_env_file(ENV_FILE)


def cfg(key: str, default: str = "") -> str:
    return os.environ.get(key, PROFILE.get(key, default))


# ─── CONFIGURAÇÃO (vem do perfil) ────────────────────────────
DEPLOY_PROTOCOL = cfg("DEPLOY_PROTOCOL", "ftps").lower()
FTP_HOST = cfg("FTP_HOST")
FTP_PORT = int(cfg("FTP_PORT", "21"))
FTP_USER = cfg("FTP_USER")
FTP_PASSWORD = cfg("FTP_PASSWORD")
SFTP_HOST = cfg("SFTP_HOST")
SFTP_PORT = int(cfg("SFTP_PORT", "2222"))
SFTP_USER = cfg("SFTP_USER")
SFTP_KEY = cfg("SFTP_KEY", os.path.expanduser("~/.ssh/id_rsa"))
# Pasta (absoluta no servidor) onde o FTP está "preso" e o URL público que lhe corresponde
STAGE_DIR = cfg("STAGE_DIR").rstrip("/")
STAGE_URL = cfg("STAGE_URL").rstrip("/")
REMOTE_APP_BASE = cfg("REMOTE_APP_BASE").rstrip("/")
SITE_URL = cfg("SITE_URL", "https://dubaning.zbizplus.online").rstrip("/")
CURL_RESOLVE_IP = cfg("CURL_RESOLVE_IP")

# Pastas remotas que pertencem a outros projectos e nunca podem ser o destino
FORBIDDEN_REMOTE = [
    "/home1/fili7297/lifechurchmz.com",
    "/home2/fil59537/zbiz_plus",
    "/home2/fil59537/zbizplus.online",
    "/home2/fil59537/public_html",
]

# ─── O QUE VAI NO PACOTE ─────────────────────────────────────
BACKEND_SKIP_ROOT = {
    "node_modules", ".env", ".env.local", ".env.production", "database.sqlite",
    "create_db.js", "create_user.js", ".gitignore",
}
BACKEND_SKIP_PREFIXES = ("public/uploads",)
SKIP_SEGMENTS = {"__pycache__", ".DS_Store", "Thumbs.db", ".git", "node_modules"}
SKIP_GLOBS = ("*.log", "*.swp", "*.swo", "*.map", ".deploy*")


class C:
    RESET = "\033[0m"; BOLD = "\033[1m"; GREEN = "\033[92m"; YELLOW = "\033[93m"
    RED = "\033[91m"; BLUE = "\033[94m"; GOLD = "\033[33m"; DIM = "\033[2m"


def ok(m):    print(f"  {C.GREEN}✓{C.RESET}  {m}")
def err(m):   print(f"  {C.RED}✗{C.RESET}  {m}")
def info(m):  print(f"  {C.BLUE}→{C.RESET}  {m}")
def warn(m):  print(f"  {C.YELLOW}⚠{C.RESET}  {m}")
def title(m): print(f"\n{C.BOLD}{C.GOLD}{m}{C.RESET}")


def fail(m: str):
    err(m)
    sys.exit(1)


# ─── VALIDAÇÕES ──────────────────────────────────────────────
def assert_config():
    if not PROFILE:
        fail(f"Perfil não encontrado: {ENV_FILE}\n     Corra primeiro: python3 deploy.py --init")
    missing = [k for k in ("STAGE_DIR", "STAGE_URL", "REMOTE_APP_BASE", "SITE_URL") if not cfg(k)]
    if DEPLOY_PROTOCOL == "ftps":
        missing += [k for k in ("FTP_HOST", "FTP_USER", "FTP_PASSWORD") if not cfg(k)]
    else:
        missing += [k for k in ("SFTP_HOST", "SFTP_USER") if not cfg(k)]
    if missing:
        fail(f"Faltam no perfil {os.path.basename(ENV_FILE)}: {', '.join(missing)}")
    norm = os.path.normpath(REMOTE_APP_BASE)
    if not norm.startswith("/home") or len(norm.split("/")) < 4:
        fail(f"REMOTE_APP_BASE inválido: {norm}")
    for bad in FORBIDDEN_REMOTE:
        if norm == bad or norm.startswith(bad + "/"):
            fail(f"Bloqueado por segurança: REMOTE_APP_BASE={norm} está dentro de {bad}")


def app_env() -> dict:
    """Variáveis APP__X=valor do perfil → X=valor no .env remoto."""
    return {k[5:]: v for k, v in PROFILE.items() if k.startswith("APP__")}


def assert_app_env():
    env = app_env()
    required = ["NODE_ENV", "PORT", "DB_HOST", "DB_USERNAME", "DB_PASSWORD", "PROD_DATABASE",
                "DB_DIALECT", "JWT_SECRET", "JWT_REFRESH_SECRET", "CLIENT_ORIGIN", "FRONTEND_DIST"]
    missing = [k for k in required if not env.get(k)]
    placeholders = [k for k, v in env.items() if "PREENCHER" in v]
    if missing or placeholders:
        fail("Complete o .env da aplicação no perfil (variáveis APP__*): "
             + ", ".join(sorted(set(missing + placeholders))))


# ─── FICHEIROS ───────────────────────────────────────────────
def _skip(rel: str) -> bool:
    parts = rel.split("/")
    if parts[0] in BACKEND_SKIP_ROOT:
        return True
    if any(rel == p or rel.startswith(p + "/") for p in BACKEND_SKIP_PREFIXES):
        return True
    for seg in parts:
        if seg in SKIP_SEGMENTS or any(fnmatch.fnmatch(seg, g) for g in SKIP_GLOBS):
            return True
    return False


def collect_files() -> dict:
    """{caminho remoto relativo: caminho local absoluto}"""
    files = {}
    for root, dirs, names in os.walk(BACKEND_DIR):
        rel_root = os.path.relpath(root, BACKEND_DIR).replace("\\", "/")
        rel_root = "" if rel_root == "." else rel_root
        dirs[:] = [d for d in dirs if not _skip(f"{rel_root}/{d}".lstrip("/"))]
        for n in names:
            rel = f"{rel_root}/{n}".lstrip("/")
            if not _skip(rel):
                files[rel] = os.path.join(root, n)
    if os.path.isdir(FRONTEND_DIST):
        for root, _dirs, names in os.walk(FRONTEND_DIST):
            for n in names:
                if n.endswith(".map"):
                    continue
                abs_path = os.path.join(root, n)
                rel = os.path.relpath(abs_path, FRONTEND_DIST).replace("\\", "/")
                files[f"{REMOTE_DIST_DIR}/{rel}"] = abs_path
    return files


def file_hash(path: str) -> str:
    h = hashlib.md5()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def load_cache() -> dict:
    try:
        with open(CACHE_FILE, "r", encoding="utf-8") as f:
            return json.load(f)
    except (OSError, json.JSONDecodeError):
        return {}


def save_cache(cache: dict):
    with open(CACHE_FILE, "w", encoding="utf-8") as f:
        json.dump(cache, f, indent=2, sort_keys=True)


def deps_hash() -> str:
    h = hashlib.md5()
    for name in ("package.json", "package-lock.json"):
        p = os.path.join(BACKEND_DIR, name)
        if os.path.isfile(p):
            with open(p, "rb") as f:
                h.update(f.read())
    return h.hexdigest()


def log_deploy(note: str, files: list):
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(f"\n[{datetime.now():%Y-%m-%d %H:%M:%S}] {note}: {len(files)} ficheiro(s)\n")
        for x in files[:60]:
            f.write(f"  {x}\n")
        if len(files) > 60:
            f.write(f"  ... e mais {len(files) - 60}\n")


def fmt_size(n: int) -> str:
    return f"{n}B" if n < 1024 else f"{n/1024:.1f}KB" if n < 1048576 else f"{n/1048576:.1f}MB"


# ─── BUILD ───────────────────────────────────────────────────
def build_frontend():
    title("A compilar o frontend (vite build)")
    env = {**os.environ, "NODE_ENV": "production"}
    env.pop("VITE_API_URL", None)  # mesma origem: a API é servida pelo mesmo domínio
    res = subprocess.run(["npx", "vite", "build"], cwd=FRONTEND_DIR, env=env)
    if res.returncode != 0:
        fail("vite build falhou")
    ok("frontend/dist pronto")


def build_node_modules(dest: str) -> str:
    """Instala as dependências de produção numa cópia limpa (sem shell no servidor não há npm)."""
    title("A preparar node_modules de produção (npm ci --omit=dev)")
    for name in ("package.json", "package-lock.json"):
        shutil.copy2(os.path.join(BACKEND_DIR, name), os.path.join(dest, name))
    # --ignore-scripts: nenhuma dependência usada precisa de compilação (sqlite3 só serve em dev)
    res = subprocess.run(
        ["npm", "ci", "--omit=dev", "--ignore-scripts", "--no-audit", "--no-fund"],
        cwd=dest, capture_output=True, text=True,
    )
    if res.returncode != 0:
        fail(f"npm ci falhou:\n{res.stderr[-1500:]}")
    ok("node_modules pronto")
    return os.path.join(dest, "node_modules")


def make_tarball(out_path: str, entries: dict, extra_dirs: dict | None = None):
    with tarfile.open(out_path, "w:gz", format=tarfile.GNU_FORMAT) as tar:
        for rel, abs_path in sorted(entries.items()):
            tar.add(abs_path, arcname=rel, recursive=False)
        for arc_root, abs_dir in (extra_dirs or {}).items():
            tar.add(abs_dir, arcname=arc_root)


# ─── TRANSPORTE ──────────────────────────────────────────────
class _ReusableFTP_TLS(ftplib.FTP_TLS):
    """Pure-FTPd exige reutilização da sessão TLS no canal de dados."""

    def ntransfercmd(self, cmd, rest=None):
        conn, size = ftplib.FTP.ntransfercmd(self, cmd, rest)
        if self._prot_p:
            conn = self.context.wrap_socket(conn, server_hostname=self.host,
                                            session=getattr(self.sock, "session", None))
        return conn, size


class FTPSClient:
    def connect(self):
        ctx = ssl.create_default_context()
        ctx.check_hostname = False
        ctx.verify_mode = ssl.CERT_NONE
        self.ftp = _ReusableFTP_TLS(context=ctx)
        self.ftp.connect(FTP_HOST, FTP_PORT, timeout=60)
        self.ftp.login(FTP_USER, FTP_PASSWORD)
        self.ftp.prot_p()
        self.ftp.set_pasv(True)

    def _rel(self, remote_abs: str) -> str:
        norm = os.path.normpath(remote_abs)
        if not norm.startswith(STAGE_DIR + "/"):
            raise RuntimeError(f"Fora da pasta FTP ({STAGE_DIR}): {norm}")
        return norm[len(STAGE_DIR) + 1:]

    def put_bytes(self, remote_abs: str, data: bytes):
        self._put(remote_abs, io.BytesIO(data))

    def put_file(self, remote_abs: str, local: str, progress: bool = True):
        size = os.path.getsize(local)
        sent = [0]

        def cb(chunk):
            sent[0] += len(chunk)
            if progress:
                print(f"\r     {fmt_size(sent[0])} / {fmt_size(size)}", end="", flush=True)

        with open(local, "rb") as f:
            self._put(remote_abs, f, cb)
        if progress:
            print()

    def _put(self, remote_abs: str, fh, cb=None):
        rel = self._rel(remote_abs)
        self.ftp.cwd("/")
        for part in os.path.dirname(rel).split("/"):
            if not part:
                continue
            try:
                self.ftp.cwd(part)
            except ftplib.error_perm:
                self.ftp.mkd(part)
                self.ftp.cwd(part)
        self.ftp.storbinary(f"STOR {os.path.basename(rel)}", fh, blocksize=65536, callback=cb)
        self.ftp.cwd("/")

    def delete(self, remote_abs: str):
        try:
            self.ftp.delete(self._rel(remote_abs))
        except Exception:
            pass

    def quit(self):
        try:
            self.ftp.quit()
        except Exception:
            pass


class SFTPClient:
    def connect(self):
        self._batch("pwd\n")

    def _batch(self, cmds: str):
        res = subprocess.run(
            ["sftp", "-o", "BatchMode=yes", "-o", "StrictHostKeyChecking=accept-new",
             "-P", str(SFTP_PORT), "-i", SFTP_KEY, "-b", "-", f"{SFTP_USER}@{SFTP_HOST}"],
            input=cmds, text=True, capture_output=True,
        )
        if res.returncode != 0:
            raise RuntimeError(res.stderr.strip() or "Erro SFTP")

    def put_bytes(self, remote_abs: str, data: bytes):
        with tempfile.NamedTemporaryFile(delete=False) as tf:
            tf.write(data)
        try:
            self.put_file(remote_abs, tf.name, progress=False)
        finally:
            os.unlink(tf.name)

    def put_file(self, remote_abs: str, local: str, progress: bool = True):
        self._batch(f'-mkdir "{os.path.dirname(remote_abs)}"\nput "{local}" "{remote_abs}"\n')

    def delete(self, remote_abs: str):
        try:
            self._batch(f'-rm "{remote_abs}"\n')
        except Exception:
            pass

    def quit(self):
        pass


def transfer_client():
    return FTPSClient() if DEPLOY_PROTOCOL == "ftps" else SFTPClient()


# ─── AGENTE PHP REMOTO ───────────────────────────────────────
STAGE_SUBDIR = "__dubaning_stage"
STAGE_HTACCESS = """# Pacotes temporários do deploy DUBANING: nunca servir por HTTP
<IfModule mod_authz_core.c>
    Require all denied
</IfModule>
<IfModule !mod_authz_core.c>
    Deny from all
</IfModule>
"""


def agent_php(token: str) -> str:
    """Extrai pacotes, apaga ficheiros removidos, escreve .env e reinicia. Só actua dentro de app_base."""
    return r"""<?php
declare(strict_types=1);
header('Content-Type: application/json; charset=UTF-8');
header('Cache-Control: no-store');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || !hash_equals('__TOKEN__', $_SERVER['HTTP_X_SETUP_TOKEN'] ?? '')) {
    http_response_code(403);
    echo json_encode(['ok' => false, 'error' => 'Acesso negado']);
    exit;
}
register_shutdown_function(static function (): void { @unlink(__FILE__); });
@set_time_limit(600);
@ini_set('memory_limit', '512M');

$cfg = json_decode((string) base64_decode((string) ($_POST['payload_b64'] ?? ''), true), true);
if (!is_array($cfg)) { http_response_code(400); echo json_encode(['ok' => false, 'error' => 'Payload inválido']); exit; }

$app = rtrim((string) ($cfg['app_base'] ?? ''), '/');
$stage = rtrim((string) ($cfg['stage_dir'] ?? ''), '/');
$steps = [];

// Só caminhos relativos e dentro da aplicação
$inside = static function (string $rel) use ($app): string {
    $rel = ltrim(str_replace('\\', '/', $rel), '/');
    if ($rel === '' || preg_match('#(^|/)\.\.(/|$)#', $rel)) throw new RuntimeException('Caminho inválido: ' . $rel);
    return $app . '/' . $rel;
};
$rrmdir = static function (string $dir) use (&$rrmdir): void {
    if (!is_dir($dir) || is_link($dir)) { @unlink($dir); return; }
    foreach (scandir($dir) ?: [] as $f) { if ($f !== '.' && $f !== '..') $rrmdir($dir . '/' . $f); }
    @rmdir($dir);
};

try {
    if (!preg_match('#^/home[0-9]*/[^/]+/[^/]+#', $app)) throw new RuntimeException('app_base inválido');
    if (!is_dir($app) && !@mkdir($app, 0755, true)) throw new RuntimeException('Não foi possível criar ' . $app);

    // Validar todos os caminhos antes de mexer em qualquer ficheiro
    $toDelete = array_map(static fn($rel) => $inside((string) $rel), (array) ($cfg['delete'] ?? []));
    $toWipe = array_map(static fn($rel) => $inside((string) $rel), (array) ($cfg['wipe'] ?? []));
    foreach ($toWipe as $i => $p) { $rrmdir($p); $steps[] = 'wipe:' . $cfg['wipe'][$i]; }

    foreach ((array) ($cfg['packages'] ?? []) as $pkg) {
        $pkg = basename((string) $pkg);
        $tgz = $stage . '/' . $pkg;
        if (!is_file($tgz)) throw new RuntimeException('Pacote não encontrado: ' . $pkg);
        $tar = preg_replace('/\.gz$/', '', $tgz);
        if (is_file($tar)) @unlink($tar);
        try {
            $phar = new PharData($tgz);
            $phar->decompress();
            unset($phar);
            (new PharData($tar))->extractTo($app, null, true);
        } finally {
            @unlink($tgz);
            @unlink($tar);
        }
        $steps[] = 'extract:' . $pkg;
    }

    $removed = 0;
    foreach ($toDelete as $p) {
        if (is_file($p) && @unlink($p)) $removed++;
    }
    if ($removed) $steps[] = 'deleted:' . $removed;

    foreach ((array) ($cfg['ensure_dirs'] ?? []) as $rel) {
        $p = $inside((string) $rel);
        if (!is_dir($p)) @mkdir($p, 0755, true);
    }

    if (isset($cfg['env']) && is_string($cfg['env'])) {
        $envPath = $app . '/.env';
        if (file_put_contents($envPath, $cfg['env']) === false) throw new RuntimeException('Falha ao escrever .env');
        @chmod($envPath, 0600);
        $steps[] = 'env';
    }

    if (!empty($cfg['restart'])) {
        @mkdir($app . '/tmp', 0755, true);
        touch($app . '/tmp/restart.txt');
        $steps[] = 'restart';
    }

    echo json_encode(['ok' => true, 'steps' => $steps, 'env_exists' => is_file($app . '/.env'),
        'node_modules' => is_dir($app . '/node_modules')]);
} catch (Throwable $e) {
    http_response_code(500);
    echo json_encode(['ok' => false, 'steps' => $steps, 'error' => $e->getMessage()]);
}
""".replace("__TOKEN__", token)


def _curl(args: list, timeout: int = 60, stdin: str | None = None) -> subprocess.CompletedProcess:
    """curl com --resolve opcional (DNS ainda não propagado) para os hosts do site e do staging."""
    extra = []
    if CURL_RESOLVE_IP:
        for url in {SITE_URL, STAGE_URL}:
            host = urlparse(url).hostname
            if host:
                extra += ["--resolve", f"{host}:443:{CURL_RESOLVE_IP}"]
    return subprocess.run(
        ["curl", "-sS", "-m", str(timeout), "-A", "Mozilla/5.0 (DUBANING deploy)", *extra, *args],
        input=stdin, capture_output=True, text=True,
    )


def run_remote(client, payload: dict, packages: list | tuple = ()) -> dict:
    """Envia os pacotes + agente PHP e executa-o uma vez."""
    token = secrets.token_hex(24)
    script = f"__dubaning_{secrets.token_hex(8)}.php"
    stage_pkg_dir = f"{STAGE_DIR}/{STAGE_SUBDIR}"
    uploaded = []
    try:
        client.put_bytes(f"{stage_pkg_dir}/.htaccess", STAGE_HTACCESS.encode())
        for local, name in packages:
            info(f"A enviar {name} ({fmt_size(os.path.getsize(local))})")
            client.put_file(f"{stage_pkg_dir}/{name}", local)
            uploaded.append(f"{stage_pkg_dir}/{name}")
        client.put_bytes(f"{STAGE_DIR}/{script}", agent_php(token).encode())
        uploaded.append(f"{STAGE_DIR}/{script}")

        body = urlencode({"payload_b64": base64.b64encode(json.dumps({
            **payload,
            "app_base": REMOTE_APP_BASE,
            "stage_dir": stage_pkg_dir,
            "packages": [name for _, name in packages],
        }).encode()).decode()})
        res = _curl(["-X", "POST", "-H", f"X-Setup-Token: {token}", "--data-binary", "@-",
                     f"{STAGE_URL}/{script}"], timeout=600, stdin=body)
        if res.returncode != 0:
            raise RuntimeError(f"Falha ao chamar o agente remoto: {res.stderr.strip()}")
        try:
            data = json.loads(res.stdout)
        except json.JSONDecodeError:
            raise RuntimeError(f"Resposta inesperada do servidor:\n{res.stdout[:600]}")
        if not data.get("ok"):
            raise RuntimeError(f"Erro remoto: {data.get('error')} (passos: {data.get('steps')})")
        return data
    finally:
        for p in uploaded:  # o agente apaga-se e apaga os pacotes; isto é a rede de segurança
            client.delete(p)


# ─── ACÇÕES ──────────────────────────────────────────────────
def render_env() -> str:
    lines = [f"# Gerado por deploy.py ({TARGET}) em {datetime.now():%Y-%m-%d %H:%M}. Editar no perfil local, não aqui."]
    lines += [f"{k}={v}" for k, v in app_env().items()]
    return "\n".join(lines) + "\n"


def deploy(full=False, deps=False, write_env=False, do_build=True, dry=False, auto_yes=False):
    assert_config()
    if write_env or full:
        assert_app_env()
    if do_build and not dry:
        build_frontend()
    if not os.path.isfile(os.path.join(FRONTEND_DIST, "index.html")):
        fail("frontend/dist não existe — corra sem --no-build")

    cache = {} if full else load_cache()
    files = collect_files()
    hashes = {rel: file_hash(p) for rel, p in files.items()}
    changed = sorted(rel for rel, h in hashes.items() if cache.get(rel) != h)
    removed = sorted(rel for rel in cache if not rel.startswith("__") and rel not in files)
    need_deps = full or deps or cache.get("__deps__") != deps_hash()
    send_env = write_env or full

    title(f"{'[SIMULAÇÃO] ' if dry else ''}Deploy DUBANING → {SITE_URL}")
    info(f"Aplicação remota: {REMOTE_APP_BASE}")
    info(f"Alterados: {len(changed)}  ·  Removidos: {len(removed)}  ·  "
         f"node_modules: {'sim' if need_deps else 'não'}  ·  .env: {'sim' if send_env else 'não'}")
    for rel in changed[:25]:
        print(f"     {C.DIM}{rel}{C.RESET}")
    if len(changed) > 25:
        print(f"     {C.DIM}... e mais {len(changed) - 25}{C.RESET}")

    if not changed and not removed and not need_deps and not send_env:
        ok("Nada para enviar.")
        return
    if dry:
        return
    if not auto_yes and input("\n  Continuar? [s/N] ").strip().lower() not in ("s", "sim", "y", "yes"):
        warn("Cancelado.")
        return

    with tempfile.TemporaryDirectory(prefix="dubaning-deploy-") as tmp:
        packages = []
        if changed:
            app_tgz = os.path.join(tmp, f"app_{secrets.token_hex(6)}.tar.gz")
            make_tarball(app_tgz, {rel: files[rel] for rel in changed})
            packages.append((app_tgz, os.path.basename(app_tgz)))
        if need_deps:
            nm_dir = build_node_modules(tmp)
            dep_tgz = os.path.join(tmp, f"deps_{secrets.token_hex(6)}.tar.gz")
            info("A empacotar node_modules…")
            make_tarball(dep_tgz, {}, {"node_modules": nm_dir})
            packages.append((dep_tgz, os.path.basename(dep_tgz)))

        payload = {
            "wipe": ["node_modules"] if need_deps else [],
            "delete": removed,
            "ensure_dirs": ["public/uploads/products", "public/uploads/stores", "public/uploads/avatars", "tmp"],
            "restart": True,
        }
        if send_env:
            payload["env"] = render_env()

        title("A enviar")
        client = transfer_client()
        try:
            client.connect()
            result = run_remote(client, payload, packages)
        except Exception as e:
            fail(str(e))
        finally:
            client.quit()

    ok(f"Servidor: {', '.join(result.get('steps', []))}")
    if not result.get("env_exists"):
        warn("Ainda não existe .env no servidor — corra: python3 deploy.py --env")

    for rel in changed:
        cache[rel] = hashes[rel]
    for rel in removed:
        cache.pop(rel, None)
    if need_deps:
        cache["__deps__"] = deps_hash()
    save_cache(cache)
    log_deploy("full" if full else "delta", changed)
    check_site()


def remote_only(payload: dict, label: str) -> dict:
    assert_config()
    title(label)
    client = transfer_client()
    try:
        client.connect()
        result = run_remote(client, payload)
    except Exception as e:
        fail(str(e))
    finally:
        client.quit()
    ok(f"Servidor: {', '.join(result.get('steps', [])) or 'ok'}")
    return result


def check_site():
    title(f"A verificar {SITE_URL}")
    time.sleep(3)  # o Passenger arranca a app no primeiro pedido
    api = _curl(["-o", "/dev/null", "-w", "%{http_code}", "-H", "Accept: application/json",
                 f"{SITE_URL}/content/settings"], timeout=90)
    page = _curl(["-H", "Accept: text/html", f"{SITE_URL}/"], timeout=60)
    code = api.stdout.strip()
    (ok if code == "200" else err)(f"API /content/settings → HTTP {code or api.stderr.strip()}")
    if 'id="root"' in page.stdout:
        ok("Página inicial (SPA) servida")
    else:
        err("A página inicial não devolveu a SPA — confirme a aplicação Node no cPanel (docs/DEPLOY.md)")
        snippet = " ".join(page.stdout.strip().splitlines()[:3])[:200]
        if snippet:
            print(f"     {C.DIM}{snippet}{C.RESET}")


def run_seeds():
    """Corre os seeds neste PC contra a BD remota (cPanel → Remote MySQL deve autorizar o seu IP)."""
    assert_config()
    env_vals = app_env()
    host = cfg("SEED_DB_HOST")
    if not host:
        fail("Defina SEED_DB_HOST no perfil e autorize o seu IP em cPanel → Remote MySQL")
    env = {**os.environ, **env_vals, "DB_HOST": host}
    title(f"A correr os seeds contra {host}/{env_vals.get('PROD_DATABASE')}")
    for script in ("seed_catalog.js", "seed_logistics.js", "seed_content.js"):
        info(script)
        if subprocess.run(["node", script], cwd=BACKEND_DIR, env=env).returncode != 0:
            fail(f"{script} falhou")
    ok("Dados de demonstração criados")


def show_status():
    assert_config()
    cache = load_cache()
    files = collect_files()
    changed = sorted(rel for rel, p in files.items() if cache.get(rel) != file_hash(p))
    index = os.path.join(FRONTEND_DIST, "index.html")
    title(f"Estado do perfil '{TARGET}' → {SITE_URL}")
    info("Último build do frontend: "
         + (datetime.fromtimestamp(os.path.getmtime(index)).strftime("%d/%m %H:%M") if os.path.isfile(index) else "nenhum"))
    info(f"{len(changed)} ficheiro(s) por enviar; node_modules "
         f"{'por enviar' if cache.get('__deps__') != deps_hash() else 'em dia'}")
    for rel in changed[:40]:
        print(f"     {C.DIM}{rel}{C.RESET}")


def init_profile():
    if os.path.exists(ENV_FILE):
        fail(f"{os.path.basename(ENV_FILE)} já existe — edite-o directamente")
    zbiz = _load_env_file(os.path.join(os.path.dirname(LOCAL_BASE), "ZBIZ_PLUS", ".deploy.hostgator.zbizplus.env"))
    local = _load_env_file(os.path.join(BACKEND_DIR, ".env"))
    stage_dir = zbiz.get("FTP_CHROOT_BASE", "")
    stage_url = (zbiz.get("SITE_URL", "") + zbiz.get("FTP_PUBLIC_URL_PREFIX", "")) if stage_dir else ""
    content = f"""# Perfil de deploy DUBANING → HostGator (NÃO versionar: contém segredos)
# Gerado por deploy.py --init em {datetime.now():%Y-%m-%d %H:%M}

# ── Transporte (mesma conta FTP do ZBIZ+) ──
DEPLOY_PROTOCOL=ftps
FTP_HOST={zbiz.get('FTP_HOST', '')}
FTP_PORT={zbiz.get('FTP_PORT', '21')}
FTP_USER={zbiz.get('FTP_USER', '')}
FTP_PASSWORD={zbiz.get('FTP_PASSWORD', '')}
# Pasta absoluta onde o FTP está preso e o URL público dessa pasta (o agente PHP corre lá)
STAGE_DIR={stage_dir}
STAGE_URL={stage_url}

# ── Destino ──
# "Application root" da app Node criada no cPanel (fora das pastas públicas)
REMOTE_APP_BASE=/home2/fil59537/dubaning_app
SITE_URL=https://dubaning.zbizplus.online
CURL_RESOLVE_IP={zbiz.get('CURL_RESOLVE_IP', '')}

# ── Seeds remotos (python3 deploy.py --seed) ──
# Host MySQL acessível deste PC; autorize o seu IP em cPanel → Remote MySQL
SEED_DB_HOST={zbiz.get('CURL_RESOLVE_IP', '')}

# ── .env da aplicação no servidor (APP__X=valor → X=valor) ──
APP__NODE_ENV=production
APP__APP_STAGE=staging
APP__PORT=3001
APP__FRONTEND_DIST={REMOTE_DIST_DIR}
APP__CLIENT_ORIGIN=https://dubaning.zbizplus.online
APP__DB_DIALECT=mysql
APP__DB_HOST=localhost
APP__DB_PORT=3306
# Criar em cPanel → Bases de dados MySQL (os nomes levam o prefixo fil59537_)
APP__PROD_DATABASE=fil59537_dubaning
APP__DB_USERNAME=fil59537_dubaning
APP__DB_PASSWORD=PREENCHER
APP__JWT_SECRET={secrets.token_hex(48)}
APP__JWT_REFRESH_SECRET={secrets.token_hex(48)}
APP__GOOGLE_CLIENT_ID={local.get('GOOGLE_CLIENT_ID', '')}
APP__SMS_PROVIDER={local.get('SMS_PROVIDER', 'httpsms')}
APP__HTTPSMS_KEY={local.get('HTTPSMS_KEY', '')}
APP__HTTPSMS_FROM={local.get('HTTPSMS_FROM', '')}
# Em staging só estes números recebem SMS reais (separados por vírgula); os outros vêem o código no ecrã
APP__SMS_DEV_ALLOWLIST=
"""
    with open(ENV_FILE, "w", encoding="utf-8") as f:
        f.write(content)
    os.chmod(ENV_FILE, 0o600)
    ok(f"Criado {os.path.basename(ENV_FILE)} (permissões 600)")
    if not zbiz:
        warn("Perfil do ZBIZ+ não encontrado: preencha FTP_*, STAGE_DIR e STAGE_URL à mão")
    warn("Falta preencher APP__DB_PASSWORD (e confirmar o nome da BD/utilizador). Ver docs/DEPLOY.md")


def main():
    args = sys.argv[1:]
    if "--help" in args or "-h" in args:
        print(__doc__)
        return
    if "--init" in args:
        return init_profile()
    if "--clear-cache" in args:
        if os.path.exists(CACHE_FILE):
            os.remove(CACHE_FILE)
        return ok("Cache local apagada: o próximo deploy envia tudo")
    if "--status" in args:
        return show_status()
    if "--check" in args:
        assert_config()
        return check_site()
    if "--seed" in args:
        return run_seeds()
    if "--restart" in args:
        remote_only({"restart": True}, "A reiniciar a aplicação")
        return check_site()
    if "--env" in args and "--full" not in args and "--deps" not in args:
        assert_app_env()
        remote_only({"env": render_env(), "restart": True}, "A escrever o .env remoto")
        return check_site()

    deploy(
        full="--full" in args,
        deps="--deps" in args,
        write_env="--env" in args,
        do_build="--no-build" not in args,
        dry="--dry" in args,
        auto_yes="--yes" in args or "-y" in args,
    )


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        print()
        warn("Interrompido.")
        sys.exit(130)
