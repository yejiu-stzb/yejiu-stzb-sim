/**
 * 野韭版 · 推荐战法 / 兵种 / 特性（web/recommend.ts）：来源是热门预设里的真实阵容，不编造。
 */
import { describe, expect, it } from 'vitest';
import hotJson from '../web/data/hot_presets.json';
import { recommendSkills, recommendTroops, recommendTraits } from '../web/recommend';
import { SKILL_REGISTRY } from '../src/data/skills';
import { traitsFor } from '../src/engine/secondaryTroop';

const FILE = hotJson as { entries: Array<{ slots: Array<{ heroId?: string; extraSkillIds?: string[]; secondaryTroop?: string }> }> };
const allow = (id: string) => !!SKILL_REGISTRY[id];

describe('推荐（来自热门预设）', () => {
  it('本武将在热门预设里带过的战法都排在推荐最前面，且标为 hero 来源', () => {
    const seen = new Map<string, Set<string>>();
    for (const e of FILE.entries) for (const s of e.slots) {
      if (!s.heroId) continue;
      const set = seen.get(s.heroId) ?? new Set<string>();
      for (const id of s.extraSkillIds ?? []) set.add(id);
      seen.set(s.heroId, set);
    }
    for (const [heroId, skills] of seen) {
      const recs = recommendSkills(heroId, allow);
      const heroPart = recs.filter((r) => r.source === 'hero').map((r) => r.id);
      for (const id of skills) if (allow(id)) expect(heroPart, `${heroId} 缺推荐 ${id}`).toContain(id);
      // hero 来源必须整体在 global 之前
      const firstGlobal = recs.findIndex((r) => r.source === 'global');
      if (firstGlobal >= 0) expect(recs.slice(firstGlobal).every((r) => r.source === 'global')).toBe(true);
    }
  });

  it('没有样本的武将：战法退回全局热门（出现 ≥2 次），兵种不给推荐', () => {
    const recs = recommendSkills('__no_such_hero__', allow);
    expect(recs.length).toBeGreaterThan(0);
    expect(recs.every((r) => r.source === 'global' && r.count >= 2)).toBe(true);
    expect(recommendTroops('__no_such_hero__')).toEqual([]);
  });

  it('推荐战法尊重 allow 过滤（主战法 / 未上架不会被推荐）', () => {
    const recs = recommendSkills('h841', (id) => id !== 'qiqin_qizong' && allow(id));
    expect(recs.some((r) => r.id === 'qiqin_qizong')).toBe(false);
  });

  it('推荐特性都属于该兵种的特性池', () => {
    for (const e of FILE.entries) for (const s of e.slots) {
      if (!s.heroId || !s.secondaryTroop) continue;
      const pool = traitsFor(s.secondaryTroop as never);
      for (const r of recommendTraits(s.heroId, s.secondaryTroop)) expect(pool).toContain(r.id);
    }
  });
});
