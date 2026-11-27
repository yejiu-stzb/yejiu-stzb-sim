/**
 * 野韭版 · 推荐（战法 / 二级兵种 / 兵系特性）
 * ---------------------------------------------------------------------------
 * 用户 2026-11-27：「操作简单最重要——把优先使用的战法推荐在前面，不用一个个找；兵种、特性也要推荐」。
 *
 * 数据来源 = 随站发布的热门预设（`web/data/hot_presets.json`，含野韭版 2026-11 主流对手池）。
 * 不编造：只统计这些真实阵容里「这名武将带了什么」，按出现次数排序；
 * 本武将没有样本时，战法退回「全部主流阵容里的热门战法」，兵种 / 特性不给推荐（保持原顺序）。
 */
import hotJson from './data/hot_presets.json';

interface RawSlot {
  heroId?: string;
  extraSkillIds?: string[];
  secondaryTroop?: string;
  secondaryTraits?: string[];
}

interface RawEntry {
  id: string;
  name: string;
  slots: RawSlot[];
}

/** 一条推荐：id + 出现次数 + 来源说明（显示在角标 / 提示里） */
export interface Recommendation {
  id: string;
  count: number;
  /** 'hero' = 本武将在主流阵容里的用法；'global' = 全部主流阵容的热门战法 */
  source: 'hero' | 'global';
  /** 出现在哪些阵容（最多 3 个名字，提示用） */
  examples: string[];
}

type Tally = Map<string, { count: number; examples: string[] }>;

function bump(t: Tally, key: string, example: string): void {
  const cur = t.get(key) ?? { count: 0, examples: [] };
  cur.count += 1;
  if (cur.examples.length < 3 && !cur.examples.includes(example)) cur.examples.push(example);
  t.set(key, cur);
}

const heroSkills = new Map<string, Tally>();
const heroTroops = new Map<string, Tally>();
/** key = `${heroId}|${troop}`：同一武将在该兵种下学的特性 */
const heroTroopTraits = new Map<string, Tally>();
/** key = troop：所有武将在该兵种下学的特性（本武将无样本时退回） */
const troopTraits = new Map<string, Tally>();
const globalSkills: Tally = new Map();

for (const e of ((hotJson as { entries?: RawEntry[] }).entries ?? [])) {
  const label = String(e.name ?? e.id);
  for (const s of e.slots ?? []) {
    if (!s?.heroId) continue;
    const hid = s.heroId;
    for (const sk of s.extraSkillIds ?? []) {
      if (!heroSkills.has(hid)) heroSkills.set(hid, new Map());
      bump(heroSkills.get(hid)!, sk, label);
      bump(globalSkills, sk, label);
    }
    if (s.secondaryTroop) {
      if (!heroTroops.has(hid)) heroTroops.set(hid, new Map());
      bump(heroTroops.get(hid)!, s.secondaryTroop, label);
      for (const tr of s.secondaryTraits ?? []) {
        const k = `${hid}|${s.secondaryTroop}`;
        if (!heroTroopTraits.has(k)) heroTroopTraits.set(k, new Map());
        bump(heroTroopTraits.get(k)!, tr, label);
        if (!troopTraits.has(s.secondaryTroop)) troopTraits.set(s.secondaryTroop, new Map());
        bump(troopTraits.get(s.secondaryTroop)!, tr, label);
      }
    }
  }
}

const sorted = (t: Tally | undefined, source: Recommendation['source']): Recommendation[] =>
  [...(t ?? new Map()).entries()]
    .map(([id, v]) => ({ id, count: v.count, source, examples: v.examples }))
    .sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));

/**
 * 推荐战法：先列本武将在主流阵容里带过的（按次数），再用全局热门（出现 ≥ 2 次）补到 `limit` 条。
 * `allow` 过滤掉不可装配的（主战法 / 未上架），由调用方传入，避免本模块依赖武将库。
 */
export function recommendSkills(heroId: string, allow: (id: string) => boolean, limit = 8): Recommendation[] {
  const out: Recommendation[] = [];
  for (const r of sorted(heroSkills.get(heroId), 'hero')) {
    if (allow(r.id) && !out.some((x) => x.id === r.id)) out.push(r);
  }
  for (const r of sorted(globalSkills, 'global')) {
    if (out.length >= limit) break;
    if (r.count < 2) break;
    if (allow(r.id) && !out.some((x) => x.id === r.id)) out.push(r);
  }
  return out.slice(0, Math.max(limit, out.filter((x) => x.source === 'hero').length));
}

/** 推荐二级兵种：本武将在主流阵容里用过的兵种（按次数）；无样本返回空 */
export function recommendTroops(heroId: string): Recommendation[] {
  return sorted(heroTroops.get(heroId), 'hero');
}

/** 推荐兵系特性：本武将在该兵种下学过的优先，再补同兵种其他武将常学的 */
export function recommendTraits(heroId: string, troop: string): Recommendation[] {
  const own = sorted(heroTroopTraits.get(`${heroId}|${troop}`), 'hero');
  const rest = sorted(troopTraits.get(troop), 'global').filter((r) => !own.some((o) => o.id === r.id));
  return [...own, ...rest];
}

/** 角标提示文字：「主流阵容 ×3：曹彰攻其骑、撸铁…」 */
export function recTitle(r: Recommendation): string {
  const head = r.source === 'hero' ? `本武将在主流阵容里用过 ${r.count} 次` : `主流阵容热门（${r.count} 次）`;
  return r.examples.length ? `${head}：${r.examples.join('、')}` : head;
}
