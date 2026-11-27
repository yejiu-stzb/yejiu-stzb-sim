/**
 * 移除有害效果的来源优先级（官方「低阶不能影响高阶」：被动 > 指挥 > 主动 = 追击）
 * 例：九锡黄龙 / 西陲立功·靖边（主动）移除不了明其虚实（指挥）的犹豫；被动的移除可以。
 */
import { describe, it, expect } from 'vitest';
import { inflictStatus, hasStatus, removeDebuffs, type CombatContext } from '../src/engine/action';
import type { Skill, UnitState } from '../src/engine/types';
import { Rng } from '../src/engine/rng';
import { SKILL_REGISTRY } from '../src/data/skills';

const PRIO = { active: 0, pursuit: 0, command: 1, passive: 2 } as const;

function makeUnit(id: string): UnitState {
  return {
    general: {
      id, name: id, rarity: '5星', cost: 3, faction: '汉', tags: [], mutualExclusionGroup: null,
      troopType: 'infantry', position: '前锋', attack: 100, defense: 100, strategy: 100, speed: 50,
      attackRange: 3, maxTroops: 10000, mainSkillName: '', skillDesc: '',
      activeSkillIds: [], passiveSkillIds: [], commandSkillIds: [], pursuitSkillIds: [], morale: 100,
    },
    side: 'my', troops: 10000, alive: true, wounded: 0, totalDead: 0, statuses: [], preparations: [],
  };
}

function makeCtx(u: UnitState): CombatContext {
  return {
    rng: new Rng(7), myTeam: [u], enemyTeam: [], events: [],
    skills: new Map<string, Skill>(Object.entries(SKILL_REGISTRY)),
    lockedCommands: [], stackBuffs: [], currentRound: 1,
  };
}

describe('removeDebuffs 遵守来源战法优先级', () => {
  it('主动移除：清掉主动施加的混乱，留下指挥施加的犹豫', () => {
    const u = makeUnit('u');
    const ctx = makeCtx(u);
    inflictStatus(ctx, u, { type: 'hesitation', duration: 2 }, 'command', 'mingqi_xushi');
    inflictStatus(ctx, u, { type: 'confusion', duration: 2 }, 'active', 'test_active');
    removeDebuffs(ctx, [u], PRIO.active);
    expect(hasStatus(u, 'hesitation')).toBe(true);
    expect(hasStatus(u, 'confusion')).toBe(false);
  });

  it('主动移除：被动施加的有害状态也不清', () => {
    const u = makeUnit('u');
    const ctx = makeCtx(u);
    inflictStatus(ctx, u, { type: 'cowardice', duration: 2 }, 'passive', 'test_passive');
    removeDebuffs(ctx, [u], PRIO.active);
    expect(hasStatus(u, 'cowardice')).toBe(true);
  });

  it('指挥移除：清指挥 / 主动，不清被动', () => {
    const u = makeUnit('u');
    const ctx = makeCtx(u);
    inflictStatus(ctx, u, { type: 'hesitation', duration: 2 }, 'command', 'mingqi_xushi');
    inflictStatus(ctx, u, { type: 'confusion', duration: 2 }, 'active', 'test_active');
    inflictStatus(ctx, u, { type: 'cowardice', duration: 2 }, 'passive', 'test_passive');
    removeDebuffs(ctx, [u], PRIO.command);
    expect(hasStatus(u, 'hesitation')).toBe(false);
    expect(hasStatus(u, 'confusion')).toBe(false);
    expect(hasStatus(u, 'cowardice')).toBe(true);
  });

  it('被动移除 / 缺省调用：全部清掉（兼容旧口径）', () => {
    const u = makeUnit('u');
    const ctx = makeCtx(u);
    inflictStatus(ctx, u, { type: 'hesitation', duration: 2 }, 'command', 'mingqi_xushi');
    inflictStatus(ctx, u, { type: 'cowardice', duration: 2 }, 'passive', 'test_passive');
    removeDebuffs(ctx, [u]);
    expect(hasStatus(u, 'hesitation')).toBe(false);
    expect(hasStatus(u, 'cowardice')).toBe(false);
  });
});
