#!/bin/bash
# Minecraft 広東工業サバイバル 環境構築スクリプト (Mac/Linux)
# 使い方: ./setup.sh            … server/ と client/ を構築
#         ./setup.sh --check-urls … ダウンロードせず全URLの到達確認のみ
# 再実行可能: SHA-1が一致する既存ファイルはスキップする。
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
[ "${1:-}" = "--check-urls" ] && CHECK_ONLY=1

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
FAIL=0; DL=0; SKIP=0

fetch() { # dest url sha1
  local dest="$1" url="$2" sha="$3"
  # --- 古いjarの退避（マニフェストに無いjarを残さない） ---
if [ "$CHECK_ONLY" != 1 ]; then
  STAMP=$(date +%Y%m%d-%H%M%S)
  for side in server client; do
    for jar in "$side"/mods/*.jar; do
      [ -e "$jar" ] || continue
      fn=$(basename "$jar")
      keep=0
      while IFS="$(printf '\t')" read -r mside mfn murl msha; do
        case "$mside" in ''|'#'*) continue;; esac
        if [ "$mfn" = "$fn" ] && { [ "$mside" = both ] || [ "$mside" = "$side" ]; }; then keep=1; break; fi
      done < "$MANIFEST"
      if [ "$keep" = 0 ]; then
        mkdir -p "$side/mods-removed-$STAMP"
        echo "退避: $jar -> $side/mods-removed-$STAMP/"
        mv "$jar" "$side/mods-removed-$STAMP/"
      fi
    done
  done
fi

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
    server)       fetch "server/mods/$filename" "$url" "$sha" ;;
    client)       fetch "client/mods/$filename" "$url" "$sha" ;;
    resourcepack) fetch "client/resourcepacks/$filename" "$url" "$sha" ;;
    *) echo "不明な side: $side ($filename)"; FAIL=$((FAIL+1)) ;;
  esac
done < "$MANIFEST"

# --- 古いjarの退避（マニフェストに無いjarを残さない） ---
if [ "$CHECK_ONLY" != 1 ]; then
  STAMP=$(date +%Y%m%d-%H%M%S)
  for side in server client; do
    for jar in "$side"/mods/*.jar; do
      [ -e "$jar" ] || continue
      fn=$(basename "$jar")
      keep=0
      while IFS="$(printf '\t')" read -r mside mfn murl msha; do
        case "$mside" in ''|'#'*) continue;; esac
        if [ "$mfn" = "$fn" ] && { [ "$mside" = both ] || [ "$mside" = "$side" ]; }; then keep=1; break; fi
      done < "$MANIFEST"
      if [ "$keep" = 0 ]; then
        mkdir -p "$side/mods-removed-$STAMP"
        echo "退避: $jar -> $side/mods-removed-$STAMP/"
        mv "$jar" "$side/mods-removed-$STAMP/"
      fi
    done
  done
fi

if [ "$CHECK_ONLY" = 1 ]; then
  echo "URL確認完了: 失敗 $FAIL 件"
  [ "$FAIL" = 0 ]
  exit $?
fi

# --- 鎮飯屋 kubejs パック配置（2菜11元MODは第二段階のため含めない） ---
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
max-players=4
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
 'view-distance':'6','simulation-distance':'5','max-players':'4',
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

echo "完了: ダウンロード $DL 件 / スキップ $SKIP 件 / 失敗 $FAIL 件"
[ "$JAVA_OK" = 1 ] || echo "注意: Java 17 が未確認です。サーバー起動前に用意してください。"
echo "サーバー起動: server/start.command（Mac）または server/start.sh"
echo "スマホ: client/mods・client/kubejs・client/resourcepacks を Amethyst の Forge 1.20.1 プロファイルへ"
[ "$FAIL" = 0 ]
