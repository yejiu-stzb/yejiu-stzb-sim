// 探针：我方被围困次数、治疗被围困挡掉次数、实际治疗量（按战法）、敛众/七擒等
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, myName, enemyKey, nArg] = process.argv.slice(2);
const P = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter(Boolean);
const me: any[] = team(P.find((p: any) => p.name === myName));
const en: any[] = team(P.find((p: any) => p.name.startsWith(enemyKey)));
const ids = new Set(me.map((g) => g.id));
const N = Number(nArg ?? 300); const acc: Record<string, number> = {};
const inc = (k: string, v = 1) => (acc[k] = (acc[k] ?? 0) + v);
let lossTroops = 0;
for (let i = 0; i < N; i++) {
  const r: any = runBattle({ myTeam: structuredClone(me), enemyTeam: structuredClone(en), seed: 777001 + i, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  for (const e of r.events) {
    if (e.type === 'status_inflicted' && e.statusType === 'siege' && ids.has(e.unitId)) inc('被围困（次）');
    if (e.type === 'siege_blocked' && ids.has(e.unitId)) inc('治疗被围困挡掉（次）');
    if (e.type === 'control_immune_blocked' && e.statusType === 'siege' && ids.has(e.unitId)) inc('围困被免疫挡掉（次）');
    if (e.type === 'heal' && ids.has(e.targetId) && e.skillName === '光武中兴' && e.amount > 0) inc('光武实际回血（次）');
    if (e.type === 'damage' && ids.has(e.sourceId) && e.skillName === '光武中兴' && e.subSkill) inc('光武子战法命中（段）');
    if (e.type === 'heal' && ids.has(e.targetId)) inc('治疗量·' + e.skillName, e.amount);
    if (e.type === 'damage' && ids.has(e.targetId)) lossTroops += e.damage;
  }
}
for (const [k, v] of Object.entries(acc).sort()) console.log(`${k}\t每场 ${(v / N).toFixed(k.startsWith('治疗量') ? 0 : 2)}`);
console.log(`我方受到伤害\t每场 ${(lossTroops / N).toFixed(0)}`);
