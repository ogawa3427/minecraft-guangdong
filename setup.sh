#!/bin/bash
# Minecraft 広東工業サバイバル 環境構築スクリプト (Mac/Linux)
# 使い方: ./setup.sh            … server/ と client/ を構築
#         ./setup.sh --check-urls … ダウンロードせず全URLの到達確認のみ
# 再実行可能: SHA-1が一致する既存ファイルはスキップする。
set -u
cd "$(dirname "$0")"

FORGE_VER="1.20.1-47.4.32"
FORGE_INSTALLER="forge-${FORGE_VER}-installer.jar"
FORGE_URL="https://maven.minecraftforge.net/net/minecraftforge/forge/${FORGE_VER}/${FORGE_INSTALLER}"
FORGE_SHA1="f0cc7ca229a7df939e17357ebf8078401879bd29"
MANIFEST="${MANIFEST:-mods.tsv}"
CHECK_ONLY=0
[ "${1:-}" = "--check-urls" ] && CHECK_ONLY=1

sha1_of() {
  if command -v sha1sum >/dev/null 2>&1; then sha1sum "$1" | awk '{print $1}';
  elif command -v shasum >/dev/null 2>&1; then shasum -a 1 "$1" | awk '{print $1}';
  else echo ""; fi
}

# --- Java 17 確認（無くてもダウンロードは続行し、最後に警告） ---
JAVA_OK=1
if command -v java >/dev/null 2>&1; then
  JV=$(java -version 2>&1 | head -1)
  echo "Java: $JV"
  case "$JV" in *'"17.'*|*'"17"'*) : ;; *) echo "警告: Java 17 が推奨です（現在: ${JV}）"; JAVA_OK=0;; esac
else
  echo "警告: java が見つかりません。Temurin 17 等を入れてください。"
  JAVA_OK=0
fi

mkdir -p server/mods client/mods client/resourcepacks
FAIL=0; DL=0; SKIP=0

fetch() { # dest url sha1
  local dest="$1" url="$2" sha="$3"
  if [ "$CHECK_ONLY" = 1 ]; then
    if curl -fsSIL --max-time 30 -o /dev/null "$url"; then echo "OK   $url"; else echo "FAIL $url"; FAIL=$((FAIL+1)); fi
    return
  fi
  if [ -f "$dest" ] && [ "$(sha1_of "$dest")" = "$sha" ]; then
    SKIP=$((SKIP+1)); return
  fi
  echo "DL   $dest"
  if curl -fsSL --retry 3 --max-time 600 -o "$dest.tmp" "$url" && [ "$(sha1_of "$dest.tmp")" = "$sha" ]; then
    mv "$dest.tmp" "$dest"; DL=$((DL+1))
  else
    echo "失敗: $dest ($url)"; rm -f "$dest.tmp"; FAIL=$((FAIL+1))
  fi
}

# --- Forge インストーラー ---
fetch "server/$FORGE_INSTALLER" "$FORGE_URL" "$FORGE_SHA1"

# --- MOD / リソースパック（マニフェスト駆動） ---
while IFS="$(printf '\t')" read -r side filename url sha; do
  case "$side" in ''|'#'*) continue;; esac
  case "$side" in
    both)         fetch "server/mods/$filename" "$url" "$sha"
                  fetch "client/mods/$filename" "$url" "$sha" ;;
    client)       fetch "client/mods/$filename" "$url" "$sha" ;;
    resourcepack) fetch "client/resourcepacks/$filename" "$url" "$sha" ;;
    *) echo "不明な side: $side ($filename)"; FAIL=$((FAIL+1)) ;;
  esac
done < "$MANIFEST"

if [ "$CHECK_ONLY" = 1 ]; then
  echo "URL確認完了: 失敗 $FAIL 件"
  [ "$FAIL" = 0 ]
  exit $?
fi

# --- 鎮飯屋・两菜11元 kubejs パック配置 ---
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

# --- サーバー設定（既存があれば上書きしない） ---
[ -f server/eula.txt ] || printf '# Minecraft EULA: https://aka.ms/MinecraftEULA\neula=true\n' > server/eula.txt
if [ ! -f server/server.properties ]; then
  cat > server/server.properties <<'EOF'
# Guangdong industrial survival server
server-port=25565
gamemode=survival
difficulty=easy
view-distance=6
simulation-distance=5
max-players=4
motd=Guangdong Industrial Survival
level-name=world
online-mode=true
white-list=false
spawn-protection=0
EOF
fi
[ -f server/user_jvm_args.txt ] || printf -- '-Xms2G\n-Xmx4G\n' > server/user_jvm_args.txt

# --- 起動スクリプト生成 ---
for name in start.sh start.command; do
  cat > "server/$name" <<EOF
#!/bin/bash
cd "\$(dirname "\$0")"
# First run: install Forge server if libraries are missing
if [ ! -d libraries ]; then
  java -jar $FORGE_INSTALLER --installServer
fi
java -Xms2G -Xmx4G @libraries/net/minecraftforge/forge/$FORGE_VER/unix_args.txt nogui
EOF
  chmod +x "server/$name"
done

echo "完了: ダウンロード $DL 件 / スキップ $SKIP 件 / 失敗 $FAIL 件"
[ "$JAVA_OK" = 1 ] || echo "注意: Java 17 が未確認です。サーバー起動前に用意してください。"
echo "サーバー起動: server/start.command（Mac）または server/start.sh"
echo "スマホ: client/mods・client/kubejs・client/resourcepacks を Amethyst の Forge 1.20.1 プロファイルへ"
[ "$FAIL" = 0 ]
