# 最新版へ更新して再開（2026-12-23、未反映8 jar込み）

ゼロから作り直すのではなく、ワールド・プレイヤーデータ・設定を引き継いだまま
modsと設定を最新版に揃える更新。2菜11元MODは第二段階のため今回入れない。

追加される8 jar（server/client両方）:
TofuCraftReload 5.18.4.1＋Bagus Lib 5.6.1 / Chunk Loaders 1.2.9＋
Core Lib 1.1.29＋Config Lib 1.1.8 / Guangdong Delight 0.1.5-beta
（modid teahousedelight）/ Croptopia 4.0.1＋EpheroLib 1.2.0。
更新後は server/mods 51 jar（SkinRestorer含む、サーバー専用）、client/mods 53 jar。

## 手順（Mac）

1. サーバーが動いていたら、本人の判断を確認してコンソールで `stop`。
   強制終了しない。停止を確認してから次へ。
2. サーバー一式（world / mods / config / kubejs / server.properties /
   ops.json 等）と本人クライアント（少なくとも mods / config / kubejs）を
   丸ごとバックアップする。日付入りフォルダ名にし、開けること・サイズが
   妥当なことを確認するまで次へ進まない。
3. リポジトリを最新化する。対象サーバーは `~/minecraft-guangdong-new/`
   （さらに古いフォルダは使わない）。

   ```sh
   cd ~/minecraft-guangdong-new
   git pull
   ```

   履歴書き換え済みのため pull できない場合は、再cloneして
   world・server.properties・config・kubejs・ops.json 等をコピーする。
4. Java 17 を明示して setup を再実行する。Minecraftランチャー付属の
   17.0.21 があれば自動検出する。見つからなければ `JAVA_BIN` で指定する。

   ```sh
   ./setup.sh
   # 例: JAVA_BIN="/path/to/java-runtime-gamma/bin/java" ./setup.sh
   ```

   - マニフェストに無い古いjarは `mods-removed-<日時>/` へ退避され、
     modsフォルダが最新版と完全一致する（丸ごと入れ替え相当）。
   - `kubejs/config/common.properties` の `allowAsyncStreams=false` が
     サーバー・クライアント両方に揃う（赤文字警告対策。勝手に戻さない）。
   - `server.properties` はバックアップのうえ最新値にキー更新され、
     差分が表示される（easy / online-mode=false / view-distance=6 /
     simulation-distance=5 / max-players=4）。
   - 生成される `server/start.command` には Java 17 のパスが明示され、
     world/ が無いと起動を止めるガードが付く。
5. 本人クライアントも同じリポジトリの `client/` を基準に最新化する
   （mods丸ごと入れ替え相当。options.txt・JourneyMap地図・セーブは引き継ぐ）。
6. サーバー起動（`server/start.command`）。起動表示のフォルダパスが
   `~/minecraft-guangdong-new/server` であること、ログに Done が出ること、
   8 modid（tofucraft / bagus_lib / chunkloaders / supermartijn642corelib /
   supermartijn642configlib / teahousedelight / croptopia / epherolib）が
   読み込まれ ERROR が無いことを確認する。
   missing entries 等の確認入力が出たら、勝手に yes と答えず止まって報告する。
7. 本人がログインし、拠点・畑・機械・インベントリ・ベッド位置を目視確認。
8. mapleさんも同じリポジトリ／同じ client 構成で最新化してログイン確認。
   指南书の配布とEMI表示も確認する。
9. 問題があればサーバーを stop し、バックアップから丸ごと戻す。
   新旧ファイルを混ぜない。ログを添えて報告する。
10. 安定したら Chunk Loaders の設定・拠点設置を行う。
    `mods-removed-*` 等の旧フォルダの扱いは本人の判断を待つ。

## 注意

- online-mode=false のまま公開アドレスに出さない（Tailscale等の閉じた経路のみ）。
- 新規チャンクから大豆系生成・茶楼生成・Croptopia野生作物が出る。
  既存チャンクはそのまま。
- Chunk Loaders 1.3.0 は未検証のため、1.2.9＋Core 1.1.29＋Config 1.1.8 を採用。
