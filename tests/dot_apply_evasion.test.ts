/**
 * 规避 × 持续伤害（2026-12-23 详细战报核对）：
 *  1. 燃烧 / 恐慌 / 妖术在**挂上**那一刻判规避：挡下则状态不挂、规避耗 1 层；
 *  2. 「无视规避」照常挂上、不耗对方规避，且覆盖一次引爆的全部目标；
 *  3. 七擒七纵同样在挂上时判定并计次，之后的跳伤不再判定；无视规避可穿过它；
 *  4. 迸发额外的那次追击会重新触发势无虚动。
 */
import { describe, it, expect } from 'vitest';
import { actUnit, inflictStatus, dealDotDamage, type CombatContext } from '../src/engine/action';
import type { Position, Side, Skill, Status, UnitState } from '../src/engine/types';
import { Rng } from '../src/engine/rng';
import { SKILL_REGISTRY } from '../src/data/skills';

function unit(id: string, position: Position, side: Side): UnitState {
  return {
    general: {
      id, name: id, rarity: '5星', cost: 3, faction: '吴', tags: [], mutualExclusionGroup: null,
      troopType: 'archer', position, attack: 100, defense: 100, strategy: 80, speed: 50, attackRange: 1,
      maxTroops: 10000, mainSkillName: '', skillDesc: '',
      activeSkillIds: [], passiveSkillIds: [], commandSkillIds: [], pursuitSkillIds: [], morale: 100,
    },
    side, troops: 10000, alive: true, wounded: 0, totalDead: 0, statuses: [], preparations: [],
  } as UnitState;
}

function field(passive: string[] = []) {
  const hg = unit('hg', '前锋', 'my');
  hg.general.pursuitSkillIds = ['liehuo_fenzhou'];
  hg.general.mainSkillId = 'liehuo_fenzhou';
  hg.general.passiveSkillIds = passive;
  const e1 = unit('e1', '前锋', 'enemy'), e2 = unit('e2', '中军', 'enemy'), e3 = unit('e3', '大营', 'enemy');
  const ctx = {
    rng: new Rng(11), myTeam: [hg], enemyTeam: [e1, e2, e3], events: [],
    skills: new Map<string, Skill>(Object.entries(SKILL_REGISTRY) as [string, Skill][]),
    lockedCommands: [], stackBuffs: [], currentRound: 1,
  } as unknown as CombatContext;
  return { ctx, hg, e1, e2, e3 };
}

const burn = (u: UnitState) =>
  u.statuses.find((s) => s.type === 'burning') as Extract<Status, { type: 'burning' }> | undefined;
const evade = (ctx: CombatContext, u: UnitState) => inflictStatus(ctx, u, { type: 'evasion', stacks: 1 } as never, 'command', 'panzhen_shanshou');
const layers = (u: UnitState) => u.statuses.filter((s) => s.type === 'evasion').length;
const put = (ctx: CombatContext, u: UnitState, type: 'burning' | 'panic' | 'sorcery') =>
  inflictStatus(ctx, u, { type, duration: 2, rate: 150, sourceStrategy: 80 } as never, 'active', 'test_dot', 'hg');
/** 让 e2 携带七擒七纵并固定判定必中 */
function guard(ctx: CombatContext, e2: UnitState) {
  const base = SKILL_REGISTRY.qiqin_qizong as Skill;
  ctx.skills.set('qiqin_qizong', { ...base, instanceGuard: { ...(base as any).instanceGuard, rate: 1 } } as Skill);
  e2.general.commandSkillIds = ['qiqin_qizong'];
}
const guardUsed = (ctx: CombatContext) => ctx.instanceGuards?.get('e2:qiqin_qizong')?.used ?? 0;

describe('规避挡下持续伤害的施加', () => {
  for (const type of ['burning', 'panic', 'sorcery'] as const) {
    it(`${type}：状态不挂、规避耗掉；下一次照常挂上`, () => {
      const { ctx, e1 } = field();
      evade(ctx, e1);
      expect(layers(e1)).toBe(1);
      put(ctx, e1, type);
      expect(e1.statuses.some((s) => s.type === type)).toBe(false);
      expect(layers(e1)).toBe(0);
      expect(ctx.events.filter((e) => e.type === 'evasion_blocked')).toHaveLength(1);
      put(ctx, e1, type);
      expect(e1.statuses.some((s) => s.type === type)).toBe(true);
    });
  }

  it('势无虚动：引爆时目标与相邻都带规避也全部挂上，规避不消耗，标记用完即清', () => {
    const { ctx, hg, e1, e2 } = field(['shiwu_xudong']);
    actUnit(ctx, hg);
    expect(burn(e1)?.remaining).toBe(2);
    hg.general.attack = 0;
    evade(ctx, e2);
    actUnit(ctx, hg);
    expect(burn(e1)?.rate).toBe(270);
    expect(burn(e2)?.rate).toBe(270);
    expect(layers(e2)).toBe(1);
    expect(hg.statuses.some((s) => s.type === 'ignore_evasion')).toBe(false);
  });

  it('没有势无虚动：引爆时相邻目标的规避挡下燃烧', () => {
    const { ctx, hg, e1, e2 } = field();
    actUnit(ctx, hg);
    evade(ctx, e2);
    actUnit(ctx, hg);
    expect(burn(e1)?.rate).toBe(270);
    expect(burn(e2)).toBeUndefined();
    expect(layers(e2)).toBe(0);
  });
});

describe('七擒七纵 × 持续伤害', () => {
  it('挂上时判定并计 1 次；命中则不挂', () => {
    const { ctx, e1, e2 } = field();
    guard(ctx, e2);
    put(ctx, e1, 'burning');
    expect(burn(e1)).toBeUndefined();
    expect(guardUsed(ctx)).toBe(1);
  });

  it('已挂上的燃烧跳伤不再判定', () => {
    const { ctx, e1, e2 } = field();
    put(ctx, e1, 'burning');
    guard(ctx, e2);
    dealDotDamage(ctx, e1, burn(e1)!);
    expect(e1.troops).toBeLessThan(10000);
    expect(guardUsed(ctx)).toBe(0);
  });

  it('无视规避穿过七擒七纵，但仍计 1 次', () => {
    const { ctx, hg, e1, e2 } = field();
    guard(ctx, e2);
    inflictStatus(ctx, hg, { type: 'ignore_evasion', duration: 999 } as never, 'passive', 'shiwu_xudong');
    put(ctx, e1, 'burning');
    expect(burn(e1)).toBeTruthy();
    expect(guardUsed(ctx)).toBe(1);
  });
});

describe('迸发（元戎）额外的那次追击', () => {
  it('重新触发势无虚动：一次普攻内得到两次 40%', () => {
    const { ctx, hg } = field(['shiwu_xudong']);
    inflictStatus(ctx, hg, { type: 'treasure_extra_pursuit_target', duration: 999 } as never, 'passive', 'treasure:1102:3');
    actUnit(ctx, hg);
    const boosts = ctx.events.filter((e) => e.type === 'status_inflicted' && e.statusType === 'damage_boost');
    expect(boosts.map((e) => (e as { detail?: string }).detail)).toEqual(['下一次造成的伤害提高 40%', '下一次造成的伤害提高 40%']);
  });
});
