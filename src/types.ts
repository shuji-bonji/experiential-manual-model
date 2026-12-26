/**
 * @shuji-bonji/experiential-manual-model
 *
 * 体験型操作マニュアルの共通データモデル。作成ツール・閲覧ソフトと、S1000D への入出力（writer）が共有する。
 * S1000D の語（DMC・データモジュール・BREX・ICN・適用性）はフィールド名に使わない（DECISIONS D-01、D-09）。
 * S1000D との対応表は design/manual-model.md にあり、変換は writer 側に置く。
 */

/** マニュアル 1 冊 */
export interface Manual {
  /** 作成ツールが付ける一意の識別子（UUID を推奨） */
  id: string;
  title: string;
  version: Version;
  /** BCP 47（ja、en-US など） */
  language: string;
  description?: string;
  /** 適用範囲（この機種・この版の画面、など）。Topic / Step / Block が scopeRefs で参照する */
  scopes?: Scope[];
  topics: Topic[];
  /**
   * 目次のまとまり（任意。0.5.0 で追加）。Topic を見出しの付いたまとまりに分けて目次に出す。
   * Topic の本体は topics に置いたままで、ここには id だけを書く。目次の順は tableOfContents で組み立てる
   */
  topicGroups?: TopicGroup[];
  assets?: Asset[];
  glossary?: Term[];
}

/**
 * 目次のまとまり 1 つ（0.5.0 で追加）。見出しと、その下に並べる Topic の id。
 * まとまりは 1 段だけで、まとまりの中にまとまりは置けない。1 つの Topic が入れるまとまりは 1 つまで
 */
export interface TopicGroup {
  id: string;
  /** 目次に出す見出し */
  title: string;
  /** このまとまりに入る Topic の id。目次にはこの順で並ぶ */
  topicRefs: string[];
}

export interface Version {
  /** 版の表記（"1.0"、"2026-10" など。形式は決めない） */
  number: string;
  /** ISO 8601 の日付（YYYY-MM-DD） */
  date?: string;
  note?: string;
}

export type TopicKind = 'description' | 'procedure' | 'screenFlow' | 'troubleshooting';

/** 1 つの話題。kind によって主に使う配列が変わる */
export interface Topic {
  id: string;
  kind: TopicKind;
  title: string;
  summary?: string;
  scopeRefs?: string[];
  /** description の本文 */
  blocks?: Block[];
  /** procedure / troubleshooting の手順 */
  steps?: Step[];
  /** screenFlow の画面 */
  screens?: Screen[];
  /** screenFlow で最初に表示する画面の id */
  startScreenRef?: string;
  /** 作業前の要件。kind が procedure / troubleshooting の Topic で使う（0.3.0 で追加） */
  prerequisites?: Prerequisites;
}

/**
 * 作業を始める前に満たすこと・用意するもの（0.3.0 で追加）。区分は 7 つ。
 * 閲覧ソフトは、手順の先頭に safety（安全の要件）と残りの区分を表示する。
 */
export interface Prerequisites {
  /** 機材の状態など、作業を始める条件 */
  conditions?: PrerequisiteCondition[];
  /** 必要な人員 */
  personnel?: PersonnelRequirement[];
  /** 参照する文書 */
  references?: DocumentReference[];
  /** 試験器材・工具 */
  equipment?: RequiredItem[];
  /** 材料・消耗品 */
  supplies?: RequiredItem[];
  /** 交換する部品（予備品） */
  spares?: RequiredItem[];
  /** 作業全体にかかる警告・注意・備考 */
  safety?: Admonition[];
}

/** 作業を始める条件 */
export interface PrerequisiteCondition {
  text: string;
  /** 条件を満たす手順が別の Topic にあるとき、その Topic の id */
  topicRef?: string;
}

/** 必要な人員 */
export interface PersonnelRequirement {
  /** 役割（例: 操作員、補助者） */
  role: string;
  /** 人数（1 以上の整数） */
  count?: number;
}

/** 参照する文書 */
export interface DocumentReference {
  /** 文書の題名 */
  title: string;
  /** 文書の番号（規格や手引きの番号など） */
  code?: string;
  /** このマニュアルの中の Topic を指すとき、その id */
  topicRef?: string;
}

/** 用意するもの 1 つ（試験器材・工具、材料・消耗品、予備品に共通） */
export interface RequiredItem {
  name: string;
  /** 数量（"1"、"0.5" など。単位は unit に書く） */
  quantity?: string;
  /** 数量の単位（"本"、"L" など） */
  unit?: string;
  /** 部品番号・型番 */
  partNumber?: string;
  /** 製造者のコード */
  manufacturerCode?: string;
  /**
   * NATO 物品番号（NSN）。数字 13 桁で、"6850-00-181-7933" のように 4-2-3-4 桁をハイフンで区切って書ける（0.4.0 で追加）。
   * 元の文書が部品番号ではなく NSN で品目を示しているときに使う
   */
  natoStockNumber?: string;
  /** 補足（どの一覧の何番の品目か、など） */
  note?: string;
}

export type BlockKind = 'section' | 'para' | 'list' | 'table' | 'figure' | 'admonition';

export interface Block {
  kind: BlockKind;
  id?: string;
  title?: string;
  text?: string;
  /** list の項目 */
  items?: string[];
  ordered?: boolean;
  /** table の行（先頭行を見出しに使う） */
  rows?: string[][];
  /** figure の素材 */
  assetRef?: string;
  /** admonition の種類 */
  level?: AdmonitionLevel;
  scopeRefs?: string[];
  children?: Block[];
}

export type AdmonitionLevel = 'warning' | 'caution' | 'note';

export interface Admonition {
  level: AdmonitionLevel;
  /** 見出し（任意。0.2.0 で追加） */
  title?: string;
  text: string;
}

/** 手順の 1 段。番号は保存せず表示時に組み立てる（numberSteps） */
export interface Step {
  id: string;
  text: string;
  /** 操作対象（Hotspot.id か部品の id） */
  targetRef?: string;
  /** 操作後に起きること */
  expected?: string;
  admonitions?: Admonition[];
  assetRefs?: string[];
  scopeRefs?: string[];
  /** 次に進む先（分岐があるとき）。無ければ次の兄弟 */
  next?: Transition[];
  /** troubleshooting の問い */
  question?: string;
  /** troubleshooting の答えごとの行き先 */
  answers?: Array<{ text: string; next: Transition }>;
  children?: Step[];
}

/**
 * 画面 1 枚と、その上の操作できる場所。
 * 画像はスクリーンショットに限らない。操作パネルの写真や分解図の上にホットスポットを置いてもよい。
 */
export interface Screen {
  id: string;
  /** 表示用の短い名前（"STEP1" など） */
  caption?: string;
  assetRef: string;
  description?: string;
  admonitions?: Admonition[];
  hotspots: Hotspot[];
  scopeRefs?: string[];
  /** Web アプリの画面を撮ったときの記録（任意。0.2.0 で追加）。撮り直しと差分の検出に使う */
  capture?: ScreenCapture;
}

/** 画面を撮ったときの記録 */
export interface ScreenCapture {
  /** 撮った画面の URL */
  url: string;
  /** 撮ったときのブラウザーの表示領域の大きさ（CSS ピクセル） */
  viewport?: { width: number; height: number };
  /** 撮った日時（ISO 8601。例: 2026-11-08T03:30:00+09:00） */
  capturedAt?: string;
}

export type HotspotShape = 'rect' | 'circle' | 'poly';
export type HotspotAction = 'press' | 'input' | 'read';

/**
 * 画面上の操作できる領域。coords は HTML の <area> と同じ書き方:
 * rect [x1, y1, x2, y2]、circle [cx, cy, r]、poly [x1, y1, x2, y2, …]
 */
export interface Hotspot {
  id: string;
  /** 名前（"[Exit]"、"エンジン制御スイッチ" など）。説明は description に、図の番号は callout に書く */
  label?: string;
  /** 説明（"メイン画面に戻る" など。0.3.0 で追加） */
  description?: string;
  /** 図の引き出し線の番号・記号（"3"、"A" など。0.3.0 で追加） */
  callout?: string;
  shape: HotspotShape;
  coords: number[];
  action?: HotspotAction;
  transition?: Transition;
  /** 撮り直したときに同じ要素を探すための手がかり（任意。0.2.0 で追加） */
  capture?: HotspotCapture;
}

/** ホットスポットの元になった要素の手がかり */
export interface HotspotCapture {
  /** CSS セレクター */
  selector: string;
}

export interface Transition {
  /** Screen.id または Step.id */
  to: string;
  /** 文で書いた条件（例: 残高が不足しているとき） */
  condition?: string;
  /** 機械判定用の条件（省略可）。Scope と同じ property / values */
  when?: { property: string; values: string[] };
  label?: string;
}

export type AssetKind = 'image' | 'video' | 'model3d' | 'document';

/**
 * 素材のファイル。path（ファイル名または URL）と data（data URL）のどちらか一方は必ず持つ。
 * 0.1.0 では path に data URL を入れていた。0.2.0 からは data に入れる（path に入っていても読める）。
 */
export interface AssetFile {
  /** ファイル名（マニュアルの JSON からの相対パス）または URL */
  path?: string;
  /** 内容を埋め込むときの data URL（"data:image/png;base64,…"） */
  data?: string;
  mediaType?: string;
  /** 内容のハッシュ（"sha256:…"）。変更の検出に使う */
  hash?: string;
  /** 画像・動画の元の幅（ピクセル）。表示の縮尺に合わせて coords を変換するときに使う */
  width?: number;
  /** 画像・動画の元の高さ（ピクセル） */
  height?: number;
}

/** 素材。source が原本、display が表示用の変換物（3D の glTF、動画のサムネイルなど） */
export interface Asset {
  id: string;
  kind: AssetKind;
  source: AssetFile;
  display?: AssetFile;
  alt?: string;
  credit?: string;
}

/** 適用範囲。property（例: model）と values（例: ["MV-50", "MV-60"]）、人が読む displayText */
export interface Scope {
  id: string;
  property: string;
  values: string[];
  displayText: string;
}

export interface Term {
  term: string;
  definition: string;
}
