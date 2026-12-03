import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file] = process.argv.slice(2);
const [A, B] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => { const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic'); return s._t0 ? { ...g, maxTroops: Math.min(g.maxTroops, s._t0) } : g; });
const r: any = runBattle({ myTeam: team(A), enemyTeam: team(B), seed: 1, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
let round = 0, shown = 0;
for (const e of r.events) {
  if (e.type === 'round_start') round = e.round;
  if (round <= 2 && (e.type === 'status_applied' || e.type === 'status_add' || e.type === 'buff' || e.type === 'debuff') && (e.targetId === 'h683' || e.unitId === 'h683')) console.log('R' + round, JSON.stringify(e).slice(0, 300));
  if (e.type === 'damage' && e.skillId === 'wubing_zhilie' && shown < 1) { shown++; console.log('R' + round, JSON.stringify(e, null, 0)); }
}
const types = new Set(r.events.map((e: any) => e.type)); console.log([...types].join(' '));
