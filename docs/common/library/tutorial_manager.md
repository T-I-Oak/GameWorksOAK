# TutorialManager

## 概要
`TutorialManager` は、各ゲームで使用できるポータブルなチュートリアル制御モジュールです。
ゲーム固有の状態判定、ハイライト座標計算、再開処理をコールバックへ委譲し、共通側ではシナリオ進行、ツールチップ表示、暗幕マスク描画を担当します。

## 導入
各ゲームプロジェクトから、ローカルの GameWorks OAK リポジトリにある共通ライブラリを相対 import して使用します。

```javascript
import { TutorialManager } from '../../../GameWorksOAK/src/lib/core/tutorialManager.js';

const manager = new TutorialManager(scenarios, {
    onTriggerCondition: (triggerName, context) => true,
    onCalculateRect: (highlight) => ({ top: 0, left: 0, width: 0, height: 0 }),
    onActionResume: () => {},
    initialState: loadTutorialState(),
    onSaveState: (state) => saveTutorialState(state),
    nextButtonSelector: '#tutorial-next-btn'
});
```

## シナリオ構造
シナリオは配列として渡します。共通ライブラリはゲーム固有の JSON を内包しません。

```json
[
  {
    "type": "defaults",
    "highlightDefaults": {
      "shape": "rect",
      "padding": { "x": 8, "y": 6 },
      "radius": 0
    }
  },
  {
    "id": "turn-start",
    "trigger": "turnStart",
    "title": "Step Title",
    "pages": [
      {
        "message": "チュートリアルメッセージ",
        "highlight": [
          { "elementId": "target-element" }
        ]
      }
    ]
  }
]
```

## 進行状態
TutorialManager の外部 interface では、シナリオ配列上の raw index や次回開始 index を使用しません。
進行状態は、完了済みシナリオ id を持つ state として保存・復元します。

- raw index: `scenarios` 配列上の位置です。`type: "defaults"` などの非表示レコードも含み、manager 内部でのみ使用します。
- display index: 実際に表示されるシナリオだけを数えた位置です。`type: "defaults"` は含みません。
- completed: 完了済みの表示シナリオ id の配列です。

`initialState` は任意です。未指定、`null`、または不正な形式の場合、manager は初期状態として扱います。

```json
{
  "completed": ["turn-start"]
}
```

`onSaveState(state)` には、正規化済みの state を渡します。利用側はこの state をそのまま保存し、再開時に `initialState` として渡します。

```javascript
const manager = new TutorialManager(scenarios, {
    initialState: savedState,
    onSaveState: (state) => {
        savedState = state;
    }
});
```

## 表示条件と requires
`checkTrigger(triggerName, context)` または `willTrigger(triggerName, context)` を呼ぶと、manager はシナリオ配列を先頭から順に走査します。
以下をすべて満たす最初の表示シナリオだけが発火候補になります。

1. `type: "defaults"` ではない
2. `completed` に含まれていない
3. `trigger` が `triggerName` と一致する
4. `requires` が満たされている
5. `onTriggerCondition(triggerName, context)` が `true` を返す

`requires` は、そのシナリオを表示するために完了している必要があるシナリオ id の配列です。

```json
{
  "id": "joined",
  "trigger": "afterBoth",
  "requires": ["branch-a-end", "branch-b-end"]
}
```

`requires` の扱いは以下です。

- 未指定: 直前の表示シナリオを要求します。先頭の表示シナリオでは `[]` と同じ扱いです。
- `[]`: 依存なし。未完了で trigger が一致すれば発火候補になります。
- `["id-a", "id-b"]`: 指定されたすべてのシナリオが completed に含まれると発火候補になります。

`type: "defaults"` は、暗黙 `requires` の「直前の表示シナリオ」には含みません。

### 分岐と合流の例

```json
[
  { "id": "scenario-1", "trigger": "start" },
  { "id": "scenario-A2", "trigger": "screenA", "requires": ["scenario-1"] },
  { "id": "scenario-A3", "trigger": "screenADetail" },
  { "id": "scenario-B2", "trigger": "screenB", "requires": ["scenario-1"] },
  { "id": "scenario-B3", "trigger": "screenBDetail" },
  {
    "id": "scenario-4",
    "trigger": "afterBoth",
    "requires": ["scenario-A3", "scenario-B3"]
  }
]
```

この場合、`scenario-1` 完了後は `scenario-A2` と `scenario-B2` が順不同で発火可能になります。
`scenario-A3` と `scenario-B3` が両方完了すると、`scenario-4` が発火可能になります。

## defaults レコード
`type: "defaults"` のレコードは、表示対象にはなりません。進行状態にも含まれず、`trigger` 判定や `requires` 判定の対象にもなりません。

manager は `checkTrigger()` / `willTrigger()` の走査中に、配列順で defaults を蓄積します。発火した表示シナリオには、その時点までに蓄積された `highlightDefaults` を適用します。
これは進行順ではなく、シナリオ定義上の位置に基づく設定スコープです。

`highlightDefaults` 内の個別キーに `null` を指定した場合、そのキーを蓄積中の defaults から削除します。

```json
{
  "type": "defaults",
  "highlightDefaults": {
    "padding": null
  }
}
```

`highlightDefaults: null` を指定した場合、蓄積中の defaults 全体をクリアします。

```json
{
  "type": "defaults",
  "highlightDefaults": null
}
```

ハイライト設定は以下の順で解決します。後の値が前の値を上書きします。

1. `TutorialManager` の options で指定した既定値
2. 表示シナリオより前の `type: "defaults"` の `highlightDefaults`
3. 表示シナリオの `highlightDefaults`
4. ページの `highlightDefaults`
5. 個別 `highlight`

## ハイライト形状
`highlight.shape` は以下を指定できます。

- `rect`: padding 適用後の矩形を角丸矩形として描画します。
- `ellipse`: 対象矩形の縦横比を維持した楕円として描画します。
- `circle`: 対象矩形の大きい辺を直径とする真円として描画します。
- 未指定: `ellipse` と同じ扱いです。

## DOM element の自動スクロール
`elementId` を持つ DOM element ハイライトは、ページ表示前に自動で表示範囲へスクロールします。
スクロールは `scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" })` で行い、短い待ち時間の後に mask / tooltip を表示します。

複数の DOM element ハイライトがある場合は、`highlight` 配列の逆順でスクロールします。
同じスクロール範囲に複数の対象がある場合、最後にスクロールされる配列先頭の対象が優先されます。
`targetType` を持つゲーム内座標ハイライトは、DOM element の自動スクロール対象にはなりません。

## padding
`padding` と `defaultPadding` は、数値または `{ "x": number, "y": number }` で指定できます。

```json
{ "padding": 8 }
{ "padding": { "x": 12, "y": 6 } }
```

- `rect`: 左右に `x`、上下に `y` を加えます。
- `ellipse`: 横半径に `x`、縦半径に `y` を加えます。
- `circle`: 真円を保つため、`x` と `y` の大きい方を半径に加えます。

個別 `highlight.padding` が指定されていない場合は `defaultPadding` を使います。

## radius
`rect` の角丸半径は `radius` で指定できます。個別 `highlight.radius` が指定されていない場合は `defaultRadius` を使います。

`defaultRadius` 未指定時の既定値は、従来互換の `24` です。角丸なしの矩形を既定にしたい場合は `defaultRadius: 0` を指定します。

radius は padding 適用後の実効矩形サイズに合わせて、以下の範囲に丸めます。

```text
min(radius, width / 2, height / 2)
```

そのため、`radius * 2` より高さや幅が小さい場合でも、描画パスは破綻せず、カプセル形または円に近い形になります。

## 委譲オプション
- `onTriggerCondition(triggerName, context)`: トリガー条件を判定します。
- `onCalculateRect(highlight)`: ゲーム内オブジェクトなどの座標矩形を計算します。
- `onActionResume()`: チュートリアル完了後のゲーム再開処理を実行します。
- `initialState`: 再開時の進行状態を指定します。
- `onSaveState(state)`: 進行状態の保存を行います。
- `nextButtonSelector`: Next / OK ボタンを TutorialManager に管理させる場合の selector を指定します。
- `onBeforeScenario(context)`: シナリオ開始時、最初のページを表示する前の処理を実行します。
- `onBeforeShowPage(context)`: ページ表示前の処理を実行します。Promise を返した場合は解決後に表示します。
- `onAfterShowPage(context)`: ページ表示後の処理を実行します。
- `onBeforeHidePage(context)`: ページ非表示前の処理を実行します。
- `onAfterHidePage(context)`: ページ非表示後の処理を実行します。
- `onAfterScenario(context)`: シナリオ終了後の処理を実行します。
- `defaultPadding`: ハイライト余白の既定値を指定します。
- `defaultRadius`: `rect` ハイライトの角丸半径の既定値を指定します。

## ゲーム側が用意する DOM と CSS

TutorialManager を生成する前に、以下の要素をページに用意します。CSS はゲーム側のスタイルシートに記述します。[ゲーム内 UI の重なり順](../06.immersive_ui_rules.md#6-ゲーム内-ui-の重なり順)に従い、共通の `src/lib/styles/layers.css` を読み込み、暗幕と案内枠には以下の共通値を使います。

| 要素 | ゲーム側で用意するもの | ライブラリの動作 |
| --- | --- | --- |
| `canvas#tutorial-mask-canvas` | 初期状態に `state-hidden` を付け、表示時はビューポート全体を覆うように配置する。 | 暗幕とハイライトを描画し、表示・非表示を切り替える。 |
| `#tutorial-tooltip` | 初期状態に `state-hidden` を付け、ビューポートを基準に固定配置し、マスクより手前に重ねる。 | 表示・非表示を切り替え、対象に合わせて `top` と `left` を設定する。 |
| `#tutorial-title`、`#tutorial-message` | ツールチップ内に用意する。 | シナリオのタイトルとページのメッセージを設定する。 |
| `.tooltip-arrow` | 矢印を使う場合に、ツールチップの子孫に1つ置く。CSS でツールチップを基準に絶対配置し、上下それぞれの見た目を定義する。 | `left` と向きのクラスを設定する。 |
| Next / OK ボタン | 管理制御モードでは、生成時に指定する `nextButtonSelector` に一致するボタンを置く。 | クリックで進行し、非同期進行中はボタンを無効にする。 |

- `state-hidden` は、ゲーム側がマスクとツールチップの初期 HTML に指定します。ライブラリが表示時に外し、非表示時に付けます。ゲーム側の CSS では、非表示中に画面を覆ったり操作を遮ったりしないようにします。
- `state-arrow-up` はツールチップが対象の下にあるときに付きます。矢印はツールチップの上辺に置き、上向きに描画します。`state-arrow-down` はツールチップが対象の上にあるときに付きます。矢印は下辺に置き、下向きに描画します。向きのクラスはライブラリが付け替えます。
- ツールチップの位置と矢印の向きは、ページの先頭ハイライトから座標を取得できた場合に更新します。ハイライトがない場合や座標を取得できない場合は既存の位置と向きを維持します。そのようなページを使う場合、中央表示や矢印の非表示などはゲーム側で設定できます。管理制御モードではページの hook を使えます。

以下は、先頭ハイライトの座標が取得できるページ向けの最小例です。管理制御モードでは `nextButtonSelector: '#tutorial-next-btn'` を指定します。

```html
<canvas id="tutorial-mask-canvas" class="state-hidden" aria-hidden="true"></canvas>
<section id="tutorial-tooltip" class="state-hidden" aria-labelledby="tutorial-title">
    <span class="tooltip-arrow" aria-hidden="true"></span>
    <h2 id="tutorial-title"></h2>
    <p id="tutorial-message"></p>
    <button id="tutorial-next-btn" type="button">次へ</button>
</section>
```

```css
#tutorial-mask-canvas {
    position: fixed;
    inset: 0;
    width: 100%;
    height: 100%;
    z-index: var(--oak-layer-tutorial-mask);
}

#tutorial-tooltip {
    position: fixed;
    z-index: var(--oak-layer-tutorial-guide);
    box-sizing: border-box;
    width: min(20rem, calc(100vw - 20px));
    padding: 1rem;
    background: #20202b;
    color: #fff;
}

#tutorial-mask-canvas.state-hidden,
#tutorial-tooltip.state-hidden {
    display: none;
}

.tooltip-arrow {
    display: none;
    position: absolute;
    width: 12px;
    height: 12px;
    background: #20202b;
    transform: rotate(45deg);
    pointer-events: none;
}

.tooltip-arrow.state-arrow-up {
    display: block;
    top: -6px;
}

.tooltip-arrow.state-arrow-down {
    display: block;
    bottom: -6px;
}
```

### 旧版からの移行

マスクとツールチップの初期 HTML および非表示用 CSS では `.hidden` を `.state-hidden` に変更します。ゲーム側の JavaScript がこれらの要素を直接隠す場合も、新しいクラスを使います。矢印の CSS は `.arrow-up` と `.arrow-down` をそれぞれ `.state-arrow-up` と `.state-arrow-down` に置き換えます。新版のライブラリが切り替えるのは `state-*` のクラスです。

## 制御モード
移行期間中は、`nextButtonSelector` の有無で制御モードを切り替えます。

### 手動制御モード
`nextButtonSelector` 未指定時は、従来互換の手動制御モードです。

- 利用側アプリが Next / OK ボタンの click handler を登録します。
- 利用側アプリが `advanceScenario()` を直接呼びます。
- lifecycle hook の実行は保証しません。
- 既存アプリはコード変更なしで従来通り動作します。

### 管理制御モード
`nextButtonSelector` 指定時は、TutorialManager が Next / OK ボタンを管理します。

- TutorialManager が対象ボタンに click handler を1回登録します。
- 登録 handler は TutorialManager 内部の進行処理を呼びます。
- 非同期進行中は二重クリック防止のため進行中フラグを立て、対象ボタンを一時的に `disabled` にします。
- 利用側アプリは `advanceScenario()` を直接呼びません。
- 管理制御モード中に外部から `advanceScenario()` が呼ばれた場合は、二重進行を避けるため例外にします。
- lifecycle hook は管理制御モードでのみ保証します。

全アプリが管理制御モードへ移行した後は、`nextButtonSelector` 未指定時にデフォルト selector を使用する仕様へ整理する予定です。

## lifecycle hook
管理制御モードでは、ページ表示とシナリオ終了の前後に hook を指定できます。
hook は `await Promise.resolve(hook(context))` 相当で扱い、同期 / 非同期の違いを TutorialManager 側で吸収します。
hook 内で例外が発生した場合は隠蔽しません。

```javascript
const manager = new TutorialManager(scenarios, {
    nextButtonSelector: '#tutorial-next-btn',
    onBeforeScenario: async (context) => {},
    onBeforeShowPage: async (context) => {},
    onAfterShowPage: (context) => {},
    onBeforeHidePage: async (context) => {},
    onAfterHidePage: async (context) => {},
    onAfterScenario: async (context) => {}
});
```

`context` は以下を持ちます。

```javascript
{
    scenario,
    page,
    scenarioIndex,
    pageIndex,
    highlights
}
```

- `scenario`: 表示中のシナリオオブジェクトです。
- `page`: 表示対象または進行元のページオブジェクトです。
- `scenarioIndex`: 表示シナリオだけを数えた display index です。
- `pageIndex`: シナリオ内のページ index です。
- `highlights`: defaults、シナリオ、ページ、個別 highlight を解決したハイライト配列です。

hook の実行順は以下です。

1. `onBeforeScenario`
2. `onBeforeShowPage`
3. mask / tooltip 表示
4. `onAfterShowPage`
5. OK / Next ボタンクリック
6. `onBeforeHidePage`
7. mask / tooltip 削除
8. `onAfterHidePage`
9. 次ページがある場合は `onBeforeShowPage` へ進む
10. シナリオが完了した場合は `onAfterScenario`

`onBeforeScenario` と `onAfterScenario` は、1つの表示シナリオにつき1回だけ呼ばれます。
ページ切り替え時は、現在ページの `onBeforeHidePage` / `onAfterHidePage` を実行してから、次ページの `onBeforeShowPage` / `onAfterShowPage` を実行します。
`resetTutorial()` で表示中の tutorial UI を閉じる場合は、現在ページの `onBeforeHidePage` / `onAfterHidePage` を実行します。

## スタイル
マスクとハイライトの見た目は、ゲーム側の `:root` に指定する CSS カスタムプロパティで調整できます。指定は任意です。

- `--tutorial-mask-color`
- `--tutorial-highlight-stroke`
- `--tutorial-highlight-shadow`
- `--tutorial-highlight-shadow-blur`

## 設計意図
共通モジュールはチュートリアルの進行制御だけを扱います。
盤面、キャラクター、ゲーム内座標などのプロジェクト固有ロジックは、必ず委譲ハンドラ側に分離してください。
