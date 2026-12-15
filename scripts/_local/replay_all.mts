/** 全部详细战报复现（2026-12-02）：双方都按战报阵容/等级/兵力/面板(_stats)/宝物建，兵种特性抄主流池同名武将。
 * 输出每场每个(攻守,位置,战法)：前 3 回合命中次数与伤害、全场发动次数；供 py 与真实逐下伤害对照。
 * 用法：npx tsx scripts/_local/replay_all.mts <battles.json> [N=60] > out.json */
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
process.env.CITY_BONUS ??= '0';
await (initHeroDB as any)?.();
const [bf, nArg] = process.argv.slice(2); const HITS = process.env.HITS ? new RegExp(process.env.HITS) : null; const N = Number(nArg ?? 60);
const battles = JSON.parse(readFileSync(bf, 'utf8'));
const heroes: any[] = JSON.parse(readFileSync('web/data/heroes.json', 'utf8')); const H = new Map(heroes.map((h) => [h.id, h]));
// 靖边按用户实际词条覆盖：JB_RATE=增伤 JB_TRIG=发动率
if (process.env.JB_RATE) (SKILL_REGISTRY as any).bj_550008.output[1].status.rate = Number(process.env.JB_RATE);
if (process.env.JB_TRIG) (SKILL_REGISTRY as any).bj_550008.triggerRate = Number(process.env.JB_TRIG);
const nameToSkill = new Map<string, string>(Object.entries(SKILL_REGISTRY).map(([k, v]: any) => [v.name, k]));
const templ = new Map<string, any>();
for (const p of [...JSON.parse(readFileSync('presets/yejiu-main-pool.json', 'utf8')), ...JSON.parse(readFileSync('web/data/hot_presets.json', 'utf8')).entries]) for (const s of p.slots ?? []) if (s?.heroId && !templ.has(s.heroId)) templ.set(s.heroId, s);
const POS = ['大营', '中军', '前锋'] as const;
const nm = (sid: string) => (SKILL_REGISTRY as any)[sid]?.name ?? (sid || '普通攻击');
const res: any = {};
const mk = (list: any[], missing: string[]) => list.map((r: any, i: number) => {
  if (!r) return null; const h = H.get(r.heroId); if (!h) { missing.push(r.heroId); return null; }
  const extra = r._skills.filter((n: string) => n !== h.mainSkillName).map((n: string) => { const id = (SKILL_REGISTRY as any)[n] ? n : nameToSkill.get(n); if (!id) missing.push(n); return id; }).filter(Boolean).slice(0, 2);
  const t = templ.get(r.heroId) ?? {};
  const s: any = { heroId: r.heroId, level: r.level, redness: r.redness, extraSkillIds: extra, freePoints: { attack: 0, defense: 0, strategy: 0, speed: 0 }, secondaryTroop: r._troop ?? t.secondaryTroop, secondaryTraits: r._traits ?? t.secondaryTraits, chenshou: t.chenshou, _t0: r._t0, treasure: r._gear ? { treasureId: r._gear } : t.treasure };
  if (r._stats) { const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic'); const tgt = r._stats.map((v: number, k: number) => [h.baseAttack, h.baseDefense, h.baseStrategy, h.baseSpeed][k] + v);
    s.freePoints = { attack: Math.round(tgt[0] - g.attack), defense: Math.round(tgt[1] - g.defense), strategy: Math.round(tgt[2] - g.strategy), speed: Math.round(tgt[3] - g.speed) }; }
  else if (t.freePoints) s.freePoints = t.freePoints;
  return s; });
for (const [bid, b] of Object.entries<any>(battles)) {
  const missing: string[] = [];
  const A = mk(b.attack, missing), D = mk(b.defend, missing);
  if (A.some((x) => !x && false)) {}
  const build = (sl: any[]) => sl.map((s, i) => s && { ...(buildGeneralForSlot(s, POS[i], 120, 'classic') as any), _i: i }).filter(Boolean).map((g: any) => ({ ...g, maxTroops: Math.min(g.maxTroops, (sl[g._i])._t0) }));
  if (A.filter(Boolean).length === 0 || D.filter(Boolean).length === 0) { res[bid] = { skip: missing }; continue; }
  const st: Record<string, any> = {}; const out = { win: 0, draw: 0, lose: 0 }; let rounds = 0;
  const add = (k: string, f: string, v: number) => { const o = (st[k] ??= { hit3: 0, dmg3: 0, cast: 0, dmg: 0 }); o[f] = (o[f] ?? 0) + v; };
  for (let seed = 1; seed <= N; seed++) {
    const my = build(A), en = build(D); const lab: Record<string, string> = {};
    my.forEach((g: any) => (lab[g.id] = '攻|' + g._i));
    en.forEach((g: any) => (lab[lab[g.id] ? g.id + '#2' : g.id] = '守|' + g._i));
    const L = (id: string) => lab[String(id)] ?? lab[String(id).replace(/#\d+$/, '')] ?? String(id);
    const r: any = runBattle({ myTeam: my, enemyTeam: en, seed: 990000 + seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
    let rr = 0;
    for (const e of r.events) {
      if (e.type === 'round_start') rr = e.round;
      if (e.type === 'skill_cast') add(L(e.unitId) + '|' + nm(e.skillId), 'cast', 1);
      if ((e.type === 'damage' || e.type === 'dot_tick' || e.type === 'split_damage') && typeof e.damage === 'number') {
        const k0 = L(e.sourceId) + '|' + nm(e.skillId); const k = process.env.SUBSKILL && (e.subSkill || e.type === 'dot_tick') ? k0 + '#' + (e.type === 'dot_tick' ? 'dot' : e.subSkill) + (process.env.SUBSKILL === '2' ? '@' + L(e.targetId) : '') : k0; add(k, 'dmg', e.damage); if (rr >= 1 && rr <= 3) { add(k, 'hit3', 1); add(k, 'dmg3', e.damage); }
        // HITS=正则：第 1–4 回合逐下拆「净增减 / 底数」，口径同战报 hc/hd（Σ造成+Σ受到−Σ减伤）
        if (HITS && rr >= 1 && rr <= 4 && HITS.test(nm(e.skillId))) { const m = e.mods ?? e.modifiers; if (m) { const net = (m.caused ?? []).reduce((a: number, x: any) => a + x.rate, 0) + (m.taken ?? []).reduce((a: number, x: any) => a + x.rate, 0) - (m.reduce ?? []).reduce((a: number, x: any) => a + x.rate, 0);
          add(k, 'hn', 1); add(k, 'hd', e.damage); if (e.damageRate) add(k, 'hrate', e.damageRate); add(k, 'hnet', net * 100); add(k, 'hbase', e.damage / Math.max(0.1, 1 + net)); if (1 + net <= 0.11) { add(k, 'hclamp', 1); for (const part of ['caused', 'taken', 'reduce']) for (const x of m[part] ?? []) if (Math.abs(x.rate) >= 1) add(k, 'c:' + x.skillName, 1); } else { add(k, 'hun', 1); add(k, 'hunMult', 1 + net); add(k, 'hunD', e.damage); for (const part of ['caused', 'taken', 'reduce']) for (const x of m[part] ?? []) add(k, 'u:' + part + ':' + x.skillName, (part === 'reduce' ? -1 : 1) * x.rate * 100); }
          for (const part of ['caused', 'taken', 'reduce']) for (const x of m[part] ?? []) add(k, 'm:' + part + ':' + x.skillName, (part === 'reduce' ? -1 : 1) * x.rate * 100); } } }
    }
    rounds += r.rounds ?? 0; if (r.result === 'win') out.win++; else if (r.result === 'loss') out.lose++; else out.draw++;
  }
  for (const k of Object.keys(st)) for (const f of Object.keys(st[k])) st[k][f] = +(st[k][f] / N).toFixed(2);
  res[bid] = { out, rounds: +(rounds / N).toFixed(2), stats: st, missing, main: [...A, ...D].map((s: any) => s && H.get(s.heroId)?.mainSkillName) };
}
console.log(JSON.stringify(res));
