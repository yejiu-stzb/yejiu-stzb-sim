// 核对预设建出来的武将：npx tsx scripts/_local/check_presets.mts <presets.json> <名字前缀>
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { initHeroDB } from '../../src/data/heroes';
await initHeroDB?.();
const [file, prefix] = process.argv.slice(2);
const P = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
for (const p of P.filter((x: any) => x.name.startsWith(prefix))) {
  const g = p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic')) as any[];
  console.log(p.name);
  for (const x of g) console.log('   ', x.position, x.name, [...x.activeSkillIds, ...x.commandSkillIds, ...x.passiveSkillIds, ...x.pursuitSkillIds].join(','), '|', x.secondaryTroop ?? '', JSON.stringify(x.secondaryTraits ?? []), '| 攻防谋速', x.attack, x.defense, x.strategy, x.speed);
}
