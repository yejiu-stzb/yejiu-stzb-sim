// 打印指定战法每次命中的完整事件（含 breakdown / mods），以及双方面板
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
process.env.CAL_HEAL ??= '2'; process.env.CITY_BONUS ??= '20';
await (initHeroDB as any)?.();
const [bf, pf, pname, re, seedArg] = process.argv.slice(2);
const b: any = Object.values(JSON.parse(readFileSync(bf, 'utf8')))[0];
const mine = JSON.parse(readFileSync(pf, 'utf8')).find((p: any) => p.name === pname);
const heroes: any[] = JSON.parse(readFileSync('web/data/heroes.json', 'utf8')); const H = new Map(heroes.map((h) => [h.id, h]));
const nameToSkill = new Map<string, string>(Object.entries(SKILL_REGISTRY).map(([k, v]: any) => [v.name, k]));
const templ = new Map<string, any>();
for (const p of [...JSON.parse(readFileSync('presets/yejiu-main-pool.json', 'utf8')), ...JSON.parse(readFileSync('web/data/hot_presets.json', 'utf8')).entries]) for (const s of p.slots ?? []) if (s?.heroId && !templ.has(s.heroId)) templ.set(s.heroId, s);
const POS = ['大营', '中军', '前锋'] as const;
const en = b.defend.filter(Boolean).map((r: any) => { const h = H.get(r.heroId); const t = templ.get(r.heroId) ?? {};
  return { heroId: r.heroId, level: r.level, redness: r.redness, extraSkillIds: r._skills.filter((n: string) => n !== h?.mainSkillName).map((n: string) => nameToSkill.get(n)).filter(Boolean).slice(0, 2), freePoints: t.freePoints ?? { attack: 0, defense: 0, strategy: 0, speed: 0 }, secondaryTroop: t.secondaryTroop, secondaryTraits: t.secondaryTraits, chenshou: t.chenshou, _t0: r._t0, treasure: r._gear ? { treasureId: r._gear } : t.treasure }; });
const my = mine.slots.map((s: any, i: number) => ({ ...s, _t0: b.attack[i]._t0 }));
const build = (sl: any[]) => sl.map((s, i) => { const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic'); return { ...g, maxTroops: Math.min(g.maxTroops, s._t0) }; });
const M = build(my), E = build(en);
for (const g of [...M, ...E]) console.log(g.name, 'atk', g.attack, 'def', g.defense, 'int', g.strategy, 'spd', g.speed, 'troops', g.maxTroops);
const r: any = runBattle({ myTeam: M, enemyTeam: E, seed: 777000 + Number(seedArg ?? 1), maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
const nm = (id: string) => [...M, ...E].find((g: any) => g.id === id)?.name ?? id;
let rr = 0;
for (const e of r.events) { if (e.type === 'round_start') rr = e.round; const sn = (SKILL_REGISTRY as any)[e.skillId]?.name ?? ''; if (e.type === 'damage' && new RegExp(re).test(sn)) console.log('R' + rr, sn, nm(e.sourceId), '→', nm(e.targetId), e.damage, JSON.stringify(e.breakdown ?? {}), JSON.stringify(e.mods ?? e.modifiers ?? '')); }
