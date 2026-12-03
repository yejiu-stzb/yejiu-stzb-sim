// 每个我方武将：造成伤害、治疗、承受伤害、剩余兵力（场均），对手池逐队
// npx tsx scripts/_local/probe_hero.mts <presets.json> <我方前缀> [场数/队]
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, me, n] = process.argv.slice(2);
const P = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const N = Number(n ?? 100);
const MAIN = (process.env.ENEMY ?? '测敌02,主流02,测敌06,测敌12,测敌13,测敌04,主流07,测敌01,主流13,主流14,主流15,主流10,主流11,主流12').split(',');
const mp = P.find((p: any) => p.name.startsWith(me));
const strip = (x: any) => String(x ?? '');
if (process.env.SAMPLE) { const r: any = runBattle({ myTeam: team(mp), enemyTeam: team(P.find((p: any) => p.name.startsWith('测敌02'))), seed: 1, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any); const seen = new Set(); for (const e of r.events) { if (!seen.has(e.type)) { seen.add(e.type); console.log(JSON.stringify(e).slice(0, 300)); } } console.log(Object.keys(r)); process.exit(0); }
for (const ek of MAIN) {
  const ep = P.find((p: any) => p.name.startsWith(ek)); if (!ep) continue;
  const my0 = team(mp); let ids: string[] = []; const nm = my0.map((g: any) => g.name);
  const agg = [0,1,2].map(() => ({ dmg: 0, heal: 0, taken: 0, dead: 0, end: 0 }));
  for (let seed = 1; seed <= N; seed++) {
    const r: any = runBattle({ myTeam: team(mp), enemyTeam: team(ep), seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
    ids = r.myTeam.map((g: any) => g.id ?? g.unitId); r.finalMyTroops.forEach((t: number, i: number) => agg[i].end += t);
    for (const e of r.events) {
      const d = typeof e.damage === 'number' ? e.damage : undefined;
      if (d !== undefined && ['damage', 'attack_hit', 'split_damage', 'dot_tick'].includes(e.type)) {
        const si = ids.indexOf(strip(e.sourceId)); if (si >= 0) agg[si].dmg += d;
        const ti = ids.indexOf(strip(e.targetId ?? e.unitId)); if (ti >= 0) agg[ti].taken += d;
      }
      if (e.type === 'heal' && typeof (e.amount ?? e.heal) === 'number') { const si = ids.indexOf(strip(e.sourceId ?? e.unitId)); if (si >= 0) agg[si].heal += e.amount ?? e.heal; }
      if (e.type === 'unit_dead' && e.side !== 'enemy') { const ti = ids.indexOf(strip(e.unitId ?? e.targetId)); if (ti >= 0) agg[ti].dead++; }
    }
  }
  console.log(ek + '\t' + nm.map((x: string, i: number) => `${x} 伤${Math.round(agg[i].dmg / N)} 疗${Math.round(agg[i].heal / N)} 受${Math.round(agg[i].taken / N)} 剩${Math.round(agg[i].end / N)} 阵亡${Math.round(100 * agg[i].dead / N)}%`).join(' | '));
}
