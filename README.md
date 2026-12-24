# minecraft-guangdong

現代広東省を舞台にした Minecraft 1.20.1 Forge 工業サバイバルの環境構築リポジトリ。
原材料の生産→輸送→一次加工→二次加工→最終製品→出荷を段階的に自動化し、
都市・工业园・鎮・農村を旅客鉄道（地铁・高铁）と貨物鉄道で繋ぐ。
コンセプト詳細は [CONCEPT.md](CONCEPT.md)、MOD一覧は [MODLIST.md](MODLIST.md)。

jar 本体はリポジトリに入れず、`setup.sh` が公式配布元（Modrinth / CurseForge CDN /
Forge 公式 Maven）から取得する。鎮飯屋パック（KubeJS、自作テクスチャ）は
`kubejs/` に同梱。2菜11元MODは第二段階のため、まだ含めていない。

## セットアップ（Mac / Linux）

前提: Java 17（Temurin、またはMinecraftランチャー付属の17.0.21を自動検出）、curl

```sh
git clone https://github.com/ogawa3427/minecraft-guangdong.git
cd minecraft-guangdong
./setup.sh
```

これで以下が構築される（再実行可能、SHA-1 一致ファイルはスキップ）:

- `server/` … Forge 1.20.1-47.4.32 サーバー（mods 51 jar、kubejs、起動スクリプト、server.properties）
- `client/` … スマホ/PC クライアント用（mods 53 jar、kubejs、resourcepacks 3件）

URL の到達確認だけしたい場合:

```sh
./setup.sh --check-urls
```

## 最新版への更新（2026-12-23、未反映8 jar込み）

TofuCraftReload＋Bagus Lib、Chunk Loaders＋Core/Config Lib、
Guangdong Delight（广东乐事）、Croptopia＋EpheroLib の8 jarを追加済み。
既存環境の更新は、サーバー停止と丸ごとバックアップのあとで:

```sh
git pull   # できなければ再cloneして world 等をコピー
./setup.sh
```

`setup.sh` 再実行で、マニフェストに無い古いjarは `mods-removed-<日時>/` へ退避され、
`server/mods`・`client/mods` が最新版と完全一致する（丸ごと入れ替え相当）。
`kubejs/config/common.properties` の `allowAsyncStreams=false`（赤文字警告対策）と
`server.properties` の最新値（easy / online-mode=false / view-distance=6 /
simulation-distance=5 / max-players=4）も揃える。既存の server.properties は
バックアップしてからキー更新し、差分を表示する。
online-mode=false のまま公開アドレスに出さないこと（Tailscale等の閉じた経路のみ）。

## サーバー起動（Mac）

```sh
server/start.command   # 初回は Forge サーバーを自動インストール
```

- メモリ 2〜4GB 割り当て。Mac が寝るとサーバーも止まるので、長時間遊ぶ場合はスリープ無効化を検討
- ポート開放はしない。外部接続は Tailscale 経由のみ

## スマホ接続（Amethyst）

1. Amethyst に Forge 1.20.1 プロファイルを作る
2. `client/mods`・`client/kubejs`・`client/resourcepacks` をプロファイルへコピー
3. Mac とスマホを Tailscale の同じアカウントに入れ、`<MacのTailscale IP>:25565` へ接続

## 鎮飯屋パック

`kubejs/` 同梱。`setup.sh` が server/client 両方へ配置する。

メニュー（鉄インゴット1個=1元、農民村人が飯屋の店主役）:

- 两菜11元套餐 11元（主菜2品+米饭+例汤、満腹度16回復+速度バフ2分）
- 隆江猪脚饭 15元 / 烧鸭饭・盐焗鸡饭・手撕鸡饭・牛腩饭 各12元 / 例汤 3元

レシピ（飯工場の最終製品）:

- 隆江猪脚饭 = 豚バラ(熟) + 米饭 + 咸菜 + 茶叶蛋
- 烧鸭饭 = 鶏カット(熟)x2 + 米饭（アヒル代替）
- 盐焗鸡饭 = 鶏カット(熟) + 塩 + 米饭
- 手撕鸡饭 = ローストチキン + 米饭
- 牛腩饭 = 卤牛肉 + 米饭
- 例汤 = 豚骨スープ + ボウル
- 两菜11元套餐 = 猪脚饭 + 烧鸭饭 + 例汤


## 一括採掘・木こり（MineAll / CutAll）

普通のMineAll／CutAll（scalar001氏）。どちらも初期状態ONで、キー押しっぱなしは不要。
普通に掘る／切るだけで自動発動する。

- **MineAllSMP**（一括採掘）: ツルハシで鉱石を掘ると、繋がった同種ブロックを
  まとめて採掘する。**Mキー**でON/OFF切替（チャットに表示）。
- **CutAllSMP**（木こり）: 斧で原木を切ると、切った位置から上の原木を
  まとめて伐採する。**Cキー**でON/OFF切替。
- 対象ブロック・上限などは `config/` 配下の各MOD設定ファイルで変更可。
- MineAllの対象からは安山岩・閃緑岩・花崗岩（磨かれた亜種含む）を外してある
  （`config/mineallsmp-common.toml` の `blockIds`、setup.shが server/client 両方へ配置。
  凝灰岩はデフォルトでも対象外。鉱石類は対象のまま）。
- クリエイティブモードでは発動しない（サバイバル用）。
- 難易度はイージー（setup.sh生成の server.properties は difficulty=easy）。

## Mac / Claude Code 向け引き継ぎ

Mac 側の橋頭堡（Java 17 確認→`./setup.sh`→起動ログ確認→Tailscale IP 伝達）は
[HANDOVER_MAC.md](HANDOVER_MAC.md) 参照。初回起動で MOD 読み込みエラーや
KubeJS スクリプトエラー（`server/kubejs/logs/`）が出たらログを共有して修正する。

## 注意

- MOD のバージョンは `mods.tsv` で固定（ファイル名・URL・SHA-1）。更新する場合は
  マニフェストと MODLIST.md を両方直す
- LTY's Transit Expansion（深圳駅プロップ）は公式版が Fabric 専用のため除外済み。
  MTR は 4.0.5 Forge を採用（詳細は MODLIST.md）
- 起動テストは未実施（構築側に Java が無かったため）。初回起動が実質の動作確認になる

## 日本語入力（IMBlocker）

レシピ表示はEMI 1.1.24（server/client両方、レシピ自動配置が使える）。JEIは日本語入力MODが検索欄に対応していなかったためEMIへ置き換えた。
クライアント専用MOD IMBlocker 5.6.3 を追加。Macの日本語IMEがチャット・看板・EMI検索欄でそのまま使える（プレイ中はIMEロック）。

- 言語設定を日本語（ja_jp）にすると、EMI検索は日本語名でヒットする。
- caramelChatはmacOS版のバグでEMI検索欄に入力できなかったため、IMBlockerへ差し替えた（Mac実機でEMI検索欄・チャットとも日本語入力確認済み）。

## setup.sh の高速化（2026-12-24）

MOD構成を変えたときの再実行が速くなった。実測（助手側VM）:

| ケース | 旧 | 新 |
|---|---|---|
| `--check-urls`（全URL確認） | 11分26秒（108件を直列、タイムアウト30秒） | 約6秒（ユニーク58件を並列） |
| 変更なしで再実行 | 全jarハッシュ照合 | 約0.1秒（stateで省略） |
| MOD1個追加相当 | 再clone＋全件取得で10分超 | 約0.7秒（変更分だけ取得） |
| 初回構築 | 108件を直列取得（bothは2回、約400MB） | 58件を並列取得（約2分、約210MB） |

仕組み:

- 取得済みjarは `.cache/downloads/` にキャッシュし、server/client へは
  コピー（可能ならハードリンク）で配置する。both のjarを2回落とさない
- ダウンロードは並列（既定8、`JOBS=16 ./setup.sh` で変更可）
- 既存ファイルは `.cache/state.tsv`（サイズ+mtime+SHA-1）が一致すれば
  ハッシュ計算を省略する。全件照合したいときは `./setup.sh --full-verify`
- `--check-urls` はユニークURLだけを並列確認する（HEAD→Range GET）
- キャッシュを消しても再取得できるだけなので、容量が気になれば
  `.cache/` ごと削除してよい（次回は初回構築の時間に戻る）
