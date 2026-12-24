/** 大赏三军 × 敛微穷极：策略增伤同为指挥、同一效果 → 不叠加、取较高；大赏的攻击增伤照常生效。 */
import { describe, it, expect } from 'vitest';
import { Rng } from '../src/engine/rng';
import { inflictStatus, type CombatContext } from '../src/engine/action';
import { SKILL_REGISTRY } from '../src/data/skills';
import type { CreateStatus, General, UnitState } from '../src/engine/types';

function setup() {
  const general = {
    id: 'u', name: 'u', rarity: '5星', cost: 3, faction: '晋', tags: [], mutualExclusionGroup: null, troopType: 'archer',
    position: '中军', attack: 100, defense: 100, strategy: 80, speed: 50, attackRange: 3, maxTroops: 9000, mainSkillName: '',
    skillDesc: '', activeSkillIds: [], passiveSkillIds: [], commandSkillIds: [], pursuitSkillIds: [], morale: 100,
  } as General;
  const unit = { general, troops: 9000, wounded: 0, dead: 0, alive: true, statuses: [], side: 'my' } as unknown as UnitState;
  const ctx = {
    rng: new Rng(1), events: [], myTeam: [unit], enemyTeam: [], currentRound: 0, skillRegistry: SKILL_REGISTRY,
  } as unknown as CombatContext;
  return { unit, ctx };
}
const dashang = (rate: number): CreateStatus => ({ type: 'damage_boost', rate, duration: 3, direction: 'caused' });
const lianwei = (rate: number): CreateStatus => ({
  type: 'damage_boost', rate, duration: 999, direction: 'caused', damageType: 'strategy', decayRoundParts: 6,
});
const sum = (u: UnitState, dim: 'physical' | 'strategy') =>
  u.statuses.reduce((n, s) => n + (s.type === 'damage_boost' && (!s.damageType || s.damageType === dim) ? s.rate : 0), 0);

describe('大赏三军 × 敛微穷极 冲突', () => {
  for (const order of ['敛微先', '大赏先'] as const)
    for (const [d, l] of [[0.3, 0.5], [0.6, 0.5]] as const)
      it(`${order}，大赏 ${d} / 敛微 ${l}：策略取较高、攻击只吃大赏`, () => {
        const { unit, ctx } = setup();
        const a = () => inflictStatus(ctx, unit, dashang(d), 'command', 'dashang_sanjun', 'x');
        const b = () => inflictStatus(ctx, unit, lianwei(l), 'command', 'lianwei_qiongji', 'y');
        if (order === '敛微先') { b(); a(); } else { a(); b(); }
        expect(sum(unit, 'strategy')).toBeCloseTo(Math.max(d, l));
        expect(sum(unit, 'physical')).toBeCloseTo(d);
        expect(ctx.events.filter((e) => e.type === 'status_conflict')).toHaveLength(1);
        const kept = unit.statuses.find((s) => s.type === 'damage_boost' && s.sourceSkillId === 'lianwei_qiongji');
        expect(Boolean(kept)).toBe(l > d);
        if (kept?.type === 'damage_boost') expect(kept.roundParts).toBe(6);
      });

  it('没有敛微时，大赏仍是一条全域增伤', () => {
    const { unit, ctx } = setup();
    inflictStatus(ctx, unit, dashang(0.3), 'command', 'dashang_sanjun', 'x');
    expect(unit.statuses).toHaveLength(1);
    expect(sum(unit, 'physical')).toBeCloseTo(0.3);
    expect(sum(unit, 'strategy')).toBeCloseTo(0.3);
  });
});
