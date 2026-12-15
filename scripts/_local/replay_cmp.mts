/**
 * 真实战报逐场对照（2026-12-01）：按战报阵容 / 开战兵力 / 面板属性复现，跑 N 场，输出各战法场均发动、伤害、治疗。
 * 用法：npx tsx scripts/_local/replay_cmp.mts <battles.json> <我方预设文件> <我方预设名> [场数=300] > out.json
 * battles.json 由 rp_extract.py 生成；我方用核对过的预设（兵种/特性/宝物词条），只套开战兵力。
 * 敌方：兵种/特性抄主流池同名武将；宝物用战报 id；_stats（attr_add/100）存在时反推自由点使面板一致。
 */
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB, HERO_RECORDS } from '../../src/data/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
// 校准缺省见 src/engine/formulas.ts CAL_DEFAULT（伤害×1.1 恢复×1，2026-12-14）
process.env.CITY_BONUS ??= '0';
await (initHeroDB as any)?.();
const [bf, pf, pname, nArg] = process.argv.slice(2);
const N = Number(nArg ?? 300);
const battles = JSON.parse(readFileSync(bf, 'utf8'));
const mine = JSON.parse(readFileSync(pf, 'utf8')).find((p: any) => p.name === pname);
const heroes: any[] = JSON.parse(readFileSync('web/data/heroes.json', 'utf8'));
const H = new Map(heroes.map((h) => [h.id, h]));
const nameToSkill = new Map<string, string>(Object.entries(SKILL_REGISTRY).map(([k, v]: any) => [v.name, k]));
const templ = new Map<string, any>();
for (const p of [...JSON.parse(readFileSync('presets/yejiu-main-pool.json', 'utf8')), ...JSON.parse(readFileSync('web/data/hot_presets.json', 'utf8')).entries])
  for (const s of p.slots ?? []) if (s?.heroId && !templ.has(s.heroId)) templ.set(s.heroId, s);
const POS = ['大营', '中军', '前锋'] as const;
const nm = (sid: string) => (SKILL_REGISTRY as any)[sid]?.name ?? (sid || '普通攻击');
const res: any = {};
for (const [bid, b] of Object.entries<any>(battles)) {
  const mySlots = mine.slots.map((s: any, i: number) => ({ ...s, _t0: b.attack[i]._t0 }));
  const missing: string[] = [];
  const enSlots = b.defend.filter(Boolean).map((r: any, i: number) => {
    const h = H.get(r.heroId);
    const extra = r._skills.filter((n: string) => n !== h?.mainSkillName).map((n: string) => { const id = nameToSkill.get(n); if (!id) missing.push(n); return id; }).filter(Boolean).slice(0, 2);
    const t = templ.get(r.heroId) ?? {};
    const s: any = { heroId: r.heroId, level: r.level, redness: r.redness, extraSkillIds: extra, freePoints: { attack: 0, defense: 0, strategy: 0, speed: 0 },
      secondaryTroop: t.secondaryTroop, secondaryTraits: t.secondaryTraits, chenshou: t.chenshou, _t0: r._t0,
      treasure: r._gear ? { treasureId: r._gear } : t.treasure };
    if (r._stats) { // 反推自由点：面板 = 基础 + attr_add/100（不含城池）
      const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic');
      const tgt = r._stats.map((v: number, k: number) => [h.baseAttack, h.baseDefense, h.baseStrategy, h.baseSpeed][k] + v);
      s.freePoints = { attack: Math.round(tgt[0] - g.attack), defense: Math.round(tgt[1] - g.defense), strategy: Math.round(tgt[2] - g.strategy), speed: Math.round(tgt[3] - g.speed) };
    } else if (t.freePoints) s.freePoints = t.freePoints;
    return s;
  });
  const build = (sl: any[]) => sl.map((s, i) => { const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic'); return { ...g, maxTroops: Math.min(g.maxTroops, s._t0) }; });
  const st: Record<string, any> = {}; const out = { win: 0, draw: 0, lose: 0 }; let rounds = 0; let mySum = 0, enSum = 0; const myLossList: number[] = [];
  const add = (k: string, f: 'cast' | 'dmg' | 'heal', v: number) => { (st[k] ??= { cast: 0, dmg: 0, heal: 0 })[f] += v; };
  for (let seed = 1; seed <= N; seed++) {
    const my = build(mySlots), en = build(enSlots);
    const lab: Record<string, string> = {};
    my.forEach((g: any, i: number) => (lab[g.id] = '攻·' + POS[i] + ' ' + g.name));
    en.forEach((g: any, i: number) => (lab[lab[g.id] ? g.id + '#2' : g.id] = '守·' + POS[i] + ' ' + g.name));
    const L = (id: string) => lab[String(id)] ?? lab[String(id).replace(/#\d+$/, '')] ?? String(id);
    const r: any = runBattle({ myTeam: my, enemyTeam: en, seed: 777000 + seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
    if (process.env.TRACE && seed <= 8) { let rr = 0; for (const e of r.events) { if (e.type === 'round_start') rr = e.round; if (e.type === 'turn_start' || e.type === 'action_start') { if (/荀彧/.test(L(e.unitId))) console.error(bid, 'seed', seed, 'R' + rr, '荀彧行动'); } const nmx = nm(e.skillId); if (new RegExp(process.env.TRACE).test(nmx) && (e.type === 'skill_cast' || typeof e.damage === 'number')) console.error(bid, 'seed', seed, e.round ?? '', e.type, L(e.sourceId ?? e.unitId), nmx, e.skillId, e.damage ?? '', L(e.targetId ?? ''), 'R' + rr); } }
    if (process.env.PERROUND) { let rr = 0; for (const e of r.events) { if (e.type === 'round_start') rr = e.round; if ((e.type === 'damage' || e.type === 'attack_hit' || e.type === 'dot_tick' || e.type === 'split_damage') && typeof e.damage === 'number') { const k = (L(e.sourceId).startsWith('攻') ? 'my' : 'en') + 'R' + rr; (st as any)['__' + k] ??= { cast: 0, dmg: 0, heal: 0 }; (st as any)['__' + k].dmg += e.damage; } } }
    for (const e of r.events) {
      if (e.type === 'skill_cast') add(L(e.unitId) + '|' + nm(e.skillId), 'cast', 1);
      if (e.type === 'attack_hit') add(L(e.sourceId) + '|普通攻击', 'cast', 1);
      if ((e.type === 'damage' || e.type === 'attack_hit' || e.type === 'dot_tick' || e.type === 'split_damage') && typeof e.damage === 'number')
        add(L(e.sourceId) + '|' + (e.type === 'attack_hit' ? '普通攻击' : nm(e.skillId)), 'dmg', e.damage);
      if ((e.type === 'heal' || e.type === 'dot_tick_heal') && typeof (e.amount ?? e.heal) === 'number') add(L(e.sourceId ?? e.unitId) + '|' + nm(e.skillId), 'heal', e.amount ?? e.heal);
    }
    rounds += r.rounds ?? 0; { const m = (r.finalMyTroops as number[]).reduce((a, b) => a + b, 0), e = (r.finalEnemyTroops as number[]).reduce((a, b) => a + b, 0); mySum += m; enSum += e; myLossList.push(my.reduce((a: number, g: any) => a + g.maxTroops, 0) - m); }
    const w = r.result; if (w === 'win') out.win++; else if (w === 'loss') out.lose++; else out.draw++;
  }
  for (const k of Object.keys(st)) for (const f of ['cast', 'dmg', 'heal']) st[k][f] = +(st[k][f] / N).toFixed(1);
  myLossList.sort((a, b) => a - b); const myStart = build(mySlots).reduce((a: number, g: any) => a + g.maxTroops, 0), enStart = build(enSlots).reduce((a: number, g: any) => a + g.maxTroops, 0);
  res[bid] = { troops: { myStart, myEnd: Math.round(mySum / N), enStart, enEnd: Math.round(enSum / N), myLossP10: myLossList[Math.floor(N * 0.1)], myLossP50: myLossList[Math.floor(N * 0.5)], myLossP90: myLossList[Math.floor(N * 0.9)] }, out, rounds: +(rounds / N).toFixed(1), stats: st, missing, enemy: enSlots.map((s: any) => ({ h: s.heroId, sk: s.extraSkillIds, fp: s.freePoints, tr: s.secondaryTroop })) };
}
console.log(JSON.stringify(res));
