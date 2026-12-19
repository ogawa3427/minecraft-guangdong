# minecraft-guangdong

現代広東省を舞台にした Minecraft 1.20.1 Forge 工業サバイバルの環境構築リポジトリ。
原材料の生産→輸送→一次加工→二次加工→最終製品→出荷を段階的に自動化し、
都市・工业园・鎮・農村を旅客鉄道（地铁・高铁）と貨物鉄道で繋ぐ。
コンセプト詳細は [CONCEPT.md](CONCEPT.md)、MOD一覧は [MODLIST.md](MODLIST.md)。

jar 本体はリポジトリに入れず、`setup.sh` が公式配布元（Modrinth / CurseForge CDN /
Forge 公式 Maven）から取得する。鎮飯屋・两菜11元パック（KubeJS、自作テクスチャ）は
`kubejs/` に同梱。

## セットアップ（Mac / Linux）

前提: Java 17（Temurin 等）、curl

```sh
git clone https://github.com/ogawa3427/minecraft-guangdong.git
cd minecraft-guangdong
./setup.sh
```

これで以下が構築される（再実行可能、SHA-1 一致ファイルはスキップ）:

- `server/` … Forge 1.20.1-47.4.32 サーバー（mods 42 jar、kubejs、起動スクリプト、server.properties）
- `client/` … スマホ/PC クライアント用（mods 45 jar、kubejs、resourcepacks 3件）

URL の到達確認だけしたい場合:

```sh
./setup.sh --check-urls
```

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

## 鎮飯屋・两菜11元パック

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


## 一括採掘・木こり

- **FTB Ultimine**（一括採掘）: `（グレイヴ、1の左のキー）押しっぱなしで掘ると、
  繋がった同種ブロック（鉱石の塊など）をまとめて採掘する。キーは設定→操作で変更可。
  形状切替は Ultimineキー＋Shift＋マウスホイール（または↑↓キー）:
  Shapeless（同種を追跡）/ Small Tunnel / Large Tunnel (3x3) /
  Small Square (3x3) / Mining Tunnel / Escape Tunnel。
  斧・クワ・シャベルの右クリック一括（皮むき・耕地化・道作り）も対応。
- **FallingTree**（木こり）: 斧で原木を1つ切ると木全体が一気に倒れる。
  1本だけ切りたいときはスニークしながら切る（スニーク中は無効化）。
  工具の耐久は切った原木の本数分だけ減る。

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
