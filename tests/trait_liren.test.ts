/**
 * 利刃：每学习 1 个**非主动**战法（含自带主战法）攻击 +22，上限 3 个 = +66。
 * 2026-11-28 之前模拟器把主动战法也算进去，任何带满 3 个战法的武将恒 +66（用户问加点时发现）。
 */
import { describe, expect, it } from 'vitest';
import { traitStatBonus } from '../src/engine/secondaryTroop';

const g = (active: number, passive: number, command: number, pursuit = 0) => ({
  secondaryTraits: ['利刃'] as any,
  position: '大营' as const,
  activeSkillIds: Array(active).fill('a'),
  passiveSkillIds: Array(passive).fill('p'),
  commandSkillIds: Array(command).fill('c'),
  pursuitSkillIds: Array(pursuit).fill('u'),
});

describe('利刃只计非主动战法', () => {
  it('甘宁：被动主战法 + 2 个主动 → +22', () => {
    expect(traitStatBonus(g(2, 1, 0), 'attack')).toBe(22);
  });
  it('被动 + 指挥 + 追击 → +66', () => {
    expect(traitStatBonus(g(0, 1, 1, 1), 'attack')).toBe(66);
  });
  it('三个主动 → 0', () => {
    expect(traitStatBonus(g(3, 0, 0), 'attack')).toBe(0);
  });
});
