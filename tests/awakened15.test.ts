/** 典藏战法觉醒 15 级（本地补丁）：路径有效 + 与网易大神公布的 15 级数值对得上 */
import { describe, it, expect } from 'vitest';
import { SKILL_REGISTRY } from '../src/data/skills';
import { AWAKEN15_OPS, awakenSkill15 } from '../src/data/awakened15';

const S = (id: string) => awakenSkill15(SKILL_REGISTRY[id]) as any;

describe('典藏 15 级', () => {
  it('14 张配置的路径全部有效，且不改原注册表', () => {
    for (const id of Object.keys(AWAKEN15_OPS)) {
      const before = JSON.stringify(SKILL_REGISTRY[id]);
      expect(() => awakenSkill15(SKILL_REGISTRY[id])).not.toThrow();
      expect(JSON.stringify(SKILL_REGISTRY[id])).toBe(before);
    }
    expect(Object.keys(AWAKEN15_OPS)).toHaveLength(14);
  });

  it('鼎足江东：恢复 95.8%、增伤 21.7%，发动率不变', () => {
    const s = S('dingzujiangdong');
    expect(s.output[0].rate).toBeCloseTo(95.83, 1);
    expect(s.output[3].status.rate).toBeCloseTo(0.2172, 3);
    expect(s.triggerRate).toBe(SKILL_REGISTRY.dingzujiangdong.triggerRate);
  });

  it('汜水关：伤害 230%、动摇 166.1%', () => {
    const s = S('sishuiguan');
    expect(s.output[2].rate).toBeCloseTo(230, 0);
    expect(s.output[0].outputs[0].status.rate).toBeCloseTo(166.1, 0);
  });

  it('当阳桥发动率 48.3%，河内世泽 40.6%', () => {
    expect(S('dangyangqiao').triggerRate).toBeCloseTo(0.4833, 3);
    expect(S('heneishize').triggerRate).toBeCloseTo(0.4056, 3);
  });

  it('几率封顶：单骑救主 100%、七擒七纵 62.5%（2026-12-03 战报实测）', () => {
    expect(S('danqijiuzhu').onHurt.rate).toBe(1);
    expect(S('qiqin_qizong').instanceGuard.rate).toBeCloseTo(0.625, 3);
  });
});
