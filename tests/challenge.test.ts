/**
 * 野韭版 · 一键挑战（web/challenge.ts）：对手清单与等级口径
 */
import { describe, expect, it } from 'vitest';
import { challengeOpponents } from '../web/challenge';

describe('一键挑战对手清单', () => {
  it('挑战热门 = 14 队主流对手池，全是 40 级', () => {
    const hot = challengeOpponents('hot');
    expect(hot).toHaveLength(14);
    for (const p of hot) {
      expect(p.name.startsWith('主流·')).toBe(true);
      for (const s of p.slots) expect(s.level).toBe(40);
    }
  });

  it('挑战野韭 = 「野韭·」阵容，全是 50 级，甘宁满红', () => {
    const yj = challengeOpponents('yejiu');
    expect(yj.length).toBeGreaterThanOrEqual(3);
    for (const p of yj) {
      expect(p.name.startsWith('野韭·')).toBe(true);
      for (const s of p.slots) {
        expect(s.level).toBe(50);
        if (s.heroId === 'h34') expect(s.redness).toBe(5);
      }
    }
  });
});
