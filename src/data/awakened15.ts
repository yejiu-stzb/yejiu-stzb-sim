/**
 * 典藏战法觉醒 15 级（本地补丁 2026-11-09）
 *
 * 口径：觉醒后可升到 15 级，数值按每级线性"简单累加"：
 *   v15 = v10 + (v10 − v1) × 5/9
 * 1 级数值取自 `scripts/skill_extra.json` 的 `desc(level1)`；14 张典藏战法里，带百分号的数值除人中吕布的 50%
 * 以外，1 级都是 10 级的一半 ⇒ 15 级 = 10 级 × (1 + 5/18) = ×1.27778。
 * 发动率只有官方给区间的才随等级涨：河内世泽 25%~35% → 40.56%，当阳桥 25%~40% → 48.33%；其余是固定发动率。
 * 几率类封顶 100%。「大幅降低」哨兵（±HUGE_MODIFIER_RATE）不缩放。
 *
 * 核对样本（网易大神《典藏战法15级效果》，2024-01-10）：
 *   鼎足江东 恢复 75%→95.8%、增伤 17%→21.7%；汜水关 180%→230%、动摇 130%→166.1%；当阳桥 发动率 40%→48.3%。
 *
 * 河内世泽：子战法伤害已由 action.ts 的 chain 觉醒倍率处理，这里只补发动率。
 */
import type { Skill } from '../engine/types';

export const AWAKEN_FACTOR = 1 + 5 / 18;

type Op = { path: string; cap?: number } | { path: string; set: number };

const F = (path: string, cap?: number): Op => ({ path, cap });

/** 每张典藏战法需要放大的字段（路径相对于战法对象；数组下标直接写数字） */
export const AWAKEN15_OPS: Record<string, Op[]> = {
  heneishize: [{ path: 'triggerRate', set: 0.35 + (0.35 - 0.25) * (5 / 9) }],
  sishuiguan: [
    F('output.0.outputs.0.status.rate'), F('output.0.outputs.0.detonate.rate'),
    F('output.1.outputs.0.status.rate'), F('output.1.outputs.0.detonate.rate'),
    F('output.2.rate'),
  ],
  taoyuanjieyi: [
    F('roundStartRepeat.output.0.outputs.0.rate'), F('roundStartRepeat.output.0.outputs.0.growthRate'),
    F('roundStartRepeat.output.1.outputs.0.rate'), F('roundStartRepeat.output.1.outputs.0.growthRate'),
  ],
  xiaoxiong: [
    F('output.0.outputs.0.status.0.amount'), F('output.0.outputs.0.status.1.amount'), F('output.0.outputs.0.status.2.amount'),
    F('roundStartRepeat.output.0.chance', 1),
  ],
  fengyiting: [
    F('output.0.outputs.0.status.rate'), F('output.0.outputs.0.status.hurtStackPer'),
    F('output.1.outputs.0.status.rate'), F('output.1.outputs.0.status.hurtStackPer'),
    F('output.2.output.0.rate'),
  ],
  // 人中吕布：200% 伤害随等级；「50%」1 级也是 50% → 不动
  renzhonglvbu: [F('output.0.outputs.0.rate'), F('output.1.outputs.0.rate')],
  dingzujiangdong: [
    F('output.0.rate'), F('output.0.growthRate'),
    F('output.1.outputs.0.status.rate'), F('output.1.outputs.0.status.growthRate'),
    F('output.2.outputs.0.rate'), F('output.2.outputs.0.growthRate'),
    F('output.3.status.rate'), F('output.3.status.growthRate'),
    F('output.4.status.rate'), F('output.4.status.growthRate'),
  ],
  danqijiuzhu: [F('onHurt.rate', 1), F('onHurt.output.1.status.rate'), F('onHurt.output.1.status.growthRate')],
  huoshaolianying: [
    F('output.1.rate'), F('output.1.growthRate'), F('output.2.status.rate'), F('output.2.status.growthRate'),
    F('output.3.rate'), F('output.3.growthRate'), F('output.4.status.rate'), F('output.4.status.growthRate'),
    F('output.5.rate'), F('output.5.growthRate'), F('output.6.status.rate'), F('output.6.status.growthRate'),
    F('output.7.outputs.0.status.rate'), F('output.7.outputs.0.status.growthRate'),
    F('output.8.outputs.0.status.rate'), F('output.8.outputs.0.status.growthRate'),
  ],
  weizhen_xiaoyao: [
    F('output.0.outputs.0.status.rate'), F('output.1.outputs.0.status.rate'),
    F('output.2.status.rate'), F('output.2.status.growthRate'),
  ],
  dangyangqiao: [{ path: 'triggerRate', set: 0.4 + (0.4 - 0.25) * (5 / 9) }, F('output.1.outputs.0.status.rate')],
  zhengshi_zhibian: [F('enemyDamageThreshold.output.1.outputs.0.rate'), F('allyRecast.rate', 100)],
  dingjunshan: [
    F('onActSegments.0.output.1.outputs.0.snipeChance', 1),
    F('onActSegments.0.output.2.outputs.0.snipeChance', 1),
  ],
  // 规避/抵御几率：本地补丁 2026-12-03 按详细战报 gg 判定值实测（117 次，士气 103~137）取 62.5%——
  // 套 moraleTriggerRate 后 9 个士气档 8 个与实战整数完全一致；线性外推的 63.9% 在士气 110/120/130 各高 1~2 点。
  qiqin_qizong: [{ path: 'instanceGuard.rate', set: 0.625 }, F('instanceGuard.punish.1.outputs.0.status.amount')],
};

function applyOp(root: Record<string, unknown>, op: Op): void {
  const keys = op.path.split('.');
  let cur: any = root;
  for (let i = 0; i < keys.length - 1; i++) {
    cur = cur?.[keys[i]];
    if (cur == null) throw new Error(`觉醒路径不存在：${op.path}`);
  }
  const last = keys[keys.length - 1];
  if (typeof cur[last] !== 'number') throw new Error(`觉醒路径不是数值：${op.path}`);
  if ('set' in op) { cur[last] = op.set; return; }
  const v = cur[last] * AWAKEN_FACTOR;
  cur[last] = op.cap != null ? Math.sign(v) * Math.min(Math.abs(v), op.cap) : v;
}

/** 深拷贝（数组 / 普通对象逐层复制；函数等非普通值按引用保留） */
function deepClone<T>(v: T): T {
  if (Array.isArray(v)) return v.map(deepClone) as unknown as T;
  if (v && typeof v === 'object' && Object.getPrototypeOf(v) === Object.prototype) {
    const o: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v as Record<string, unknown>)) o[k] = deepClone(x);
    return o as T;
  }
  return v;
}

/** 返回 15 级版本的战法（深拷贝，不改原注册表）；非典藏 / 无配置返回原对象 */
export function awakenSkill15(skill: Skill): Skill {
  const ops = AWAKEN15_OPS[skill.id];
  if (!ops) return skill;
  const copy = deepClone(skill) as unknown as Record<string, unknown>;
  for (const op of ops) applyOp(copy, op);
  return copy as unknown as Skill;
}
