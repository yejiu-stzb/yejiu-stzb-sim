// 逐次打印曹彰五兵之烈：目标、每下伤害、目标兵力/防御（本地排查用）
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, n, sk] = process.argv.slice(2);
const [A, B] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => { const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic'); return s._t0 ? { ...g, maxTroops: Math.min(g.maxTroops, s._t0) } : g; });
const SK = sk ?? 'wubing_zhilie';
let casts = 0, hits = 0, dmg = 0;
for (let seed = 1; seed <= Number(n ?? 3); seed++) {
  const my = team(A), en = team(B);
  if (seed === 1) for (const g of [...my, ...en]) console.log(g.name, 'atk', Math.round(g.attack ?? g.stats?.attack), 'def', Math.round(g.defense ?? g.stats?.defense), 'str', Math.round(g.strategy ?? g.stats?.strategy), 'spd', Math.round(g.speed ?? g.stats?.speed), 'troops', g.maxTroops);
  const r: any = runBattle({ myTeam: my, enemyTeam: en, seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  let round = 0;
  for (const e of r.events) {
    if (e.type === 'round_start') round = e.round;
    if (e.type === 'skill_cast' && e.skillId === SK) { casts++; if (seed <= 2) console.log(`s${seed} R${round} cast`, e.detail ?? ''); }
    if (e.type === 'damage' && e.skillId === SK && typeof e.damage === 'number') { hits++; dmg += e.damage; if (seed <= 2) console.log(`   hit ${e.targetId} ${e.damage}`, JSON.stringify(e).slice(0, 400)); }
  }
}
console.log({ casts, hits, dmg, perCast: Math.round(dmg / casts), perHit: Math.round(dmg / hits) });
