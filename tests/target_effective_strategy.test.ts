/** 策略伤害按目标**生效谋略**结算（减谋 / 加谋都算），以及【强势】只降攻击伤害。 */
import { describe, it, expect, beforeAll } from 'vitest';
import { runBattle } from '../src/engine/combat';
import { SKILL_REGISTRY } from '../src/data/skills';
import { initHeroDB } from '../src/data/heroes';
import { buildAllFixtures } from './fixtures';
import type { BattleConfig } from '../src/engine/types';

let base: BattleConfig;
beforeAll(async () => {
  await initHeroDB();
  base = Object.values(buildAllFixtures())[0];
});

/** 敌方全体开战即挂 amount 点谋略增减，取我方大营用落雷类主动打出的「主伤害 ÷ 伤害率」均值 */
function meanMain(amount: number): number {
  const id = 'test_strategy_shift';
  SKILL_REGISTRY[id] = {
    id, name: id, type: 'command', phase: 'prep', range: 5, triggerRate: 1, targetMode: 'all', targetSide: 'enemy', tags: [],
    output: [{ kind: 'inflict_status', status: { type: 'strategy_buff', amount, duration: 99 } }],
  } as (typeof SKILL_REGISTRY)[string];
  try {
    const out: number[] = [];
    for (let seed = 1; seed <= 12; seed++) {
      const cfg = structuredClone(base);
      cfg.seed = seed;
      for (const g of cfg.enemyTeam) g.strategy = 200;
      cfg.myTeam[0].commandSkillIds = [id];
      cfg.myTeam[0].activeSkillIds = ['shimian_maifu'];
      for (const e of runBattle(cfg).events) {
        if (e.type !== 'damage' || e.skillId !== 'shimian_maifu' || e.sourceId !== cfg.myTeam[0].id) continue;
        if (e.breakdown && e.damageRate) out.push(e.breakdown.main / e.damageRate);
        break;
      }
    }
    expect(out.length).toBeGreaterThan(3);
    return out.reduce((a, b) => a + b, 0) / out.length;
  } finally {
    delete SKILL_REGISTRY[id];
  }
}

describe('策略伤害用目标生效谋略', () => {
  it('减谋 → 受到更多；加谋 → 受到更少', () => {
    const low = meanMain(-100);
    const mid = meanMain(0);
    const high = meanMain(100);
    expect(low).toBeGreaterThan(mid * 1.1);
    expect(high).toBeLessThan(mid * 0.95);
  });

  it('强势：造成伤害降低只作用于攻击伤害', () => {
    const skill = SKILL_REGISTRY['qiangshi'] as { output: Array<{ status: { type: string; damageType?: string } }> };
    expect(skill.output.find((o) => o.status.type === 'damage_boost')?.status.damageType).toBe('physical');
  });
});
