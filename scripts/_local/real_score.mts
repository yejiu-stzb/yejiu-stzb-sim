/**
 * 真实对手池 · 收益分版（2026-12-02）：同 real_pool 的对手构造，输出收益分 + R3 前杀人率。
 * 用法：npx tsx scripts/_local/real_score.mts <presets.json> <名字文件> <每组场数> <real.json>
 * 原说明：真实对手池（本地用，2026-12-01）：用战报里真实碰到过的对手阵容当测试池，评估候选阵容。
 * 用法：npx tsx scripts/_local/real_pool.mts <presets.json> <名字文件> <每个对手场数> <real.json>
 * - 对手 = 战报里我方任一队伍、双方开战兵力 ≥3000 的场次的对面三人（武将/等级/红度/战法/四维按战报，
 *   兵种特性按池里同名武将模板，宝物谶书不加——战报没有对手宝物信息）。同一阵容（武将+战法+等级+红度）去重。
 * - 双方都按满编兵力打；我方 = 预设里的候选阵容（带宝物）。
 * - 输出：加权胜率（斩首胜 + 优势平）、斩首胜、被斩首，以及按对手类型分组。
 */
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
import { freePointBudget } from '../../web/heroes';

process.env.CAL_HEAL ??= '2'; process.env.CITY_BONUS ??= '20';
await initHeroDB?.();
const [presetFile, namesFile, runsArg, realFile] = process.argv.slice(2);
const runs = Number(runsArg ?? 40);
const presets: any[] = JSON.parse(readFileSync(presetFile, 'utf8'));
const names = readFileSync(namesFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const real: any[] = JSON.parse(readFileSync(realFile, 'utf8'));
const heroes: any[] = JSON.parse(readFileSync('web/data/heroes.json', 'utf8'));
const heroIds = new Set(heroes.map((h) => h.id));
const heroNameOf = new Map(heroes.map((h) => [h.id, h.name]));
const byName = new Map<string, string[]>();
for (const h of heroes) byName.set(h.name, [...(byName.get(h.name) ?? []), h.id]);
const nameToSkill = new Map(Object.entries(SKILL_REGISTRY).map(([k, v]: any) => [v.name, k]));
const templ = new Map<string, any>();
for (const p of [...JSON.parse(readFileSync('presets/yejiu-main-pool.json', 'utf8')), ...JSON.parse(readFileSync('web/data/hot_presets.json', 'utf8')).entries])
  for (const s of p.slots ?? []) if (s?.heroId && !templ.has(s.heroId)) templ.set(s.heroId, s);
const DIMS = ['attack', 'defense', 'strategy', 'speed'] as const;
const POS = ['大营', '中军', '前锋'] as const;
const awakenedSkillIds = Object.keys(AWAKEN15_OPS);

function simHeroId(gid: string, name: string): string | undefined {
  for (const off of [100000, 130000]) {
    const guess = `h${Number(gid) - off}`;
    const n = heroNameOf.get(guess);
    if (n === name || n === `XP${name}`) return guess;
  }
  const c = byName.get(name) ?? [];
  return c.length === 1 ? c[0] : undefined;
}
function enemySlot(h: any, attr: string | undefined): any {
  const hid = simHeroId(h.id, h.hero);
  if (!hid || !heroIds.has(hid)) return null;
  const extra = (h.skills ?? []).slice(1).map(([n]: [string]) => nameToSkill.get(n) ?? (n === '200293' ? 'dingjunshan' : undefined)).filter(Boolean);
  const a = (attr ?? '').split(',').map(Number);
  const main = a.length >= 4 ? DIMS[a.slice(0, 4).indexOf(Math.max(...a.slice(0, 4)))] : 'attack';
  const t = templ.get(hid) ?? {};
  return {
    heroId: hid, extraSkillIds: extra, level: h.lv, redness: h.star ?? 0,
    freePoints: { attack: 0, defense: 0, strategy: 0, speed: 0, [main]: freePointBudget(hid, h.star ?? 0, h.lv) },
    ...(t.secondaryTroop ? { secondaryTroop: t.secondaryTroop } : {}),
    ...(t.secondaryTraits ? { secondaryTraits: t.secondaryTraits } : {}),
    _attr: a,
  };
}
const build = (slots: any[]) => slots.map((s, i) => {
  const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic');
  const a = s._attr;
  if (a && a.length >= 4 && a.slice(0, 4).every((x: number) => x > 0)) [g.attack, g.defense, g.strategy, g.speed] = a.slice(0, 4).map((x: number) => x / 100);
  return g;
});

// 收集真实对手
const split = (s: string) => (s ?? '').split(';').filter(Boolean);
const opps = new Map<string, { key: string; slots: any[] }>();
for (const o of real) {
  if (o.defend?.length === 3 && !o._fixed) { const r = o.defend.map((h: any) => h.skills); o.defend.forEach((h: any, i: number) => (h.skills = r[2 - i])); o._fixed = true; }
  const [me, en] = o.me_att ? [o.attack, o.defend] : [o.defend, o.attack];
  const [hm, he] = o.me_att ? [o.hp_a, o.hp_d] : [o.hp_d, o.hp_a];
  if (!me || me.length !== 3 || !en || en.length !== 3 || hm < 3000 || he < 3000) continue;
  const ae = split(o.me_att ? o.defend_attr : o.attack_attr);
  const slots = en.map((h: any, i: number) => enemySlot(h, ae[i]));
  if (slots.some((s: any) => !s)) continue;
  const key = en.map((h: any) => `${h.hero}${h.lv}/${h.star}【${(h.skills ?? []).slice(1).map((x: any) => x[0]).join('+')}】`).join(' ');
  if (!opps.has(key)) opps.set(key, { key: en.map((h: any) => h.hero).join('/'), slots });
}
const oppList = [...opps.values()];
console.log(`真实对手（去重后）${oppList.length} 组，每组 ${runs} 场；校准：恢复倍率 ×${process.env.CAL_HEAL}`);

const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
console.log(['名字', '收益分', '斩首胜%', '优势平%', '劣势平%', '被斩首%', '杀伤率%', '我剩余%', '交换比', 'R3前杀人%', 'R3前斩首%'].join('\t'));
for (const n of names) {
  const p = presets.find((x) => x.name === n);
  if (!p) { console.log(`找不到预设：${n}`); continue; }
  const my0 = build(p.slots); const myStart = sum(my0.map((g: any) => g.maxTroops));
  const T = { w: 0, da: 0, dd: 0, l: 0, kill: 0, keep: 0, eL: 0, mL: 0, k3: 0, w3: 0 }; let M = 0;
  for (const [oi, op] of oppList.entries()) {
    const en0 = build(op.slots); const enStart = sum(en0.map((g: any) => g.maxTroops));
    for (let i = 0; i < runs; i++) {
      const swap = i % 2 === 1; M++;
      const r: any = runBattle({ myTeam: structuredClone(swap ? en0 : my0), enemyTeam: structuredClone(swap ? my0 : en0), seed: 777001 + oi * 1000 + i, maxRounds: 8, awakenedSkillIds } as any);
      const [mT, eT] = swap ? [r.finalEnemyTroops, r.finalMyTroops] : [r.finalMyTroops, r.finalEnemyTroops];
      const res = swap ? (r.result === 'win' ? 'loss' : r.result === 'loss' ? 'win' : 'draw') : r.result;
      const m = sum(mT) / myStart, e = sum(eT) / enStart;
      T.kill += 1 - e; T.keep += m; T.eL += enStart - sum(eT); T.mL += myStart - sum(mT);
      if (res === 'win') T.w++; else if (res === 'loss') T.l++; else if (m > e) T.da++; else T.dd++;
      let k3 = 0, w3 = 0;
      for (const ev of r.events) if (ev.type === 'round_end' && ev.round <= 3) { const et = swap ? ev.myTroops : ev.enemyTroops; if (et.some((x: number) => x <= 0)) k3 = 1; if (et[0] <= 0) w3 = 1; }
      if (res === 'win' && (r.rounds ?? 9) <= 3) { k3 = 1; w3 = 1; }
      T.k3 += k3; T.w3 += w3;
    }
  }
  const pc = (x: number) => ((100 * x) / M).toFixed(1);
  const score = (35 * T.kill + 25 * T.keep + 25 * T.w + 15 * (M - T.l)) / M;
  console.log([n, score.toFixed(1), pc(T.w), pc(T.da), pc(T.dd), pc(T.l), pc(T.kill), pc(T.keep), (T.eL / Math.max(1, T.mL)).toFixed(2), pc(T.k3), pc(T.w3)].join('\t'));
}
