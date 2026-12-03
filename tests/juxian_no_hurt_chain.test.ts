/**
 * 举贤决机（属性下降 → 策略伤害）打出的伤害不触发「受到伤害后」钩子（缓师徐持）。
 * 2026-11-30 实战详情核对：普攻 / 不攻等伤害每次引出 1–2 轮缓师，举贤的伤害一次也没有引出缓师。
 */
import { describe, expect, it } from 'vitest';
import { buildGeneralForSlot } from '../web/deputy';
import { runBattle } from '../src/engine/combat';

const POS = ['大营', '中军', '前锋'] as const;
const mine = [
  { heroId: 'h683', extraSkillIds: ['lingwu_kongxuan', 'yiji_dangqian'], level: 45, redness: 1 },
  { heroId: 'h29', extraSkillIds: ['shiji', 'sanjun_zhizhong'], level: 34, redness: 5 },
  { heroId: 'h23', extraSkillIds: ['danqijiuzhu', 'yaoshu'], level: 45, redness: 0 },
];
const enemy = [
  { heroId: 'h794', extraSkillIds: ['bugong', 'shenmou_yuanlv'], level: 40, redness: 0 },
  { heroId: 'h771', extraSkillIds: ['xiansheng_duoren', 'wuxin_lianzhan'], level: 40, redness: 0 },
  { heroId: 'h474', extraSkillIds: ['mouding_houdong', 'heneishize'], level: 36, redness: 0 },
];
const team = (slots: any[]) => slots.map((s, i) => buildGeneralForSlot(s as any, POS[i], 120, 'classic'));

describe('举贤决机伤害不连锁缓师徐持', () => {
  // 受击钩子紧跟在伤害事件之后判定：举贤伤害后的下一个「伤害 / 状态 / 战法判定」事件不能是缓师判定。
  // （缓师一次判定两轮，第一轮引出的举贤伤害会排在第二轮判定之前，但中间隔着属性下降的状态事件。）
  it('举贤伤害之后紧接着的判定不是缓师', () => {
    let juxianHits = 0;
    let chained = 0;
    let huanshi = 0;
    for (let seed = 1; seed <= 40; seed++) {
      const r: any = runBattle({ myTeam: team(mine), enemyTeam: team(enemy), seed, maxRounds: 8 } as any);
      const ev = r.events.filter((e: any) => ['damage', 'status_inflicted', 'status_changed', 'skill_trigger'].includes(e.type));
      ev.forEach((e: any, i: number) => {
        if (e.type === 'skill_trigger' && e.skillId === 'huanshi_xuchi') huanshi++;
        if (e.type !== 'damage' || e.skillId !== 'juxian_jueji') return;
        juxianHits++;
        const nx = ev[i + 1];
        if (nx?.type === 'skill_trigger' && nx.skillId === 'huanshi_xuchi') chained++;
      });
    }
    expect(huanshi).toBeGreaterThan(0);
    expect(juxianHits).toBeGreaterThan(0);
    expect(chained).toBe(0);
  });
});
