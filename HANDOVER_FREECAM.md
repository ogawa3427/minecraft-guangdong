# FreeCam別クライアント撮影 手順（Mac側）

目的: Joushi（mineflayer bot）は本物のクライアントではないためFreeCamを載せられない。Macで2つ目のForgeクライアントを別名で起動し、観戦用キャラ＋FreeCamで本物の写真を撮る。

## 手順
1. リポジトリで `git pull && ./setup.sh`（client/modsに zergatul.freecam-2.3.1-forge-1.20.1.jar が入る。client専用、サーバー再起動不要）
2. ゲームフォルダのmodsへ client/mods の中身（45 jar、FreeCam含む）をコピー
3. ランチャーで別プロファイル／別ゲームディレクトリを作り、オフライン名は `JoushiCam` などJoushiと違う名前で起動（同名は二重ログインで蹴られる）
4. サーバー `localhost:25565`（Mac上）へ接続
5. サーバーコンソールで `/gamemode spectator JoushiCam`（観戦モード。必要なら `/op JoushiCam` はしない方が安全）
6. 操作設定で FreeCam の「Toggle Free Cam」キー割り当てを確認して有効化。WASD＋Space/Shiftでカメラ移動、F2で撮影
7. 撮りたい構図になったら、ゲーム内チャットでJoushiにポーズ指示（座る・右向く等）

## 注意
- クライアント2つ同時起動はGPU/メモリ負荷が大きい。重ければ描画距離を下げる
- FreeCamはクライアント専用（server_side=unsupported）。サーバー側modsには入れない

- 撮影用クライアントはFPS上限を低く（例: 30）し、描画距離も短くして負荷を下げる（本人の了承済み）
