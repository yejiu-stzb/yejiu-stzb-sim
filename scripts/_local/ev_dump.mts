import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
process.env.CAL_HEAL ??= '2'; process.env.CITY_BONUS ??= '20';
await (initHeroDB as any)?.();
const P = JSON.parse(readFileSync(process.argv[2], 'utf8'));
const a = P.find((p: any) => p.name === process.argv[3]), b = P.find((p: any) => p.name.startsWith(process.argv[4]));
const POS = ['大营', '中军', '前锋'];
const t = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i] as any, 120, 'classic'));
let shown = 0;
for (let seed = 1; seed < 40 && shown < 25; seed++) {
  const r: any = runBattle({ myTeam: t(a), enemyTeam: t(b), seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  for (let i = 0; i < r.events.length; i++) { const e = r.events[i]; if (e.skillId === 'heneishize' && shown < 25) { const { breakdown, mods, modifiers, ...rest } = e; console.log(JSON.stringify(rest).slice(0, 300)); shown++; } }
}
