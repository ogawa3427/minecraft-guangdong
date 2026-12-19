# Mac側セットアップ引き継ぎ（Claude Code向け）

## 目的
Minecraft 1.20.1 Forge サーバーをMacで起動し、スマホ（Amethyst）から
Tailscale経由で接続できる状態にする。

## 前提
- サーバー一式は上司（Muse）側の ~/workspace/minecraft-guangdong/ にある
  - server/ : Forgeサーバー（mods 39jar、kubejs/、start.command、server.properties）
  - client/ : スマホ用（mods 42jar、kubejs/、resourcepacks/）
  - 合計約450MB。受け渡し方法はユーザーと相談（ファイル共有/ダウンロード等）
- コンセプトは CONCEPT.md、MOD一覧は MODLIST.md を参照

## 手順
1. Java 17 を確認（なければ Temurin 17 を導入）。`java -version`
2. server/ をMacの適当な場所（例 ~/minecraft-guangdong-server/）へコピー
3. `chmod +x start.command start.sh` して start.command を実行
   - 初回はForgeインストーラーが走り、libraries等が生成される
   - eula.txt は同意済み設定のはず。未同意なら eula=true にする
4. 起動ログを確認:
   - MOD読み込みエラー、KubeJSスクリプトエラー（kubejs/logs/）がないか
   - 「鎮飯屋・两菜11元」パックのアイテム（隆江猪脚饭、两菜11元套餐等）が
     登録されているか、レシピと村人取引が動くかはゲーム内確認が必要
   - エラーが出たらログを上司側へ共有して修正する
5. Tailscale: MacのTailscale IP（100.x.x.x）を確認しユーザーへ伝える
   - スマホAmethystから <MacのTailscale IP>:25565 で接続
   - スマホ側は client/ の mods・kubejs・resourcepacks を導入済みであること
6. サーバーはMacが寝ると止まる。長時間遊ぶ場合はスリープ無効化を検討

## 注意
- ポート開放はしない（Tailscale経由のみ）
- server.properties はサバイバル・easy（イージー）・view-distance 6 設定済み
- メモリは2〜4GB割り当て（startスクリプト内）

## 追記（2026-12-19）リポジトリ形式に変更
- 一式コピーではなく、GitHubリポジトリ minecraft-guangdong を clone して
  `./setup.sh` を実行する形になった。MOD jarは公式配布元から自動取得される。
- 手順2の「server/ をコピー」は不要。clone先で setup.sh を回し、
  server/start.command を実行する。
