#!/bin/bash
# Minecraft 広東工業サバイバル 環境構築スクリプト (Mac/Linux)
# 使い方: ./setup.sh            … server/ と client/ を構築
#         ./setup.sh --check-urls … ダウンロードせず全URLの到達確認のみ（並列・ユニークのみ）
#         ./setup.sh --full-verify … 全ファイルのSHA-1を計算して照合（通常はstateで省略）
#         JOBS=16 ./setup.sh … 並列数を変更（既定8）
# 再実行可能: 取得済みjarは .cache/downloads にキャッシュし、変更分だけ取得する。
# 最新版への更新にも使う: mods.tsv に無い古いjarは mods-removed-<日時>/ へ退避し、
# server/mods・client/mods をマニフェストと完全一致させる（丸ごと入れ替え相当）。
set -u
cd "$(dirname "$0")"

FORGE_VER="1.20.1-47.4.32"
FORGE_INSTALLER="forge-${FORGE_VER}-installer.jar"
FORGE_URL="https://maven.minecraftforge.net/net/minecraftforge/forge/${FORGE_VER}/${FORGE_INSTALLER}"
FORGE_SHA1="f0cc7ca229a7df939e17357ebf8078401879bd29"
MANIFEST="${MANIFEST:-mods.tsv}"
CHECK_ONLY=0

sha1_of() {
  if command -v sha1sum >/dev/null 2>&1; then sha1sum "$1" | awk '{print $1}';
  elif command -v shasum >/dev/null 2>&1; then shasum -a 1 "$1" | awk '{print $1}';
  else echo ""; fi
}

# --- Java 17 確認 ---
# 優先順: $JAVA_BIN > /usr/libexec/java_home -v 17 > Minecraftランチャー付属17
#         > PATH上のjava（17の場合のみ）
JAVA_BIN="${JAVA_BIN:-}"
if [ -z "$JAVA_BIN" ] && [ -x /usr/libexec/java_home ]; then
  JH=$(/usr/libexec/java_home -v 17 2>/dev/null || true)
  [ -n "$JH" ] && [ -x "$JH/bin/java" ] && JAVA_BIN="$JH/bin/java"
fi
if [ -z "$JAVA_BIN" ]; then
  for cand in "$HOME/Library/Application Support/minecraft/runtime/java-runtime-gamma/mac-os-arm64/java-runtime-gamma/bin/java" \
              "$HOME/Library/Application Support/minecraft/runtime/java-runtime-gamma/mac-os/java-runtime-gamma/bin/java" \
              "$HOME/Library/Application Support/minecraft/runtime/java-runtime-gamma/bin/java"; do
    if [ -x "$cand" ]; then JAVA_BIN="$cand"; break; fi
  done
fi
if [ -z "$JAVA_BIN" ] && command -v java >/dev/null 2>&1; then
  case "$(java -version 2>&1 | head -1)" in *'"17.'*|*'"17"'*) JAVA_BIN="$(command -v java)";; esac
fi
JAVA_OK=1
if [ -n "$JAVA_BIN" ]; then
  echo "Java 17: $JAVA_BIN"
  "$JAVA_BIN" -version 2>&1 | head -1
else
  echo "警告: Java 17 が見つかりません。Temurin 17 を入れるか、JAVA_BIN=/path/to/java17 ./setup.sh で指定してください。"
  echo "      （Minecraftランチャー付属の17.0.21があれば自動検出します）"
  JAVA_OK=0
  JAVA_BIN="java"
fi


mkdir -p server/mods client/mods client/resourcepacks
FAIL=0; DL=0; SKIP=0; CACHED=0
CACHE_DIR="${CACHE_DIR:-.cache/downloads}"
JOBS="${JOBS:-8}"
FULL_VERIFY=0
for arg in "$@"; do
  case "$arg" in
    --check-urls) CHECK_ONLY=1 ;;
    --full-verify) FULL_VERIFY=1 ;;
    --jobs=*) JOBS="${arg#--jobs=}" ;;
  esac
done
export CACHE_DIR JOBS FULL_VERIFY CHECK_ONLY MANIFEST FORGE_VER FORGE_INSTALLER FORGE_URL FORGE_SHA1

# --- ダウンロード/配置（高速化 2026-12-24） ---
# 旧方式の遅さ: both のjarをserver/clientへ2回ダウンロード（108件・約400MB）、
# 全件を直列取得、--check-urls も直列でタイムアウト30秒×件数だけ待つ。
# 新方式: ユニークなファイルだけを並列取得して .cache/downloads にキャッシュし、
# server/client へはコピー（可能ならハードリンク）で配置する。
# 既存ファイルは state（サイズ+mtime+sha1）が一致すればハッシュ計算を省略する。
# 全件ハッシュ照合したいときは --full-verify。
if command -v python3 >/dev/null 2>&1; then
  python3 - <<'PYEOF2'
import concurrent.futures as cf, hashlib, os, pathlib, shutil, sys, time, urllib.request

root = pathlib.Path.cwd()
cache = root / os.environ.get("CACHE_DIR", ".cache/downloads")
cache.mkdir(parents=True, exist_ok=True)
jobs = max(1, int(os.environ.get("JOBS", "8")))
full = os.environ.get("FULL_VERIFY") == "1"
check_only = os.environ.get("CHECK_ONLY") == "1"
manifest = os.environ.get("MANIFEST", "mods.tsv")

# (dest, filename, url, sha1)
tasks = [(f"server/{os.environ['FORGE_INSTALLER']}", os.environ['FORGE_INSTALLER'],
          os.environ['FORGE_URL'], os.environ['FORGE_SHA1'])]
for line in open(manifest, encoding="utf-8"):
    parts = line.rstrip("\n").split("\t")
    if len(parts) < 4 or not parts[0] or parts[0].startswith("#"):
        continue
    side, fn, url, sha = parts[:4]
    dests = {"both": [f"server/mods/{fn}", f"client/mods/{fn}"],
             "server": [f"server/mods/{fn}"],
             "client": [f"client/mods/{fn}"],
             "resourcepack": [f"client/resourcepacks/{fn}"]}.get(side)
    if dests is None:
        print(f"不明な side: {side} ({fn})"); sys.exit(2)
    tasks += [(d, fn, url, sha) for d in dests]

unique = {}  # sha1 -> (filename, url)
for dest, fn, url, sha in tasks:
    unique.setdefault(sha, (fn, url))

def sha1_of(path):
    h = hashlib.sha1()
    with open(path, "rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()

if check_only:
    # ユニークURLだけを並列確認（タイムアウト10秒）。
    # ForgeCDNはRange GETに404を返すためHEADを先に試し、失敗したらRange GET
    def check(item):
        sha, (fn, url) = item
        for method, headers in (("HEAD", {}), ("GET", {"Range": "bytes=0-0"})):
            req = urllib.request.Request(url, method=method,
                headers=dict(headers, **{"User-Agent": "minecraft-guangdong-setup"}))
            try:
                with urllib.request.urlopen(req, timeout=10) as r:
                    r.read(1)
                return url, True
            except Exception:
                continue
        return url, False
    t0 = time.time(); fails = 0
    with cf.ThreadPoolExecutor(max_workers=jobs) as ex:
        for url, ok in ex.map(check, sorted(unique.items())):
            print(("OK   " if ok else "FAIL ") + url)
            fails += 0 if ok else 1
    print(f"URL確認完了: {len(unique)}件（ユニーク）/ 失敗 {fails} 件 / {time.time()-t0:.1f}秒")
    sys.exit(1 if fails else 0)

# --- 古いjarの退避（1回だけ、集合で判定） ---
keep = {"server": set(), "client": set()}
for dest, fn, url, sha in tasks:
    if "/mods/" in dest:
        keep[dest.split("/")[0]].add(fn)
stamp = time.strftime("%Y%m%d-%H%M%S")
for side in ("server", "client"):
    for jar in sorted((root / side / "mods").glob("*.jar")):
        if jar.name not in keep[side]:
            removed = root / side / f"mods-removed-{stamp}"
            removed.mkdir(exist_ok=True)
            print(f"退避: {side}/mods/{jar.name} -> {side}/mods-removed-{stamp}/")
            jar.rename(removed / jar.name)

# --- state: dest -> (sha1, size, mtime_ns)。一致すればハッシュ省略 ---
state_path = cache.parent / "state.tsv"
state = {}
if state_path.exists() and not full:
    for line in state_path.read_text().splitlines():
        p = line.split("\t")
        if len(p) == 4:
            state[p[0]] = (p[1], int(p[2]), int(p[3]))

def dest_ok(dest, sha):
    path = root / dest
    if not path.exists():
        return False
    st = path.stat()
    if state.get(dest) == (sha, st.st_size, st.st_mtime_ns):
        return True
    return sha1_of(path) == sha

def cache_path(sha, fn):
    return cache / f"{sha}-{fn}"

# 既存destが正しければキャッシュへ種まき（他sideはコピーで済む）
need = {}  # sha -> (fn, url)
skip = 0
for dest, fn, url, sha in tasks:
    if dest_ok(dest, sha):
        skip += 1
        cp = cache_path(sha, fn)
        if not cp.exists():
            try: os.link(root / dest, cp)
            except OSError: shutil.copy2(root / dest, cp)
    else:
        need[sha] = (fn, url)
# キャッシュにあってハッシュ一致するものは取得不要
for sha in list(need):
    fn, url = need[sha]
    cp = cache_path(sha, fn)
    if cp.exists() and (not full and state.get(f"cache:{sha}", (None,))[0] == sha
                        and state[f"cache:{sha}"][1] == cp.stat().st_size
                        or sha1_of(cp) == sha):
        del need[sha]

def download(item):
    sha, (fn, url) = item
    cp = cache_path(sha, fn)
    tmp = cp.with_suffix(cp.suffix + ".tmp")
    last = None
    for attempt in range(3):  # 途中で切れることがあるためリトライ
        try:
            # urllibはプロキシ経由で途中で切れることがあるためcurlを使う
            import subprocess
            subprocess.run(["curl", "-fsSL", "--max-time", "300", "-o", str(tmp), url],
                           check=True, capture_output=True)
            if sha1_of(tmp) != sha:
                raise IOError(f"SHA-1不一致: {fn}")
            tmp.rename(cp)
            return fn
        except Exception as e:
            last = e; tmp.unlink(missing_ok=True); time.sleep(2 * (attempt + 1))
    raise last

t0 = time.time(); dl = 0; fails = []
if need:
    print(f"ダウンロード: {len(need)}件（ユニーク、並列{jobs}）...")
    with cf.ThreadPoolExecutor(max_workers=jobs) as ex:
        futs = {ex.submit(download, item): item for item in need.items()}
        for fut in cf.as_completed(futs):
            try:
                print(f"DL   {fut.result()}"); dl += 1
            except Exception as e:
                print(f"失敗: {e}"); fails.append(str(e))

# --- 配置（キャッシュからコピー/ハードリンク） ---
placed = 0
for dest, fn, url, sha in tasks:
    if dest_ok(dest, sha):
        continue
    cp = cache_path(sha, fn)
    if not cp.exists():
        fails.append(dest); continue
    target = root / dest
    target.parent.mkdir(parents=True, exist_ok=True)
    target.unlink(missing_ok=True)
    try: os.link(cp, target)
    except OSError: shutil.copy2(cp, target)
    placed += 1

# --- state更新 ---
lines = []
for dest, fn, url, sha in tasks:
    path = root / dest
    if path.exists():
        st = path.stat()
        lines.append(f"{dest}\t{sha}\t{st.st_size}\t{st.st_mtime_ns}")
for sha, (fn, url) in unique.items():
    cp = cache_path(sha, fn)
    if cp.exists():
        lines.append(f"cache:{sha}\t{sha}\t{cp.stat().st_size}\t{cp.stat().st_mtime_ns}")
state_path.write_text("\n".join(lines) + "\n")

print(f"配置完了: ダウンロード {dl} 件 / キャッシュ・既存で配置 {placed} 件 / "
      f"スキップ {skip} 件 / 失敗 {len(fails)} 件 / {time.time()-t0:.1f}秒")
sys.exit(1 if fails else 0)
PYEOF2
  DL_RC=$?
else
  echo "python3 が無いため高速経路を使えません。python3 を入れて再実行してください。"
  DL_RC=1
fi
[ "$CHECK_ONLY" = 1 ] && exit $DL_RC
FAIL=$DL_RC

# --- 鎮飯屋＋2菜11元 kubejs パック配置（2026-12-27 本編統合） ---
# kubejs/config/common.properties の allowAsyncStreams=false も両側へ揃える
# （KubeJS非同期ストリームとMekanismタグ判定の競合による赤文字警告対策）
for side in server client; do
  mkdir -p "$side/kubejs"
  cp -R kubejs/. "$side/kubejs/"
done

# --- MineAllSMP 設定（安山岩・閃緑岩・花崗岩を一括破壊対象から外す） ---
# 既存configがあれば blockIds の行だけ差し替え、無ければテンプレートを配置する。
for side in server client; do
  mkdir -p "$side/config"
  dest="$side/config/mineallsmp-common.toml"
  if [ -f "$dest" ] && command -v python3 >/dev/null 2>&1; then
    python3 - "$dest" config/mineallsmp-common.toml <<'PYEOF'
import re, sys
dest, tmpl = sys.argv[1], sys.argv[2]
# MineAllSMPが生成する形式は [configuration] 配下にタブ付き blockIds
line = [l.strip() for l in open(tmpl) if l.strip().startswith('blockIds')][0]
s = open(dest).read()
# 既存の blockIds 行（タブ・空白インデント有無を問わない）を差し替え、
# 重複行があれば取り除く
if re.search(r'^[ \t]*blockIds\s*=.*$', s, re.M):
    out, done = [], False
    has_section = bool(re.search(r'^\[configuration\]\s*$', s, re.M))
    for l in s.splitlines():
        if re.match(r'^[ \t]*blockIds\s*=', l):
            if not done:
                if not has_section:
                    out.append('[configuration]')
                indent = re.match(r'^([ \t]*)', l).group(1) or '\t'
                out.append(indent + line)
                done = True
            continue
        out.append(l)
    s = '\n'.join(out) + '\n'
elif re.search(r'^\[configuration\]\s*$', s, re.M):
    s = re.sub(r'^(\[configuration\]\s*)$', r'\1\n\t' + line, s, count=1, flags=re.M)
else:
    s = s.rstrip('\n') + '\n[configuration]\n\t' + line + '\n'
open(dest, 'w').write(s)
PYEOF
  else
    cp config/mineallsmp-common.toml "$dest"
  fi
done

# --- サーバー設定（最新値に揃える。既存ファイルはバックアップしてからキー更新） ---
[ -f server/eula.txt ] || printf '# Minecraft EULA: https://aka.ms/MinecraftEULA\neula=true\n' > server/eula.txt
if [ ! -f server/server.properties ]; then
  cat > server/server.properties <<'EOF'
# BecomingCantonese server (latest 2026-12-23)
server-port=25565
gamemode=survival
difficulty=easy
view-distance=6
simulation-distance=5
max-players=8
motd=BecomingCantonese (latest 2026-12-23)
level-name=world
online-mode=false
white-list=false
spawn-protection=0
EOF
elif command -v python3 >/dev/null 2>&1; then
  cp server/server.properties "server/server.properties.bak-$(date +%Y%m%d-%H%M%S)"
  python3 - <<'PYEOF'
import re
latest = {
 'server-port':'25565','gamemode':'survival','difficulty':'easy',
 'view-distance':'6','simulation-distance':'5','max-players':'8',
 'motd':'BecomingCantonese (latest 2026-12-23)','level-name':'world',
 'online-mode':'false','white-list':'false','spawn-protection':'0',
}
path='server/server.properties'
lines=open(path).read().splitlines()
seen=set(); out=[]
for l in lines:
    m=re.match(r'^([A-Za-z0-9._-]+)=(.*)$', l)
    if m and m.group(1) in latest:
        k=m.group(1)
        if m.group(2)!=latest[k]:
            print(f"server.properties: {k}={m.group(2)} -> {latest[k]}")
        out.append(f"{k}={latest[k]}"); seen.add(k)
    else:
        out.append(l)
for k,v in latest.items():
    if k not in seen:
        out.append(f"{k}={v}"); print(f"server.properties: {k}={v} (追加)")
open(path,'w').write('\n'.join(out)+'\n')
PYEOF
  echo "注意: online-mode=false のまま公開アドレスに出さないこと（Tailscale等の閉じた経路のみ）"
fi
[ -f server/user_jvm_args.txt ] || printf -- '-Xms2G\n-Xmx4G\n' > server/user_jvm_args.txt

# --- 起動スクリプト生成（Java 17を明示、worldガード付き） ---
for name in start.sh start.command; do
  cat > "server/$name" <<EOF
#!/bin/bash
# BecomingCantonese latest server (2026-12-23)
set -e
cd "\$(dirname "\$0")"
JAVA_BIN="\${JAVA_BIN:-$JAVA_BIN}"
echo "=== BecomingCantonese LATEST server ==="
echo "folder: \$(pwd)"
echo "java: \$JAVA_BIN"
"\$JAVA_BIN" -version
if [ ! -d world ]; then
  echo "!! world/ がありません。フォルダを間違えていないか確認してください。"
  echo "!! 新規ワールドで試す場合だけ ALLOW_NEW_WORLD=1 を付けて起動してください。"
  if [ "\${ALLOW_NEW_WORLD:-}" != "1" ]; then exit 1; fi
fi
if [ ! -f libraries/net/minecraftforge/forge/$FORGE_VER/unix_args.txt ]; then
  echo "Forgeサーバーをインストール中..."
  "\$JAVA_BIN" -jar $FORGE_INSTALLER --installServer
fi
exec "\$JAVA_BIN" -Xms2G -Xmx4G @libraries/net/minecraftforge/forge/$FORGE_VER/unix_args.txt nogui
EOF
  chmod +x "server/$name"
done

echo "完了: 失敗 $FAIL 件（ダウンロード件数は上の配置完了行を参照）"
[ "$JAVA_OK" = 1 ] || echo "注意: Java 17 が未確認です。サーバー起動前に用意してください。"
echo "サーバー起動: server/start.command（Mac）または server/start.sh"
echo "スマホ: client/mods・client/kubejs・client/resourcepacks を Amethyst の Forge 1.20.1 プロファイルへ"
[ "$FAIL" = 0 ]
