// 探针：统计我方身上的 status_conflict（减伤冲突等）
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
const ids = new Set(en.map((g: any) => g.id));
const N = Number(nArg ?? 50); const acc: Record<string, number> = {};
for (let i = 0; i < N; i++) {
  const r: any = runBattle({ myTeam: structuredClone(me), enemyTeam: structuredClone(en), seed: 777001 + i, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  for (const e of r.events) if (e.type === 'status_inflicted' && e.statusType === 'rampage' && ids.has(e.unitId)) { const k = `${e.unitId} ${e.statusType} ${e.sourceSkillType ?? ''} ${String(e.detail ?? '').slice(0, 40)}`; acc[k] = (acc[k] ?? 0) + 1; }
}
for (const [k, v] of Object.entries(acc)) console.log(`${k}\t每场 ${(v / N).toFixed(2)}`);
