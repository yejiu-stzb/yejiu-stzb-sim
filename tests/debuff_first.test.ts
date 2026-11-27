/**
 * 野韭版口径（用户 2026-11-27 实战确认）：同类型不同战法的「造成伤害降低」先施加者生效，后施加者不生效；
 * 增伤（正值）仍取较高。
 */
import { describe, expect, it } from 'vitest';
import { inflictStatus, type CombatContext } from '../src/engine/action';
import type { UnitState } from '../src/engine/types';
import { Rng } from '../src/engine/rng';

function unit(id: string): UnitState {
  return {
    general: { id, name: id, rarity: '5星', cost: 3, faction: '魏', tags: [], mutualExclusionGroup: null, troopType: 'cavalry', position: '前锋',
      attack: 100, defense: 100, strategy: 100, speed: 50, attackRange: 3, maxTroops: 10000, mainSkillName: '', skillDesc: '',
      activeSkillIds: [], passiveSkillIds: [], commandSkillIds: [], pursuitSkillIds: [], morale: 100 },
    side: 'enemy', troops: 10000, alive: true, wounded: 0, totalDead: 0, statuses: [], preparations: [],
  } as unknown as UnitState;
}
const ctx = () => ({ rng: new Rng(1), myTeam: [], enemyTeam: [], events: [], skills: new Map(), lockedCommands: [], stackBuffs: [], currentRound: 1 }) as unknown as CombatContext;
const boosts = (u: UnitState) => u.statuses.filter((s) => s.type === 'damage_boost').map((s) => (s as { rate: number }).rate);

describe('造成伤害降低：先施加者生效', () => {
  it('无心恋战 -30% 在先、始计 -64% 在后 → 只留 -30%，记一次冲突', () => {
    const c = ctx(); const u = unit('e1');
    inflictStatus(c, u, { type: 'damage_boost', rate: -0.3, duration: 3, direction: 'caused' }, 'command', 'wuxin_lianzhan');
    inflictStatus(c, u, { type: 'damage_boost', rate: -0.64, duration: 999, direction: 'caused', charges: 1 }, 'command', 'shiji');
    expect(boosts(u)).toEqual([-0.3]);
    expect(c.events.filter((e) => e.type === 'status_conflict')).toHaveLength(1);
  });

  it('增伤（正值）仍取较高', () => {
    const c = ctx(); const u = unit('e2');
    inflictStatus(c, u, { type: 'damage_boost', rate: 0.1, duration: 3, direction: 'caused' }, 'command', 'a');
    inflictStatus(c, u, { type: 'damage_boost', rate: 0.3, duration: 3, direction: 'caused' }, 'command', 'b');
    expect(boosts(u)).toEqual([0.3]);
  });
});
