// 野韭版：校验对手池预设（与 tests/hot_presets.test.ts 同口径），一次列出全部不合规项
import { readFileSync } from 'node:fs';
import { HERO_RECORDS } from '../../web/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { BAIJIA_SKILLS } from '../../src/data/baijia';
import { SECONDARY_TROOPS, traitsFor } from '../../src/engine/secondaryTroop';
import { HERO_SECONDARY_TROOPS } from '../../src/data/secondaryTroops';
import { AFFIXES, TREASURES_BY_ID } from '../../src/data/treasures';
const file = process.argv[2] ?? 'presets/yejiu-main-pool.json';
const P = JSON.parse(readFileSync(file, 'utf8')) as { name: string; slots: any[] }[];
let bad = 0;
for (const p of P) p.slots.forEach((s, i) => {
  const at = `${p.name} 第${i + 1}槽 ${HERO_RECORDS[s.heroId]?.name ?? s.heroId}`;
  const err = (m: string) => { bad++; console.log(`${at}：${m}`); };
  if (!HERO_RECORDS[s.heroId]) err('武将不在库');
  for (const id of s.extraSkillIds ?? []) if (!SKILL_REGISTRY[id] && !(BAIJIA_SKILLS as any)[id]) err(`战法 ${id} 不在库`);
  const troop = s.secondaryTroop;
  if (troop) {
    if (!(SECONDARY_TROOPS as any)[troop]) err(`二级兵种 ${troop} 不在库`);
    const dirs = (HERO_SECONDARY_TROOPS as any)[s.heroId] ?? [];
    if (!dirs.includes(troop)) err(`转换方向没有 ${troop}（可选 ${dirs.join('/')}）`);
    const pool = traitsFor(troop);
    for (const t of s.secondaryTraits ?? []) if (!pool.includes(t)) err(`特性 ${t} 不属于 ${troop}（可选 ${pool.join('/')}）`);
  }
  if (s.treasure) {
    const t: any = TREASURES_BY_ID[s.treasure.treasureId];
    if (!t) err(`宝物 ${s.treasure.treasureId} 不在库`);
    else if (s.treasure.affix) {
      const { name, value } = s.treasure.affix;
      if (!(t.affixPool ?? []).includes(name)) err(`宝物「${t.name}」词条池没有「${name}」（可选 ${(t.affixPool ?? []).join('/')}）`);
      const d: any = (AFFIXES as any)[name];
      if (d && (value < d.min || value > d.max)) err(`词条「${name}」${value} 超出 ${d.min}~${d.max}`);
    }
  }
});
console.log(bad ? `共 ${bad} 处不合规` : '全部合规');
