/**
 * 挫锐（原名「克敌」）：只在目标是敌方兵力最高的单体时，才使其受到的所有伤害提高 18%。
 * 官方 2021-08-04 特性公告：「造成伤害时，若目标是兵力最高的敌军单体则其受到的所有伤害提高」。
 * 2026-11-27 之前模拟器不论目标都加 18%（用户拿战报校准时发现）。
 */
import { describe, expect, it } from 'vitest';
import { traitCombatModifiers, type TraitCombatContext } from '../src/engine/secondaryTroop';

const base: TraitCombatContext = {
  attackerTraits: ['挫锐'],
  targetHasStatus: () => false,
  targetTroops: 5000,
  round: 2,
  targetPosition: '前锋',
  distance: 2,
};

describe('挫锐只对兵力最高的敌军生效', () => {
  it('目标是兵力最高者：受到伤害 +18%', () => {
    expect(traitCombatModifiers({ ...base, targetIsHighestTroops: true }).takeBoost).toBeCloseTo(0.18);
  });
  it('目标不是兵力最高者：不加成', () => {
    expect(traitCombatModifiers({ ...base, targetIsHighestTroops: false }).takeBoost).toBeCloseTo(0);
  });
});
