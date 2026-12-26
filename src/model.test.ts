import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import Ajv2020 from 'ajv/dist/2020.js';
import { fromLegacyJson } from './legacy.js';
import { findStepByNumber, numberSteps } from './number.js';
import { tableOfContents } from './toc.js';
import type { Manual } from './types.js';
import { assertManual, validateManual } from './validate.js';

const read = (rel: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(rel, import.meta.url)), 'utf8')) as unknown;
const example = read('../examples/kenbaiki.manual.json') as Manual;
const legacy = read('../tests/fixtures/experience_based_operation_explanation.JSON.json');
const schema = read('../schema/manual.schema.json') as object;

const ajv = new Ajv2020({ allErrors: true, strict: true });
const schemaValidate = ajv.compile(schema);

describe('券売機の例', () => {
  it('validateManual と JSON Schema の両方を通り、警告も無い', () => {
    const r = validateManual(example);
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
    expect(r.ok).toBe(true);
    expect(schemaValidate(example), JSON.stringify(schemaValidate.errors)).toBe(true);
  });
  it('4 種類の話題を持つ', () => {
    expect(example.topics.map((t) => t.kind)).toEqual([
      'description',
      'screenFlow',
      'procedure',
      'troubleshooting',
    ]);
  });
  it('手順の番号を組み立てる', () => {
    const steps = example.topics.find((t) => t.kind === 'procedure')!.steps!;
    expect(numberSteps(steps).map((n) => `${n.number}:${n.step.id}`)).toEqual([
      '1:stp-open-1',
      '1.1:stp-open-1-1',
      '1.2:stp-open-1-2',
      '1.3:stp-open-1-3',
      '2:stp-open-2',
      '3:stp-open-3',
    ]);
    expect(findStepByNumber(steps, '1.2')?.text).toBe('取っ手を引く。');
    expect(numberSteps(steps).find((n) => n.number === '1.1')?.depth).toBe(1);
  });
});

describe('validateManual の検査', () => {
  const clone = () => JSON.parse(JSON.stringify(example)) as Manual;

  it('参照切れを errors にする（transition.to / assetRef / scopeRefs / startScreenRef）', () => {
    const m = clone();
    m.topics[1].screens![0].hotspots[0].transition!.to = 'scr-nowhere';
    m.topics[0].blocks![1].children![0].assetRef = 'img-missing';
    m.topics[2].scopeRefs = ['scope-missing'];
    m.topics[1].startScreenRef = 'scr-nowhere';
    const r = validateManual(m);
    expect(r.ok).toBe(false);
    expect(r.errors.map((e) => e.message)).toEqual([
      'transition target "scr-nowhere" is not a screen or step id',
      'asset "img-missing" is not defined in assets',
      'startScreenRef "scr-nowhere" is not a screen of this topic',
      'scope "scope-missing" is referenced but not defined',
    ]);
    expect(r.errors[0].path).toBe('/topics/1/screens/0/hotspots/0/transition/to');
  });

  it('id の重複、coords の長さ、列挙に無い値、必須項目の欠け', () => {
    const m = clone();
    m.topics[1].screens![1].id = 'scr-top';
    m.topics[1].screens![0].hotspots[0].coords = [1, 2, 3, 4, 5];
    (m.topics[3] as { kind: string }).kind = 'faq';
    delete (m.topics[2].steps![0] as { text?: string }).text;
    const r = validateManual(m);
    const msgs = r.errors.map((e) => e.message);
    expect(msgs.some((x) => x.startsWith('duplicate id "scr-top"'))).toBe(true);
    expect(msgs).toContain('rect needs 4 numbers [x1, y1, x2, y2], got 5');
    expect(msgs).toContain(
      'kind must be one of description / procedure / screenFlow / troubleshooting',
    );
    expect(msgs).toContain('text is required');
    // JSON Schema も同じものを弾く（additionalProperties: false と if/then）
    expect(schemaValidate(m)).toBe(false);
  });

  it('到達できない画面と未使用の素材・適用範囲は warnings', () => {
    const m = clone();
    m.topics[1].screens!.push({ id: 'scr-lonely', assetRef: 'img-top', hotspots: [] });
    m.assets!.push({ id: 'img-unused', kind: 'image', source: { path: 'x.png' } });
    m.scopes!.push({
      id: 'scope-unused',
      property: 'model',
      values: ['MV-70'],
      displayText: 'MV-70',
    });
    const r = validateManual(m);
    expect(r.ok).toBe(true);
    expect(r.warnings.map((w) => w.message)).toEqual([
      'asset "img-unused" is not used',
      'scope "scope-unused" is not used',
      'screen "scr-lonely" cannot be reached from "scr-top"',
    ]);
  });

  it('0.2.0 の追加: AssetFile は path か data のどちらかが要り、width / height は 1 以上の整数', () => {
    const m = clone();
    // 0.1.0 の形（path だけ）はそのまま通る
    expect(validateManual(m).ok).toBe(true);
    // data だけでも通る
    m.assets![0].source = { data: 'data:image/png;base64,iVBORw0KGgo=', width: 1280, height: 1024 };
    expect(validateManual(m).errors).toEqual([]);
    expect(schemaValidate(m), JSON.stringify(schemaValidate.errors)).toBe(true);
    // path も data も無い、data が data URL でない、width が 0 → errors
    m.assets![0].source = { mediaType: 'image/png' };
    m.assets![1].source = { data: 'img/x.png' };
    m.assets![2].source = { path: 'img/payment.png', width: 0, height: 1.5 };
    const r = validateManual(m);
    expect(r.errors.map((e) => `${e.path}: ${e.message}`)).toEqual([
      '/assets/0/source: either path or data is required',
      '/assets/1/source/data: data must be a data URL ("data:…")',
      '/assets/2/source/width: width must be an integer of at least 1',
      '/assets/2/source/height: height must be an integer of at least 1',
    ]);
    expect(schemaValidate(m)).toBe(false);
  });

  it('0.2.0 の追加: Screen.capture / Hotspot.capture / Admonition.title', () => {
    const m = clone();
    const screen = m.topics[1].screens![0];
    expect(screen.capture).toEqual({
      url: 'https://example.com/kenbaiki/top',
      viewport: { width: 1280, height: 1024 },
      capturedAt: '2026-11-08T03:30:00+09:00',
    });
    expect(screen.hotspots[0].capture).toEqual({ selector: '#btn-transfer' });
    expect(m.topics[2].steps![0].admonitions![0].title).toBe('扉の重さ');
    // url が無い、viewport の height が無い、capturedAt の形、selector が無い、title が文字列でない
    screen.capture = {
      viewport: { width: 1280 },
      capturedAt: '2026-11-08 03:30',
    } as unknown as NonNullable<typeof screen.capture>;
    screen.hotspots[0].capture = {} as { selector: string };
    (m.topics[2].steps![0].admonitions![0] as { title: unknown }).title = 1;
    const r = validateManual(m);
    expect(r.errors.map((e) => `${e.path}: ${e.message}`)).toEqual([
      '/topics/1/screens/0/capture/url: url is required',
      '/topics/1/screens/0/capture/viewport/height: height is required',
      '/topics/1/screens/0/capture/capturedAt: capturedAt must be an ISO 8601 date-time',
      '/topics/1/screens/0/hotspots/0/capture/selector: selector is required',
      '/topics/2/steps/0/admonitions/0/title: title must be a string',
    ]);
    expect(schemaValidate(m)).toBe(false);
  });

  it('0.3.0 の項目（prerequisites、Hotspot.description / callout）を検査する', () => {
    const m = clone();
    const topic = m.topics[2];
    expect(Object.keys(topic.prerequisites!)).toEqual([
      'conditions',
      'personnel',
      'references',
      'equipment',
      'supplies',
      'safety',
    ]);
    expect(topic.prerequisites!.safety!.map((a) => a.level)).toEqual(['warning', 'caution']);
    expect(m.topics[1].screens![0].hotspots[0]).toMatchObject({
      label: '乗換案内から購入',
      description: '乗る駅と降りる駅から、きっぷを選ぶ',
      callout: '1',
    });
    // 0.3.0 の項目が無い 0.2.0 の JSON は、そのまま通る
    const old = clone();
    delete old.topics[2].prerequisites;
    delete old.topics[1].screens![0].hotspots[0].description;
    delete old.topics[1].screens![0].hotspots[0].callout;
    expect(validateManual(old)).toMatchObject({ ok: true, warnings: [] });
    expect(schemaValidate(old)).toBe(true);

    const pre = topic.prerequisites!;
    pre.conditions![1].topicRef = 'topic-nowhere';
    (pre.conditions![0] as { text?: string }).text = undefined;
    pre.personnel![0].count = 0;
    (pre.references![0] as { title?: string }).title = undefined;
    (pre.equipment![0] as { name?: string }).name = undefined;
    (pre.supplies![0] as { quantity: unknown }).quantity = 2;
    (pre.safety![0] as { level: string }).level = 'danger';
    (m.topics[1].screens![0].hotspots[0] as { callout: unknown }).callout = 1;
    // 説明の Topic に置いた prerequisites は、表示する場所が無いので警告
    m.topics[0].prerequisites = { conditions: [{ text: '電源が入っていること。' }] };
    const r = validateManual(m);
    expect(r.errors.map((e) => `${e.path}: ${e.message}`)).toEqual([
      '/topics/1/screens/0/hotspots/0/callout: callout must be a string',
      '/topics/2/prerequisites/conditions/0/text: text is required',
      '/topics/2/prerequisites/personnel/0/count: count must be an integer of at least 1',
      '/topics/2/prerequisites/references/0/title: title is required',
      '/topics/2/prerequisites/equipment/0/name: name is required',
      '/topics/2/prerequisites/supplies/0/quantity: quantity must be a string',
      '/topics/2/prerequisites/safety/0/level: level must be one of warning / caution / note',
      '/topics/2/prerequisites/conditions/1/topicRef: topicRef "topic-nowhere" is not a topic id',
    ]);
    expect(r.warnings.map((w) => `${w.path}: ${w.message}`)).toEqual([
      '/topics/0/prerequisites: prerequisites are shown only for procedure and troubleshooting topics',
    ]);
    expect(schemaValidate(JSON.parse(JSON.stringify(m)))).toBe(false);
  });

  it('0.4.0 の項目（品目の natoStockNumber）を検査する', () => {
    const m = clone();
    const supplies = m.topics[2].prerequisites!.supplies!;
    // ハイフンで区切った形と、数字だけの形のどちらも通る
    supplies[0].natoStockNumber = '7920-00-140-0869';
    m.topics[2].prerequisites!.equipment![0].natoStockNumber = '5120001234567';
    expect(validateManual(m)).toMatchObject({ ok: true, warnings: [] });
    expect(schemaValidate(m)).toBe(true);

    supplies[0].natoStockNumber = '7920-00-140-869';
    (m.topics[2].prerequisites!.equipment![0] as { natoStockNumber: unknown }).natoStockNumber =
      5120001234567;
    const r = validateManual(m);
    expect(r.errors.map((e) => `${e.path}: ${e.message}`)).toEqual([
      '/topics/2/prerequisites/equipment/0/natoStockNumber: natoStockNumber must be a string',
      '/topics/2/prerequisites/supplies/0/natoStockNumber: natoStockNumber must be 13 digits, optionally written as 4-2-3-4 with hyphens (e.g. "6850-00-181-7933")',
    ]);
    expect(schemaValidate(JSON.parse(JSON.stringify(m)))).toBe(false);
  });

  it('0.5.0 の項目（目次のまとまり topicGroups）を検査する', () => {
    const base = (): Manual => structuredClone(example);
    const paths = (issues: Array<{ path: string }>) => issues.map((i) => i.path);

    // 券売機の例は 2 つのまとまりを持ち、誤りも警告も無い（先頭のテスト）。無くても通る
    const none = base();
    delete none.topicGroups;
    expect(validateManual(none)).toMatchObject({ ok: true, warnings: [] });
    expect(schemaValidate(none)).toBe(true);

    // Topic の id でない参照、2 つのまとまりに入った Topic、同じまとまりに 2 回書いた Topic は誤り
    const bad = base();
    bad.topicGroups![0].topicRefs.push('no-such-topic', 'topic-open-door', 'topic-overview');
    const r = validateManual(bad);
    expect(paths(r.errors)).toEqual([
      '/topicGroups/0/topicRefs/2',
      '/topicGroups/0/topicRefs/4',
      '/topicGroups/1/topicRefs/0',
    ]);
    expect(r.errors[0].message).toBe('topicRef "no-such-topic" is not a topic id');
    expect(r.errors[2].message).toBe(
      'topic "topic-open-door" is already in a group (at /topicGroups/0/topicRefs/3)',
    );

    // Topic の無いまとまりと、どのまとまりにも入らない Topic は警告
    const loose = base();
    loose.topicGroups![1].topicRefs = [];
    const w = validateManual(loose);
    expect(w.ok).toBe(true);
    expect(paths(w.warnings)).toEqual(['/topicGroups/1/topicRefs', '/topics/2', '/topics/3']);
    expect(schemaValidate(loose)).toBe(true);

    // 空の配列は、まとまりを使っていないのと同じ（警告を出さない）
    const empty = base();
    empty.topicGroups = [];
    expect(validateManual(empty)).toMatchObject({ ok: true, warnings: [] });

    // 形の誤り: id・title・topicRefs が無い、id がほかの id と重なる、余分な項目
    const shape = base() as unknown as { topicGroups: unknown[] };
    shape.topicGroups = [
      { id: 'g1', title: '', topicRefs: ['topic-overview'] },
      { id: 'topic-buy', title: 'x', topicRefs: ['topic-buy'] },
      { id: 'g3', title: 'x' },
      'not-an-object',
    ];
    const s = validateManual(shape);
    expect(paths(s.errors)).toEqual([
      '/topicGroups/0/title',
      '/topicGroups/1/id',
      '/topicGroups/2/topicRefs',
      '/topicGroups/3',
    ]);
    expect(schemaValidate(shape)).toBe(false);
    const extra = base() as unknown as { topicGroups: Array<Record<string, unknown>> };
    extra.topicGroups[0].children = [];
    expect(schemaValidate(extra)).toBe(false);
  });

  it('オブジェクトでなければ 1 つの error、assertManual は投げる', () => {
    expect(validateManual('x').errors).toHaveLength(1);
    expect(() => assertManual({})).toThrow(/Invalid manual/);
    expect(assertManual(example)).toBe(example);
  });
});

describe('tableOfContents（目次の組み立て）', () => {
  const shape = (m: Manual) =>
    tableOfContents(m).map((s) => [s.group?.title ?? null, s.topics.map((t) => t.id)]);

  it('まとまりの順に、その中は topicRefs の順に並べる', () => {
    expect(shape(example)).toEqual([
      ['使い方', ['topic-overview', 'topic-buy']],
      ['保守と困ったとき', ['topic-open-door', 'topic-no-ticket']],
    ]);
    const swapped = structuredClone(example);
    swapped.topicGroups!.reverse();
    swapped.topicGroups![1].topicRefs.reverse();
    expect(shape(swapped)).toEqual([
      ['保守と困ったとき', ['topic-open-door', 'topic-no-ticket']],
      ['使い方', ['topic-buy', 'topic-overview']],
    ]);
  });

  it('topicGroups が無いか空なら、見出しの無い区切り 1 つに topics の順で入れる', () => {
    const all = [[null, ['topic-overview', 'topic-buy', 'topic-open-door', 'topic-no-ticket']]];
    const none = structuredClone(example);
    delete none.topicGroups;
    expect(shape(none)).toEqual(all);
    none.topicGroups = [];
    expect(shape(none)).toEqual(all);
  });

  it('どのまとまりにも入らない Topic は先頭に置き、Topic の無いまとまりも返す', () => {
    const m = structuredClone(example);
    m.topicGroups![0].topicRefs = ['topic-buy'];
    m.topicGroups![1].topicRefs = [];
    expect(shape(m)).toEqual([
      [null, ['topic-overview', 'topic-open-door', 'topic-no-ticket']],
      ['使い方', ['topic-buy']],
      ['保守と困ったとき', []],
    ]);
  });

  it('Topic の id でない参照と、2 回目に書かれた Topic は読み飛ばす', () => {
    const m = structuredClone(example);
    m.topicGroups![0].topicRefs = ['topic-overview', 'no-such-topic', 'topic-overview'];
    m.topicGroups![1].topicRefs = ['topic-overview', 'topic-open-door', 'topic-no-ticket'];
    expect(shape(m)).toEqual([
      [null, ['topic-buy']],
      ['使い方', ['topic-overview']],
      ['保守と困ったとき', ['topic-open-door', 'topic-no-ticket']],
    ]);
  });
});

describe('fromLegacyJson（2021 年の JSON.json）', () => {
  it('5 つの話題と 79 画面を読み、検査に通る。coords の余分な値は警告になる', () => {
    const { manual, warnings } = fromLegacyJson(legacy, {
      id: 'kenbaiki-2021',
      title: '指定席券売機の操作説明',
    });
    expect(manual.topics).toHaveLength(5);
    expect(manual.topics.every((t) => t.kind === 'screenFlow')).toBe(true);
    expect(manual.topics.reduce((n, t) => n + (t.screens?.length ?? 0), 0)).toBe(79);
    expect(
      manual.topics.reduce((n, t) => n + t.screens!.reduce((m, s) => m + s.hotspots.length, 0), 0),
    ).toBe(212);
    expect(warnings.filter((w) => /extra values dropped/.test(w))).toHaveLength(2);
    const r = validateManual(manual);
    expect(r.errors).toEqual([]);
    expect(schemaValidate(manual), JSON.stringify(schemaValidate.errors)).toBe(true);
    // 補足説明は note になり、画像は asset に 1 回だけ登録される
    const withNote = manual.topics[0].screens!.find((s) => s.admonitions?.length);
    expect(withNote?.admonitions?.[0].level).toBe('note');
    const paths = manual.assets!.map((a) => a.source.path);
    expect(new Set(paths).size).toBe(paths.length);
    expect(manual.topics[0].title).toBe('乗換案内からきっぷを購入');
    expect(manual.topics[0].startScreenRef).toBe('title01/screen01');
  });
  it('README の表記（displayAreas / screenId / screenTransitionDestination）も読む', () => {
    const alt = {
      displayAreas: [
        {
          titleId: 'a1',
          title: 'A',
          screens: [
            {
              screenId: 's1',
              imageUrl: 'a.png',
              buttons: [
                {
                  name: 'next',
                  shape: 'circle',
                  screenTransitionDestination: 's2',
                  coords: [1, 2, 3],
                },
              ],
            },
            { screenId: 's2', imageUrl: 'b.png', buttons: [] },
          ],
        },
      ],
    };
    const { manual, warnings } = fromLegacyJson(alt);
    expect(warnings).toEqual([]);
    expect(manual.topics[0].screens![0].hotspots[0].transition).toEqual({ to: 'a1/s2' });
    expect(validateManual(manual).ok).toBe(true);
  });
  it('imageUrl が data URL なら source.data に入れる（0.2.0）', () => {
    const { manual } = fromLegacyJson({
      displayAreas: [
        {
          titleId: 'a1',
          title: 'A',
          screens: [
            { screenId: 's1', imageUrl: 'data:image/png;base64,iVBORw0KGgo=', buttons: [] },
            { screenId: 's2', imageUrl: 'data:image/png;base64,iVBORw0KGgo=', buttons: [] },
          ],
        },
      ],
    });
    expect(manual.assets).toHaveLength(1);
    expect(manual.assets![0].source).toEqual({ data: 'data:image/png;base64,iVBORw0KGgo=' });
    expect(validateManual(manual).errors).toEqual([]);
    expect(schemaValidate(manual), JSON.stringify(schemaValidate.errors)).toBe(true);
  });
  it('配列が無ければ投げる', () => {
    expect(() => fromLegacyJson({})).toThrow(/purchaseTypes/);
  });
});
