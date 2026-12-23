/**
 * 野韭版 · 一键挑战（web/challenge.ts）：对手清单与等级口径
 */
import { describe, expect, it } from 'vitest';
import { challengeOpponents, challengeResultHtml, runChallenge, teamCardHtml, type ChallengeResult } from '../web/challenge';
import { buildGeneralForSlot } from '../web/deputy';
import type { General } from '../src/engine/types';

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

describe('挑战结果总表', () => {
  const [me, a, b] = challengeOpponents('hot');
  const POS: General['position'][] = ['大营', '中军', '前锋'];
  const my = me.slots.map((s, i) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter((g): g is General => g !== null);

  it('四档守恒；交换比 = 敌损 ÷ 我损，总成绩用总量比', async () => {
    const res = await runChallenge(my, [a, b], 20);
    for (const r of [...res.rows, res.weighted]) {
      expect(r.victory + r.edge + r.deficit + r.defeat).toBeCloseTo(100, 6);
      expect(r.win).toBeCloseTo(r.victory + r.edge, 6);
      expect(r.exchange).toBeCloseTo(r.enemyLost / r.myLost, 6);
      expect(r.keep).toBeGreaterThanOrEqual(0);
      expect(r.keep).toBeLessThanOrEqual(100);
      expect(r.rounds).toBeGreaterThan(0);
      expect(r.rounds).toBeLessThanOrEqual(8);
    }
    const sum = (k: 'myLost' | 'enemyLost') => res.rows.reduce((x, r) => x + r[k], 0);
    expect(res.weighted.exchange).toBeCloseTo(sum('enemyLost') / sum('myLost'), 6);
  });

  it('镜像对打：两边损失相等，交换比 = 1（正反场视角没有算反）', async () => {
    const res = await runChallenge(my, [me], 20);
    expect(res.weighted.exchange).toBeCloseTo(1, 6);
  });

  it('配置卡写全三名武将、宝物和战法；比上一套标出差值', () => {
    const card = teamCardHtml(me.slots);
    expect(card.match(/class="yj-hc"/g)).toHaveLength(3);
    for (const n of ['荀彧', '司马懿', '曹操', '众谋不懈', '久战熟谋']) expect(card).toContain(n);
    const row = { name: a.name, win: 60, victory: 40, edge: 20, defeat: 30, deficit: 10, myLost: 1000, enemyLost: 2000, exchange: 2, keep: 50, rounds: 7 };
    const now: ChallengeResult = { rows: [row], weighted: { ...row, name: '加权' } };
    const old: ChallengeResult = { rows: [{ ...row, win: 50 }], weighted: { ...row, name: '加权', win: 50, defeat: 20 } };
    expect(challengeResultHtml(now, [a])).not.toContain('yj-d');
    const html = challengeResultHtml(now, [a], { lineup: '<旧队>', result: old });
    expect(html).toContain('<em class="yj-d up">+10.0</em>');
    expect(html).toContain('<em class="yj-d down">+10.0</em>'); // 被斩变多 = 变差
    expect(html).toContain('&lt;旧队&gt;');
  });
});
