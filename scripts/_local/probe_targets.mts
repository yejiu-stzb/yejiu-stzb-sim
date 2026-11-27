// 统计某战法每次施放的目标数：npx tsx scripts/_local/probe_targets.mts <presets.json> <我方> <对手> <skillId> [场数]
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
await initHeroDB?.();
const [file, me, en, sid, n] = process.argv.slice(2);
const P = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (name: string) => P.find((p: any) => p.name.startsWith(name)).slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const hist: Record<string, number> = {};
const names: Record<string, number> = {};
for (let seed = 1; seed <= Number(n ?? 50); seed++) {
  const r = runBattle({ myTeam: team(me), enemyTeam: team(en), seed, maxRounds: 8 } as any);
  for (const e of r.events as any[]) {
    if (e.skillId === sid && Array.isArray(e.targetIds)) {
      const k = `${e.type}:${e.targetIds.length}`; hist[k] = (hist[k] ?? 0) + 1;
      for (const t of e.targetIds) names[t] = (names[t] ?? 0) + 1;
    }
  }
}
console.log(hist, names);
