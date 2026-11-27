// 探针：我方各武将平均剩余兵力、对方剩余兵力、我方各武将平均造成伤害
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
const N = Number(nArg ?? 200);
const my = [0, 0, 0], enm = [0, 0, 0], dmg: Record<string, number> = {};
let win = 0, loss = 0, rounds = 0;
const myIds = new Set(me.map((g) => g.id));
for (let i = 0; i < N; i++) {
  const r: any = runBattle({ myTeam: structuredClone(me), enemyTeam: structuredClone(en), seed: 777001 + i, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  r.finalMyTroops.forEach((v: number, k: number) => (my[k] += v));
  r.finalEnemyTroops.forEach((v: number, k: number) => (enm[k] += v));
  if (r.result === 'win') win++; else if (r.result === 'loss') loss++;
  rounds += r.rounds;
  for (const e of r.events) if (e.type === 'damage' && e.sourceId && myIds.has(e.sourceId) && !String(e.targetId ?? '').startsWith('x')) dmg[e.sourceId] = (dmg[e.sourceId] ?? 0) + (e.amount ?? e.damage ?? 0);
}
console.log(`胜 ${(100 * win / N).toFixed(0)} 负 ${(100 * loss / N).toFixed(0)} 平均回合 ${(rounds / N).toFixed(1)}`);
console.log('我方剩兵', me.map((g, k) => `${g.name} ${(my[k] / N).toFixed(0)}`).join(' / '));
console.log('敌方剩兵', en.map((g, k) => `${g.name} ${(enm[k] / N).toFixed(0)}`).join(' / '));
console.log('我方伤害', Object.entries(dmg).map(([k, v]) => `${k} ${(v / N).toFixed(0)}`).join(' / ') || '(无 damage 事件字段)');
