/**
 * 2026-12-30 爽玩版战斗平衡性调整（官方预告 2026-12-17，百家社 m2026121716005646969824201Q5）。
 * 数值逐条对照公告；新增引擎件：
 *  - OutputCondition.allEnemiesHaveStatus（长坂之吼「敌军全体 3 人均处于犹豫」）
 *  - OutputCondition.casterPositions（不动如山「自身位于中军或前锋时」）
 *  - triggerRateDecayPerCast 负值 = 每次发动后发动率提升（自擅江表 +3%）
 *  - dapingCastBuff.onActorActStart（勠力同心「大营每次行动前」）
 *  - 称号「桃园结义」：受到恢复后自身受到伤害 −5%，可叠 20 次
 */
import { describe, it, expect } from 'vitest';
import { outputConditionMatches, recoverTroops, type CombatContext } from '../src/engine/action';
import type { General, Position, SkillOutput, UnitState } from '../src/engine/types';
import { SKILL_REGISTRY } from '../src/data/skills';
import { HERO_SECONDARY_TROOPS } from '../src/data/secondaryTroops';
import { Rng } from '../src/engine/rng';

function makeUnit(id: string, position: Position, side: 'my' | 'enemy'): UnitState {
  const g: General = {
    id, name: id, rarity: '5星', cost: 3, faction: '蜀', tags: [],
    mutualExclusionGroup: null, troopType: 'infantry', position,
    attack: 120, defense: 80, strategy: 100, speed: 60, attackRange: 2, maxTroops: 10000,
    mainSkillName: '', skillDesc: '', activeSkillIds: [], passiveSkillIds: [],
    commandSkillIds: [], pursuitSkillIds: [], morale: 100,
  };
  return {
    general: g, side, troops: g.maxTroops, wounded: 0, totalDead: 0,
    alive: true, statuses: [], preparations: [], hasActedThisRound: false,
  };
}

function makeCtx(my: UnitState[], enemy: UnitState[]): CombatContext {
  return { myTeam: my, enemyTeam: enemy, events: [], rng: new Rng(1), currentRound: 1 } as unknown as CombatContext;
}

const hesitate = (u: UnitState) =>
  u.statuses.push({ type: 'hesitation', remaining: 1, appliedRound: 1, sourceSkillType: 'active', sourceSkillId: 'x' } as never);

describe('2026-12-30 平衡：新判定条件', () => {
  it('allEnemiesHaveStatus：敌方 3 人都犹豫才满足', () => {
    const me = makeUnit('a', '大营', 'my');
    const foes = (['大营', '中军', '前锋'] as Position[]).map((p, i) => makeUnit(`e${i}`, p, 'enemy'));
    const ctx = makeCtx([me], foes);
    hesitate(foes[0]);
    hesitate(foes[1]);
    expect(outputConditionMatches(ctx, me, { allEnemiesHaveStatus: 'hesitation' })).toBe(false);
    hesitate(foes[2]);
    expect(outputConditionMatches(ctx, me, { allEnemiesHaveStatus: 'hesitation' })).toBe(true);
    foes[2].alive = false;
    expect(outputConditionMatches(ctx, me, { allEnemiesHaveStatus: 'hesitation' })).toBe(false);
  });

  it('casterPositions：只认施法者站位', () => {
    const dy = makeUnit('a', '大营', 'my');
    const qf = makeUnit('b', '前锋', 'my');
    const ctx = makeCtx([dy, qf], []);
    expect(outputConditionMatches(ctx, dy, { casterPositions: ['中军', '前锋'] })).toBe(false);
    expect(outputConditionMatches(ctx, qf, { casterPositions: ['中军', '前锋'] })).toBe(true);
  });
});

describe('2026-12-30 平衡：称号桃园结义', () => {
  it('每受一次恢复叠 1 层 5% 减伤，上限 20 层', () => {
    const u = makeUnit('a', '大营', 'my');
    u.troops = 1000;
    u.titleTaoyuanHealGuard = true;
    const ctx = makeCtx([u], []);
    for (let i = 0; i < 25; i++) recoverTroops(ctx, u, 10);
    const layers = u.statuses.filter((s) => s.sourceSkillId === 'title_taoyuan_jieyi');
    expect(layers.length).toBe(20);
    expect(layers.every((s) => s.type === 'damage_reduce' && s.rate === 0.05)).toBe(true);
  });

  it('称号未生效时不叠层', () => {
    const u = makeUnit('a', '大营', 'my');
    u.troops = 1000;
    const ctx = makeCtx([u], []);
    recoverTroops(ctx, u, 10);
    expect(u.statuses.length).toBe(0);
  });
});

describe('2026-12-30 平衡：战法数值', () => {
  const R = SKILL_REGISTRY;
  const flat = (outs: SkillOutput[]): SkillOutput[] =>
    outs.flatMap((o) => (o.kind === 'conditional' ? flat(o.outputs) : [o]));

  it('火势风威 45%，有燃烧 169% / 无燃烧 111%', () => {
    const s = R.huoshi_fengwei;
    expect(s.triggerRate).toBe(0.45);
    const rates = flat(s.output).filter((o) => o.kind === 'strategy_damage').map((o) => (o as { rate: number }).rate);
    expect(rates.sort()).toEqual([111, 169]);
  });

  it('自擅江表 200% +40%/次，发动率每次 +3%', () => {
    const s = R.zishan_jiangbiao;
    expect(s.type === 'active' && s.triggerRateDecayPerCast).toBe(-0.03);
    const sd = s.output.find((o) => o.kind === 'strategy_damage') as { rate: number; ratePerCast: number };
    expect([sd.rate, sd.ratePerCast]).toEqual([200, 40]);
  });

  it('守静却敌 15%，第 2/4/6/8 回合 150%', () => {
    const s = R.shoujing_quedi;
    expect(s.type === 'command' && s.delayedOutputs?.map((d) => d.atRound)).toEqual([2, 4, 6, 8]);
  });

  it('长坂之吼 犹豫分支 550% 无视规避', () => {
    const outs = flat(R.changban_zhihou.output).filter((o) => o.kind === 'physical_damage') as Array<{ rate: number; ignoresEvasion?: boolean }>;
    expect(outs.find((o) => o.rate === 550)?.ignoresEvasion).toBe(true);
    expect(outs.some((o) => o.rate === 450)).toBe(true);
  });

  it('威震河朔 80% / 240% / 30%', () => {
    const s = R.weizhen_heshuo;
    expect(s.triggerRate).toBe(0.8);
    expect(s.output.some((o) => o.kind === 'physical_damage' && o.rate === 240)).toBe(true);
  });

  it('鸟云山兵 40% / 80%', () => {
    const s = R.niaoyun_shanbing;
    expect(s.type === 'command' && s.roundRepeat?.rate).toBe(0.4);
  });

  it('勠力同心 大营行动前也触发', () => {
    const s = R.luli_tongxin;
    expect(s.type === 'command' && s.dapingCastBuff?.onActorActStart).toBe(true);
  });

  it('陆逊可转长弓兵/长枪兵', () => {
    expect(HERO_SECONDARY_TROOPS.h478).toEqual(['长弓兵', '长枪兵']);
  });
});
