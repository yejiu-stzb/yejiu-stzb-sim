/**
 * 「群体」= 随机 2 人，只有「全体」才是 3 人（用户 2026-12-01）。
 * 七擒七纵「我军群体」、知己知彼「我军群体 / 敌军群体」：开战锁定 2 人，只对这 2 人生效。
 */
import { describe, expect, it } from 'vitest';
import { buildGeneralForSlot } from '../web/deputy';
import { runBattle } from '../src/engine/combat';

const POS = ['大营', '中军', '前锋'] as const;
const mine = [
  { heroId: 'h24', extraSkillIds: ['heneishize', 'zhongmou_buxie'], level: 50, redness: 0 },
  { heroId: 'h807', extraSkillIds: ['zhiji_zhibi', 'xitun_duoqi'], level: 50, redness: 0 },
  { heroId: 'h496', extraSkillIds: ['zhanbi_duanjin', 'qiqin_qizong'], level: 50, redness: 0 },
];
const enemy = [
  { heroId: 'h34', extraSkillIds: ['jifeng_ershi', 'sishuiguan'], level: 50, redness: 0 },
  { heroId: 'h841', extraSkillIds: ['lianzhong_dingqi', 'shiji'], level: 50, redness: 0 },
  { heroId: 'h703', extraSkillIds: ['leishi_yingji', 'zhengshi_zhibian'], level: 50, redness: 0 },
];
const team = (slots: any[]) => slots.map((s, i) => buildGeneralForSlot(s as any, POS[i], 120, 'classic'));

describe('群体 = 2 人：七擒七纵 / 知己知彼', () => {
  it('准备阶段各锁定 2 名我军；知己的敌方判定只落在 2 名敌军上；七擒只为锁定的 2 人判定', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const r: any = runBattle({ myTeam: team(mine), enemyTeam: team(enemy), seed, maxRounds: 8 } as any);
      const myIds = new Set(['h24', 'h807', 'h496']);
      const locks = new Map<string, string[]>();
      const zjEnemies = new Set<string>();
      for (const e of r.events) {
        if (e.type === 'skill_target' && (e.skillId === 'qiqin_qizong' || e.skillId === 'zhiji_zhibi')) locks.set(e.skillId, e.targetIds);
        if (e.type === 'skill_trigger' && e.skillId === 'zhiji_zhibi' && e.targetId && !myIds.has(e.targetId)) zjEnemies.add(e.targetId);
        if (e.type === 'skill_trigger' && e.skillId === 'qiqin_qizong' && e.targetId && myIds.has(e.targetId))
          expect(locks.get('qiqin_qizong')).toContain(e.targetId);
      }
      expect(locks.get('qiqin_qizong')).toHaveLength(2);
      expect(locks.get('zhiji_zhibi')).toHaveLength(2);
      expect(zjEnemies.size).toBeLessThanOrEqual(2);
    }
  });

  it('久战熟谋「友军群体」不含携带者：锁定的是另外两名队友', () => {
    const withJz = mine.map((s) => (s.heroId === 'h496' ? { ...s, extraSkillIds: ['jiuzhan_shumou', 'qiqin_qizong'] } : { ...s, extraSkillIds: s.extraSkillIds.filter((x) => x !== 'zhiji_zhibi') }));
    for (let seed = 1; seed <= 10; seed++) {
      const r: any = runBattle({ myTeam: team(withJz), enemyTeam: team(enemy), seed, maxRounds: 8 } as any);
      const lock = r.events.find((e: any) => e.type === 'skill_target' && e.skillId === 'jiuzhan_shumou');
      expect(lock.targetIds.sort()).toEqual(['h24', 'h807']);
    }
  });
});
