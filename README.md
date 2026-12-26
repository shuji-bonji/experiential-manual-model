# @shuji-bonji/experiential-manual-model

**English** | [日本語](./README.ja.md)

A common data model for "experiential operation manuals", which let you learn how to operate a screen or a device by trying it out. The authoring tool and the viewer read and write data in this form; conversion to S1000D® data modules is done by a separate package (`s1000d-writer-mcp`). This package itself does not depend on S1000D and does not use S1000D terminology.

## What is included

| Content | Location |
|---|---|
| TypeScript types (`Manual` / `Topic` / `TopicGroup` / `Step` / `Screen` / `Hotspot` / `Transition` / `Asset` / `Scope` / `Admonition` / `Term`) | `src/types.ts` |
| JSON Schema (draft 2020-12) | `schema/manual.schema.json` (also readable as `@shuji-bonji/experiential-manual-model/schema/manual.schema.json`) |
| Validation `validateManual(json)` — returns shape errors, broken references and duplicate ids in `errors`, and unreachable screens and unused assets in `warnings`. It has no runtime dependencies | `src/validate.ts` |
| `fromLegacyJson(json)`, which reads the `JSON.json` of the 2021 work [experience_based_operation_explanation](https://github.com/shuji-bonji/experience_based_operation_explanation) | `src/legacy.ts` |
| `numberSteps(steps)`, which builds procedure numbers (1, 1.1, …) | `src/number.ts` |
| `tableOfContents(manual)`, which builds the table of contents (group headings and the topics under each, in display order) | `src/toc.ts` |
| Ticket machine example | `examples/kenbaiki.manual.json` |

## Model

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

- `Topic.kind` has 4 values: `description` (explanatory text), `procedure` (a procedure), `screenFlow` (screens and transitions) and `troubleshooting` (proceeds by question and answer).
- `Hotspot.coords` uses the same notation as the HTML `<area>` element (`rect` is `[x1, y1, x2, y2]`, `circle` is `[cx, cy, r]`, `poly` is `[x1, y1, x2, y2, …]`).
- `Scope` is a range of applicability such as "this model" or "outdoor installation". `Topic` / `Step` / `Block` / `Screen` refer to it through `scopeRefs`.
- The image of a `Screen` does not have to be a screenshot. Hotspots can also be placed on a photo of a control panel or on an exploded-view drawing.
- `Asset.source` is the original, and `Asset.display` is the derived form used for display (for example, an original JT 3D model and a glTF for display).
- An `AssetFile` has either `path` (a path relative to the manual JSON, or a URL) or `data` (a data URL that embeds the content). `width` / `height` give the original size of an image in pixels, used to scale hotspot coordinates to the displayed size.
- `Screen.capture` (the URL, viewport size and time of the capture) and `Hotspot.capture` (a CSS selector) are hints for re-capturing the screens of a web application. Both are optional.
- `Topic.prerequisites` holds what a `procedure` or `troubleshooting` topic needs before the work starts, in seven groups: `conditions` (what must be true before starting), `personnel`, `references` (documents to refer to), `equipment` (test equipment and tools), `supplies` (materials and consumables), `spares` (replacement parts) and `safety` (warnings, cautions and notes that apply to the whole task). All of them are optional. An item of `equipment`, `supplies` or `spares` is `{ name, quantity?, unit?, partNumber?, manufacturerCode?, natoStockNumber?, note? }`; `natoStockNumber` is the 13-digit NATO stock number, which may be written with hyphens (`6850-00-181-7933`).
- `Hotspot.label` is the name only. Put the explanation in `description` and the callout number of the figure in `callout`.
- `Manual.topicGroups` (optional) groups topics under headings in the table of contents. A group is `{ id, title, topicRefs }`: `title` is the heading and `topicRefs` lists the ids of the topics shown under it. The topics themselves stay in `topics`. Groups have one level only, and a topic can belong to at most one group. `tableOfContents` builds the display order.
- Procedure numbers are not stored. `numberSteps` builds them at display time.

## Usage

```ts
import { readFileSync } from 'node:fs';
import { validateManual, fromLegacyJson, numberSteps, tableOfContents, type Manual } from '@shuji-bonji/experiential-manual-model';

const manual = JSON.parse(readFileSync('kenbaiki.manual.json', 'utf8')) as Manual;
const result = validateManual(manual);
if (!result.ok) console.error(result.errors);   // [{ path: '/topics/1/screens/0/hotspots/0/transition/to', message: '…' }]
console.log(result.warnings);                   // unreachable screens, unused assets and scopes

// Read the 2021 JSON.json
const { manual: converted, warnings } = fromLegacyJson(JSON.parse(readFileSync('JSON.json', 'utf8')));

// Procedure numbers
for (const { number, step } of numberSteps(manual.topics[2].steps!)) console.log(number, step.text);

// Table of contents (group headings and the topics under each)
for (const { group, topics } of tableOfContents(manual)) console.log(group?.title ?? '(no heading)', topics.map((t) => t.title));
```

### Topic groups

With `topicGroups`, the table of contents shows topics under headings.

```json
"topicGroups": [
  { "id": "grp-use", "title": "使い方", "topicRefs": ["topic-overview", "topic-buy"] },
  { "id": "grp-maintenance", "title": "保守と困ったとき", "topicRefs": ["topic-open-door", "topic-no-ticket"] }
]
```

`tableOfContents(manual)` returns the table of contents as an array of sections (`{ group?, topics }`) in display order.

| Case | Result of `tableOfContents` | Result of `validateManual` |
|---|---|---|
| `topicGroups` is absent or an empty array | One section without a heading holds every topic in the order of `topics` | Nothing |
| `topicGroups` is present | Groups follow the order of `topicGroups`, and topics follow the order of `topicRefs` | Nothing |
| A topic is in no group | It goes into a section without a heading, placed first, in the order of `topics` | Warning |
| A group has no topics | It is returned as a section whose `topics` is empty | Warning |
| `topicRefs` holds a value that is not a topic id | The value is skipped | Error |
| The same topic is listed twice (in two groups or in one) | It is placed only where it is listed first | Error |

## Mapping from the 2021 JSON

| 2021 `JSON.json` | This model |
|---|---|
| `purchaseTypes[]` (`displayAreas[]` in its README) | `Topic` (`kind: "screenFlow"`) |
| `titleID` / `title` / `description` | `Topic.id` / `title` / `summary` |
| `screenID` (or `screenId`) / `caption` / `description` / `imageUrl` in `screens[]` | `Screen.id` (made unique by prefixing the topic id) / `caption` / `description` / `assetRef` |
| `supplementaryExplanation` | `Screen.admonitions[{ level: "note" }]` |
| `name` / `shape` / `coords` / `destination` (or `screenTransitionDestination`) in `buttons[]` | `Hotspot.label` / `shape` / `coords` / `transition.to` |

There are 2 buttons whose `rect` `coords` carry a fifth value. `fromLegacyJson` drops it and records it in `warnings`.

## Development

```sh
npm install
npm test          # validation, conversion, JSON Schema (ajv is a dev-only dependency)
npm run build
```

## License

MIT
