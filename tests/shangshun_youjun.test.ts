/**
 * 赏顺伐逆「受到恢复效果时，为**友军**全体恢复」：
 *  ① 友军不含贾充自己（实战战报：贾充中军，19 次赏顺回血全落在大营/前锋）；
 *  ② 赏顺奶到友军也算「受到一次恢复效果」→ 守静却敌照常叠层（用户 2026-12-20 纠正；
 *     旧实现的 resolvingHealHooks 把赏顺群奶期间的所有受恢复效果一起拦掉了）。
 */
import { describe, expect, it } from 'vitest';
import { buildGeneralForSlot } from '../web/deputy';
import { runBattle } from '../src/engine/combat';

const POS = ['大营', '中军', '前锋'] as const;
const mine = [
  { heroId: 'h16', extraSkillIds: ['lianzhong_dingqi'], level: 45, redness: 0 },
  { heroId: 'h800', extraSkillIds: ['birui_zhiqi', 'shimian_maifu'], level: 45, redness: 0 },
  { heroId: 'h708', extraSkillIds: ['yiyou_dailai', 'niaoyun_shanbing'], level: 45, redness: 0 },
];
const enemy = [
  { heroId: 'h34', extraSkillIds: ['jifeng_ershi', 'sishuiguan'], level: 45, redness: 0 },
  { heroId: 'h841', extraSkillIds: ['lianzhong_dingqi', 'shiji'], level: 45, redness: 0 },
  { heroId: 'h703', extraSkillIds: ['leishi_yingji', 'zhengshi_zhibian'], level: 45, redness: 0 },
];
const team = (slots: any[]) => slots.map((s, i) => buildGeneralForSlot(s as any, POS[i], 120, 'classic'));

describe('赏顺伐逆：友军全体不含自己，且奶到友军时守静却敌照常叠层', () => {
  it('赏顺回血从不落在贾充自己身上；赏顺回血基本都叠了守静（只有低士气判定失败时例外）', () => {
    let total = 0;
    let stacked = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const r: any = runBattle({ myTeam: team(mine), enemyTeam: team(enemy), seed, maxRounds: 8 } as any);
      r.events.forEach((e: any, j: number) => {
        if (e.type !== 'heal' || e.skillId !== 'shangshun_fani') return;
        total++;
        expect(e.targetId).not.toBe('h708');
        const before = r.events.slice(Math.max(0, j - 2), j);
        if (before.some((x: any) => x.type === 'skill_cast' && x.skillId === 'shoujing_quedi')) stacked++;
      });
    }
    expect(total).toBeGreaterThan(20);
    // 旧实现（重入保护整体拦截）这里是 0
    expect(stacked / total).toBeGreaterThan(0.8);
  });
});
