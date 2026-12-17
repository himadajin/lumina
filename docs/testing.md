# LUMINA の検証手順

## 再現手順

[README の起動手順](../README.md)で依存関係を入れる。ブラウザを使わない検査は次のとおり。

```sh
npm run check
npm run format:check
npm run opening
npm run balance
npm run recovery
npm run portable
```

ブラウザ試験では、ローカルにインストールした Chrome を使う。`npm run engines` には Playwright と同じバージョンの WebKit と Firefox が必要なので、初回は `npx playwright install webkit firefox` を実行する。開発サーバーをポート5173で起動し、別のターミナルで実行する。

```sh
npm run browser -- verify
npm run layout -- layouts
npm run landscapes
npm run audio
npm run stress -- stress
npm run engines
npm run verify:dist
```

通しプレイでは `npm run preview -- --host 127.0.0.1 --port 4173 --strictPort` を起動し、別のターミナルで次のいずれかを実行する。実際のプレイと同じ速さで進むため、完了まで時間がかかる。シードは毎回新しくなる。

```sh
npm run playthrough -- optics-test optics
npm run playthrough -- chain-test chain
npm run playthrough -- wealth-test wealth
```

単体版で自動攻撃を優先する場合は、`npm run portable` の後に `npm run playthrough -- portable-test idle file` を実行する。手動の照射を止めて4秒以上待ってから、強化選択だけを続けた1分間の進行も計測する。

画像、計測結果、経過ログは `output/playwright/` に保存する。開発用・本番用ともに `LUMINA_URL` で起動先を変更できる。末尾には `/` を付ける。ブラウザ試験では独立した一時プロファイルを使う。

通しプレイの完了後は、結果のディレクトリを1〜5個指定して進行グラフを生成できる。次の例では `output/progress.svg` が生成される。

```sh
node scripts/plot-runs.mjs output/playwright/optics-test output/playwright/chain-test
```

### 開発版の場面指定

`?debug=play` を指定すると通常の記録と分けて場面を作る。開発サーバーを使っても、`?debug` がなければ操作用のオブジェクトは作られない。本番ビルドと単体版ではパラメーターを無視する。

- [初期状態の蒼晶洞窟](http://127.0.0.1:5173/?debug=play&seed=12265) ・ [3倍の接写](http://127.0.0.1:5173/?debug=play&seed=12265&zoom=3) ・ [強化選択](http://127.0.0.1:5173/?debug=play&seed=16&build=mid&offer)
- [爆砕と誘爆](http://127.0.0.1:5173/?debug=play&seed=82&zone=1&build=blast) ・ [大共鳴をすぐ見る](http://127.0.0.1:5173/?debug=play&seed=12265&level=27&event=resonance) ・ [共鳴結晶を自分で砕く](http://127.0.0.1:5173/?debug=play&seed=12265&level=21&relic=resonance)
- [星海の終盤](http://127.0.0.1:5173/?debug=play&seed=4&zone=5&build=late) ・ [高密度の氷宮](http://127.0.0.1:5173/?debug=play&seed=12265&zone=3&density=1.82&level=56&build=late) ・ [星海の核](http://127.0.0.1:5173/?debug=play&seed=778&final&level=39&build=optics)
- [月光の睡蓮](http://127.0.0.1:5173/?debug=surface&stage=8) ・ [星を渡る精霊](http://127.0.0.1:5173/?debug=surface&stage=9) では `?debug=surface&stage=0` から `9` で地上の段階を選ぶ。

| 指定 | 内容 |
| --- | --- |
| `seed`、`level`、`zone`、`layer` | 乱数シード、レベル、エリア番号0〜5、先頭の層番号。層番号は0から数え、指定するとエリアより優先する |
| `build` | `start`、`mid`、`optics`、`blast`、`idle`、`late` のいずれかを指定する |
| `skills` | `skills=double:2,reflect:3,spectrum:1` のように [強化のキー](../src/game/abilities.ts)と段階を指定する。`build` より優先する |
| `event` | `tide`、`aurora`、`rain`、`resonance`、`geode`、`star` から開始時の現象を指定する |
| `relic` | `geode`、`resonance`、`star` から実際に壊す特別な結晶を指定する。外殻を壊す手順には `relic=geode` を使う |
| `zoom`、`density` | カメラの倍率0.75〜4、地形の密度係数1〜2.25 |
| `offer`、`final` | 値なしで指定する。3択から開始、または最深部から開始する |

開発版を `?debug` 付きで開き、コンソールからも場面を変更できる。

```js
LUMINA.scenario({ seed: 82, zone: 1, level: 24, build: { blast: 3, cascade: 2, resonance: 2 } })
LUMINA.state()
LUMINA.event('rain')
LUMINA.offer()
LUMINA.surface(7)
LUMINA.surface(9)
LUMINA.scenario({ seed: 778, final: true, build: 'optics', level: 39 })
LUMINA.core()
```

`core()` は最深部の封を解き、核の残り耐久力を2まで下げる確認用の操作。`npm run browser` の最深部ではこの短縮操作を使う。`npm run playthrough` は本番ビルドを使い、通常の耐久力で最初から掘り進める。

`surface(0)` から `surface(9)` で、開発用の累計光を指定した段階まで変更し、地上を開く。

## 既知の制約と未検証の範囲

- スマートフォン実機のフレームレート、発熱、消費電力、iOS Safari と Android の個別機種は未検証。デスクトップ版の WebKit と、PC 上でのタッチ操作の結果を区別している。表示速度は解像度、GPU、同時に動くアプリに左右される。
- WebGL 2 が必要。フォントのうち日本語は端末の書体を使用するため、字幅や改行位置が変わる場合がある。全画面表示はブラウザが許可する場合に利用できる。
- 保存はブラウザ内の1枠。クラウド同期と複数端末での共有は実装していない。サイトデータを消すと進行も失われる。同じ保存先を複数のタブから同時に更新すると、後から保存した状態が残る。
- 復元時は飛行中の光をまとめて受け取る。見た目だけの破片の位置、音楽の再生位置、ドラッグ中の入力は復元しない。
- 宝石の透明感と内部反射はシェーダーで近似し、大きな破片には近傍の結晶との簡易衝突を使う。全破片どうしの剛体衝突や光線ごとの多重屈折は計算していない。
- 進化の記録を追加する前に終了した探索は、強化を同時に取得したか判定できない。その時点で中断データに残っている探索の進化は復元できる。
