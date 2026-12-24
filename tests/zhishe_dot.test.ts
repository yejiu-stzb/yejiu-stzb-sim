/** 兵种特性【直射】对持续伤害同样生效：距离 1 加 10%，每远 1 距离少 2%（真实详细战报逐跳核对） */
import { describe, expect, it } from 'vitest';
import { traitCombatModifiers, type TraitCombatContext } from '../src/engine/secondaryTroop';

const at = (distance: number, isDot: boolean) =>
  traitCombatModifiers({
    attackerTraits: ['直射'],
    targetTraits: [],
    targetHasStatus: () => false,
    targetTroops: 10000,
    round: 1,
    targetPosition: '前锋',
    distance,
    damageType: 'strategy',
    skillType: 'pursuit',
    isDot,
  } as TraitCombatContext).caused;

describe('直射 × 持续伤害', () => {
  it('燃烧与直接伤害拿到同样的加成', () => {
    for (const d of [1, 2, 3]) expect(at(d, true)).toBeCloseTo(at(d, false), 9);
    expect(at(1, true) - at(2, true)).toBeCloseTo(0.02, 9);
  });
});
