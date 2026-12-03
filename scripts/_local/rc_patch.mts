// real_cmp 包一层：按环境变量临时改战法数值再跑（本地实验，不改源码）
// FANJI=0.9 → 反计之策「主动伤害大幅下降」改为 −90%（与其它增伤相加），缺省保持 −1000%
import { SKILL_REGISTRY } from '../../src/data/skills';
const f = process.env.FANJI;
if (f) {
  const s: any = (SKILL_REGISTRY as any).fanji_zhence;
  s.output[0].status.rate = -Number(f);
  console.error(`[patch] 反计之策 rate = ${s.output[0].status.rate}`);
}
await import('./real_cmp.mts');
