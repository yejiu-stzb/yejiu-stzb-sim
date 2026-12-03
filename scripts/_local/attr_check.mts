// 属性核对（2026-12-01）：模拟器建出的四维 vs 战报（武将基础 + attr_add/100）
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { initHeroDB } from '../../src/data/heroes';
import { cityBonus } from '../../src/engine/formulas';
process.env.CITY_BONUS ??= '20';
await (initHeroDB as any)?.();
const [file, name, add] = process.argv.slice(2);
const p = JSON.parse(readFileSync(file, 'utf8')).find((x: any) => x.name === name);
const heroes: any[] = JSON.parse(readFileSync('web/data/heroes.json', 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const adds = add.split(';').filter(Boolean).map((s) => s.split(',').map(Number));
p.slots.forEach((s: any, i: number) => {
  const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic');
  const h = heroes.find((x) => x.id === s.heroId);
  const b = h?.baseStats ?? h?.base ?? h;
  const cb = cityBonus();
  const sim = [g.attack, g.defense, g.strategy, g.speed].map((v) => +(v + cb).toFixed(1));
  const a = adds[i];
  console.log(g.name, 'Lv' + s.level, '红' + s.redness, '兵', g.maxTroops, '| 模拟(含城+20)', sim.join('/'), '| 战报attr_add/100', a.slice(0, 4).map((v) => v / 100).join('/'), '| 基础', JSON.stringify(b && { a: b.attack, d: b.defense, s: b.strategy, v: b.speed }));
});
