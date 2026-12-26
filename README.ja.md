# @shuji-bonji/experiential-manual-model

[English](./README.md) | **日本語**

画面や機器の操作を体験しながら学べる「体験型操作マニュアル」の共通データモデルです。作成ツールと閲覧ソフトがこの形でデータを読み書きし、S1000D のデータモジュールへの変換は別のパッケージ（`s1000d-writer-mcp`）が行います。このパッケージ自体は S1000D に依存せず、S1000D の用語も使いません。

## 入っているもの

| 内容 | 場所 |
|---|---|
| TypeScript の型（`Manual` / `Topic` / `TopicGroup` / `Step` / `Screen` / `Hotspot` / `Transition` / `Asset` / `Scope` / `Admonition` / `Term`） | `src/types.ts` |
| JSON Schema（draft 2020-12） | `schema/manual.schema.json`（`@shuji-bonji/experiential-manual-model/schema/manual.schema.json` でも読めます） |
| 検査 `validateManual(json)` — 形の誤り・参照切れ・id の重複を `errors`、到達できない画面や未使用の素材を `warnings` で返します。実行時の依存はありません | `src/validate.ts` |
| 2021 年の作品 [experience_based_operation_explanation](https://github.com/shuji-bonji/experience_based_operation_explanation) の `JSON.json` を読む `fromLegacyJson(json)` | `src/legacy.ts` |
| 手順の番号（1、1.1、…）を組み立てる `numberSteps(steps)` | `src/number.ts` |
| 目次を組み立てる `tableOfContents(manual)`（まとまりの見出しと、その下に並ぶ Topic を、表示する順で返します） | `src/toc.ts` |
| 券売機の例 | `examples/kenbaiki.manual.json` |

## モデル

```mermaid
classDiagram
  class Manual { id; title; version; language; scopes; topics; topicGroups; assets; glossary }
  class TopicGroup { id; title; topicRefs }
  class Topic { id; kind; title; summary; blocks; steps; screens; startScreenRef; prerequisites }
  class Prerequisites { conditions; personnel; references; equipment; supplies; spares; safety }
  class Step { id; text; targetRef; expected; admonitions; assetRefs; scopeRefs; next; question; answers; children }
  class Screen { id; caption; assetRef; description; admonitions; hotspots; capture }
  class Hotspot { id; label; description; callout; shape; coords; action; transition; capture }
  class Transition { to; condition; when; label }
  class Asset { id; kind; source; display; alt }
  class AssetFile { path; data; mediaType; hash; width; height }
  class Scope { id; property; values; displayText }
  Manual --> Topic
  Manual --> TopicGroup
  Manual --> Asset
  Asset --> AssetFile
  Manual --> Scope
  Topic --> Step
  Topic --> Screen
  Topic --> Prerequisites
  Screen --> Hotspot
  Hotspot --> Transition
  Step --> Transition
```

- `Topic.kind` は `description`（説明文）、`procedure`（手順）、`screenFlow`（画面と遷移）、`troubleshooting`（問いと答えで進む）の 4 つです。
- `Hotspot.coords` は HTML の `<area>` と同じ書き方です（`rect` は `[x1, y1, x2, y2]`、`circle` は `[cx, cy, r]`、`poly` は `[x1, y1, x2, y2, …]`）。
- `Scope` は「この機種」「屋外設置」のような適用範囲です。`Topic` / `Step` / `Block` / `Screen` が `scopeRefs` で参照します。
- `Screen` の画像はスクリーンショットに限りません。操作パネルの写真や分解図の上にホットスポットを置くこともできます。
- `Asset.source` が原本、`Asset.display` が表示用の変換物です（3D の原本 JT と表示用の glTF、など）。
- `AssetFile` は `path`（マニュアルの JSON からの相対パスか URL）と `data`（内容を埋め込む data URL）のどちらか一方を必ず持ちます。`width` / `height` は画像の元の大きさ（ピクセル）で、表示の縮尺に合わせてホットスポットの座標を変換するときに使います。
- `Screen.capture`（撮った URL・表示領域の大きさ・日時）と `Hotspot.capture`（CSS セレクター）は、Web アプリの画面を撮り直すときの手がかりです。どちらも任意です。
- `Topic.prerequisites` は、手順（`procedure`）と困ったとき（`troubleshooting`）の作業前の要件です。区分は 7 つあります: `conditions`（作業を始める条件）、`personnel`（人員）、`references`（参照する文書）、`equipment`（試験器材・工具）、`supplies`（材料・消耗品）、`spares`（予備品）、`safety`（作業全体にかかる警告・注意・備考）。どれも任意です。`equipment`・`supplies`・`spares` の品目は `{ name, quantity?, unit?, partNumber?, manufacturerCode?, natoStockNumber?, note? }` です。`natoStockNumber` は 13 桁の NATO 物品番号（NSN）で、`6850-00-181-7933` のようにハイフンで区切って書けます。
- `Hotspot.label` には名前だけを書きます。説明は `description` に、図の引き出し線の番号は `callout` に書きます。
- `Manual.topicGroups` は目次のまとまりです（任意）。まとまり 1 つは `{ id, title, topicRefs }` で、`title` が目次の見出し、`topicRefs` がその下に並べる Topic の id です。Topic の本体は `topics` に置いたままにします。まとまりは 1 段だけで、1 つの Topic が入れるまとまりは 1 つまでです。目次の順は `tableOfContents` が組み立てます。
- 手順の番号は保存しません。`numberSteps` で表示時に組み立てます。

## 使い方

```ts
import { readFileSync } from 'node:fs';
import { validateManual, fromLegacyJson, numberSteps, tableOfContents, type Manual } from '@shuji-bonji/experiential-manual-model';

const manual = JSON.parse(readFileSync('kenbaiki.manual.json', 'utf8')) as Manual;
const result = validateManual(manual);
if (!result.ok) console.error(result.errors);   // [{ path: '/topics/1/screens/0/hotspots/0/transition/to', message: '…' }]
console.log(result.warnings);                   // 到達できない画面、未使用の素材・適用範囲

// 2021 年の JSON.json を読む
const { manual: converted, warnings } = fromLegacyJson(JSON.parse(readFileSync('JSON.json', 'utf8')));

// 手順の番号
for (const { number, step } of numberSteps(manual.topics[2].steps!)) console.log(number, step.text);

// 目次（まとまりの見出しと、その下の Topic）
for (const { group, topics } of tableOfContents(manual)) console.log(group?.title ?? '（見出しなし）', topics.map((t) => t.title));
```

### 目次のまとまり

`topicGroups` を書くと、Topic を見出しの付いたまとまりに分けて目次に出せます。

```json
"topicGroups": [
  { "id": "grp-use", "title": "使い方", "topicRefs": ["topic-overview", "topic-buy"] },
  { "id": "grp-maintenance", "title": "保守と困ったとき", "topicRefs": ["topic-open-door", "topic-no-ticket"] }
]
```

`tableOfContents(manual)` は、目次を上から表示する順に、区切り（`{ group?, topics }`）の配列で返します。

| 場合 | `tableOfContents` の結果 | `validateManual` の結果 |
|---|---|---|
| `topicGroups` が無い、または空の配列 | 見出しの無い区切り 1 つに、すべての Topic が `topics` の順で入ります | 何も出しません |
| `topicGroups` がある | まとまりが `topicGroups` の順に、Topic が `topicRefs` の順に並びます | 何も出しません |
| どのまとまりにも入っていない Topic がある | 見出しの無い区切りとして、先頭に `topics` の順で並びます | 警告 |
| Topic の無いまとまりがある | `topics` が空の区切りとして返します | 警告 |
| `topicRefs` に、Topic の id でない値がある | その値を読み飛ばします | 誤り |
| 同じ Topic が 2 回書かれている（別のまとまりでも、同じまとまりでも） | 最初に書かれた場所にだけ並べます | 誤り |

## 2021 年の JSON との対応

| 2021 年の `JSON.json` | このモデル |
|---|---|
| `purchaseTypes[]`（README では `displayAreas[]`） | `Topic`（`kind: "screenFlow"`） |
| `titleID` / `title` / `description` | `Topic.id` / `title` / `summary` |
| `screens[]` の `screenID`（または `screenId`）/ `caption` / `description` / `imageUrl` | `Screen.id`（話題の id を接頭辞にして一意にする）/ `caption` / `description` / `assetRef` |
| `supplementaryExplanation` | `Screen.admonitions[{ level: "note" }]` |
| `buttons[]` の `name` / `shape` / `coords` / `destination`（または `screenTransitionDestination`） | `Hotspot.label` / `shape` / `coords` / `transition.to` |

`rect` の `coords` に 5 つ目の値が付いた button が 2 件あります。`fromLegacyJson` は捨てて `warnings` に書きます。

## 開発

```sh
npm install
npm test          # 検査・変換・JSON Schema（ajv は開発時だけの依存）
npm run build
```

## ライセンス

MIT
