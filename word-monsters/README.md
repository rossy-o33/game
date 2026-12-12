# WORD MONSTERS

日本語文字パズルRPG(5×5 / 隣接フリック / 100ステージ / 2〜4人対戦 / チャレンジ)

## 起動方法
- `index.html` をブラウザで開くだけで遊べます(サーバー不要)。
- 更新後は、URLの末尾を `index.html?v=4` のように変えて開くと、キャッシュを消さずに最新版が読み込まれます。`index.html` 内の `?v=3` も同じ番号に上げてください。
- 辞書を増やす場合は、ローカルサーバーで動かし、`data/dictionary.json` を置くと自動で追加読み込みされます。
  - 例: このフォルダで `python3 -m http.server 8000` → http://localhost:8000/

## 構成
- `js/dict-data.js` 内蔵辞書(約2万語)/ `data.js` モンスター・ステージ / `save.js` セーブ
- `audio.js` 効果音・BGM / `board.js` 盤面・辞書読込 / `damage.js` ダメージ計算
- `game.js` 状態 / `ui.js` 描画 / `items.js` 経験値・宝箱・ドラッグ / `battle.js` 戦闘 / `main.js` 入力・起動
- `data/dictionary.json` 拡張辞書(約6.9万語)/ `data/proper-nouns.json` 固有名詞 / `data/monsters.json` モンスター / `data/stages.json` エリア・能力・追加効果・ボス名 / `data/balance.json` ダメージ倍率(サーバーで動かすと内蔵値を上書きします)

## ライセンス
辞書データは SudachiDict (Apache License 2.0) から抽出しています。配布時は表記と
ライセンス文(https://www.apache.org/licenses/LICENSE-2.0)を同梱してください。

## 追加辞書(ライセンス注意)
- `data/dictionary-goi.json` は「日本語教育語彙表 Ver1.1」(名詞)から作っています。利用規約は
  「研究・教育のための利用に限定」「二次配布はご遠慮ください」です。
  ゲームを公開・配布する場合は、このファイルを外してください(無くても動きます)。
- 国名は「国及び地域名一覧」(JSPS)を参考に、共和国・連邦などを省いて `data/dictionary.json` に入れています。
