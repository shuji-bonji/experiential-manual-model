/**
 * 目次の組み立て（0.5.0 で追加）。作成ツール・閲覧ソフト・S1000D への変換が、同じ順で目次を出すために使う。
 */
import type { Manual, Topic, TopicGroup } from './types.js';

/** 目次の 1 区切り。group が無い区切りは、見出しを付けずに並べる Topic */
export interface TocSection {
  /** 見出しになるまとまり。どのまとまりにも入らない Topic の区切りには無い */
  group?: TopicGroup;
  topics: Topic[];
}

/**
 * 目次を、上から表示する順の区切りの配列にして返す。
 *
 * - `topicGroups` が無い（または空の）とき: 見出しの無い区切り 1 つに、すべての Topic を `topics` の順で入れる
 * - `topicGroups` があるとき: どのまとまりにも入らない Topic があれば、見出しの無い区切りとして先頭に置く（`topics` の順）。
 *   続けて、まとまりを `topicGroups` の順に、Topic を `topicRefs` の順に並べる
 * - Topic の無いまとまりも、区切りとして返す（`topics` は空）。表示するかどうかは使う側で決める
 * - `validateManual` が誤りにする参照は読み飛ばす: Topic の id でない `topicRefs` と、2 回目以降に書かれた同じ Topic
 */
export function tableOfContents(manual: Manual): TocSection[] {
  const groups = manual.topicGroups ?? [];
  if (groups.length === 0) return [{ topics: [...manual.topics] }];
  const byId = new Map(manual.topics.map((t) => [t.id, t]));
  const placed = new Set<string>();
  const sections: TocSection[] = groups.map((group) => {
    const topics: Topic[] = [];
    for (const ref of group.topicRefs) {
      const topic = byId.get(ref);
      if (!topic || placed.has(ref)) continue;
      placed.add(ref);
      topics.push(topic);
    }
    return { group, topics };
  });
  const loose = manual.topics.filter((t) => !placed.has(t.id));
  return loose.length > 0 ? [{ topics: loose }, ...sections] : sections;
}
