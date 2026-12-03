// 属性刀链路：每场按回合统计 举贤决机伤害次数、缓师徐持触发次数，以及「举贤伤害之后紧跟缓师」的连锁次数
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, n] = process.argv.slice(2);
const [A, B] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const N = Number(n ?? 100);
const per: Record<number, { jx: number; jxd: number; hs: number; chain: number }> = {};
let sample: string[] = [];
for (let seed = 1; seed <= N; seed++) {
  const r: any = runBattle({ myTeam: team(A), enemyTeam: team(B), seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  let round = 0, last = '';
  for (const e of r.events) {
    if (e.type === 'round_start') round = e.round;
    const p = (per[round] ??= { jx: 0, jxd: 0, hs: 0, chain: 0 });
    if (e.type === 'damage' && e.skillId === 'juxian_jueji') { p.jx++; p.jxd += e.damage; }
    const isHs = (e.skillId === 'huanshi_xuchi') && (e.type === 'status_inflicted' || e.type === 'skill_trigger');
    if (isHs) { p.hs++; if (last === 'jx') p.chain++; }
    if (e.type === 'damage') last = e.skillId === 'juxian_jueji' ? 'jx' : 'other';
    if (seed === 1 && round <= 2 && (e.skillId === 'juxian_jueji' || e.skillId === 'huanshi_xuchi') && sample.length < 40) sample.push(`R${round} ${e.type} ${e.targetId ?? e.unitId ?? ''} ${e.damage ?? ''} ${e.detail ?? e.statusType ?? ''}`);
  }
}
console.log(sample.join('\n'));
for (const [k, v] of Object.entries(per)) console.log(`R${k}: 举贤伤害 ${(v.jx / N).toFixed(1)} 次 ${Math.round(v.jxd / N)}，缓师事件 ${(v.hs / N).toFixed(1)}，举贤后紧跟缓师 ${(v.chain / N).toFixed(1)}`);
