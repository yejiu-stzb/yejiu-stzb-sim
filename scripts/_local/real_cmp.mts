/**
 * 真实战报对照（本地校准用，2026-11-27）
 * 用法：npx tsx scripts/_local/real_cmp.mts <real.json> [场数=400]
 * real.json = 战报会话抽出来的逐场记录（双方武将、等级、红度、战法、attr_add）。
 * 每场真实战报 → 用真实阵容（我方 + 对手）建一对队伍，跑 N 场模拟，和真实结果并排。
 * 已知简化：战法等级（如先驱突击 1 级）按满级；兵种 / 特性 / 宝物 / 谶书按池里同名武将的配置抄，没有就用缺省。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { simulateWinRate } from '../../web/winRate';
import { initHeroDB } from '../../src/data/heroes';
import { runBattle } from '../../src/engine/combat';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
import { freePointBudget } from '../../web/heroes';

await initHeroDB?.();
const [file, runsArg] = process.argv.slice(2);
const runs = Number(runsArg ?? 400);
const real: any[] = JSON.parse(readFileSync(file, 'utf8'));
const heroes: any[] = JSON.parse(readFileSync('web/data/heroes.json', 'utf8'));
const heroIds = new Set(heroes.map((h) => h.id));
const nameToSkill = new Map(Object.entries(SKILL_REGISTRY).map(([k, v]: any) => [v.name, k]));

// 兵种 / 特性 / 宝物模板：主流池 + 内置热门
const templ = new Map<string, any>();
const pools: any[] = [
  ...JSON.parse(readFileSync('presets/yejiu-main-pool.json', 'utf8')),
  ...JSON.parse(readFileSync('web/data/hot_presets.json', 'utf8')).entries,
];
for (const p of pools) for (const s of p.slots ?? []) if (s?.heroId && !templ.has(s.heroId)) templ.set(s.heroId, s);

// MY_TPL=1：我方武将的兵种 / 特性 / 宝物用用户核对过的真实配置，不抄测试对手池（2026-11-28 发现：
// 原来司马炎抄到「艮止」宝物不能普攻、曹操抄到狗刀的重骑兵等）
const myTempl = new Map<string, any>();
if (process.env.MY_TPL === '1') {
  const R = '../sim-local-runs/';
  const pick = (f: string, name: string) => JSON.parse(readFileSync(R + f, 'utf8')).find((p: any) => p.name.startsWith(name));
  for (const p of [pick('realcfg_presets.json', '刘秀队 R1'), pick('realcfg_presets.json', '司马懿队 Q1'),
    pick('caozhang_real_presets.json', '曹彰队 C0'), pick('zhangji_presets.json', '张机队 Z0')])
    for (const s of p?.slots ?? []) if (s?.heroId) myTempl.set(s.heroId, s);
}
// 池里没有模板的武将：按战报兵种码补（何太后 32 = 与司马炎同为禁卫）
if (!templ.has('h37')) templ.set('h37', { secondaryTroop: '禁卫', secondaryTraits: ['守备', '勇毅'] });
const DIMS = ['attack', 'defense', 'strategy', 'speed'] as const;
const OWN = new Set((process.env.OWN ?? '甘宁,刘秀,司马炎').split(','));
// 战报武将 id → 模拟器 id：先试 h<id-100000>（名字要对得上），否则按名字唯一匹配（130703 司马炎、吕蒙 lvmeng、卫瓘 weiguan 等）
const byName = new Map<string, string[]>();
for (const h of heroes) byName.set(h.name, [...(byName.get(h.name) ?? []), h.id]);
const heroNameOf = new Map(heroes.map((h) => [h.id, h.name]));
function simHeroId(gid: string, name: string): string | undefined {
  // 2026-11-28：模拟器里部分武将名带「XP」前缀（h787 XP程昱、h815 XP孟获），id 对得上就算同一人；
  // 13xxxx 是另一套编号（130023 曹操 = h23、130337 貂蝉 = h337、130703 司马炎 = h703）
  for (const off of [100000, 130000]) {
    const guess = `h${Number(gid) - off}`;
    const n = heroNameOf.get(guess);
    if (n === name || n === `XP${name}`) return guess;
  }
  const c = byName.get(name) ?? [];
  return c.length === 1 ? c[0] : undefined;
}
// 战报战法 id 名字表里缺的，按模拟器注释里的官方 id 补
const GAME_SKILL: Record<string, string> = { '200293': 'dingjunshan' };

function slotOf(h: any, attr: string | undefined, unknown: string[], mine = false): any {
  const hid = simHeroId(h.id, h.hero);
  if (!hid || !heroIds.has(hid)) { unknown.push(`武将 ${h.hero}(${h.id})`); return null; }
  const sid = (n: string) => nameToSkill.get(n) ?? GAME_SKILL[n];
  const extra = (h.skills ?? []).slice(1).map(([n]: [string]) => sid(n)).filter(Boolean);
  for (const [n] of (h.skills ?? []).slice(1)) if (!sid(n)) unknown.push(`战法 ${n}`);
  const a = (attr ?? '').split(',').map(Number);
  const main = a.length >= 4 ? DIMS[a.slice(0, 4).indexOf(Math.max(...a.slice(0, 4)))] : 'attack';
  const pts = freePointBudget(hid, h.star ?? 0, h.lv); // 女将每档 15 点
  const t = (mine && myTempl.get(hid)) || templ.get(hid) || {};
  return {
    heroId: hid, extraSkillIds: extra, level: h.lv, redness: h.star ?? 0,
    freePoints: { attack: 0, defense: 0, strategy: 0, speed: 0, [main]: pts },
    ...(t.secondaryTroop ? { secondaryTroop: t.secondaryTroop } : {}),
    ...(t.secondaryTraits ? { secondaryTraits: t.secondaryTraits } : {}),
    ...(t.treasure ? { treasure: t.treasure } : {}),
    ...(t.chenshou ? { chenshou: t.chenshou } : {}),
  };
}

const POS = ['大营', '中军', '前锋'] as const;
const awakenedSkillIds = Object.keys(AWAKEN15_OPS);
const only = process.env.ONLY?.split(',');
const rows: any[] = [];
for (const o of real) {
  // 防守方战法段倒序（战报会话已核对）
  if (o.defend?.length === 3 && !o._fixed) { const r = o.defend.map((h: any) => h.skills); o.defend.forEach((h: any, i: number) => (h.skills = r[2 - i])); o._fixed = true; }
  const [me, en] = o.me_att ? [o.attack, o.defend] : [o.defend, o.attack];
  const [hm, he] = o.me_att ? [o.hp_a, o.hp_d] : [o.hp_d, o.hp_a];
  if (!me || me.length !== 3 || new Set(me.map((h: any) => h.hero)).size !== 3 || ![...OWN].every((n) => me.some((h: any) => h.hero === n))) continue;
  if (hm < 3000 || he < 3000 || !en || en.length !== 3) continue;
  const key = en.map((h: any) => h.hero).join('/');
  if (only && !only.includes(key)) continue;
  const [am, ae] = o.me_att ? [o.attack_attr, o.defend_attr] : [o.defend_attr, o.attack_attr];
  const split = (s: string) => (s ?? '').split(';').filter(Boolean);
  // attr_add 与武将顺序一致（不倒序：我方守城时 21956/8085/4444 正对 甘宁/刘秀/司马炎）
  const amL = split(am);
  const aeL = split(ae);
  const unknown: string[] = [];
  const mySlots = me.map((h: any, i: number) => slotOf(h, amL[i], unknown, true));
  const enSlots = en.map((h: any, i: number) => slotOf(h, aeL[i], unknown));
  // EN_BARE=1：敌方不抄主流池的宝物 / 谶书（池里是满配，真实对手多半没那么好）；EN_BARE=all 连兵种特性也去掉
  // SKIP_UNK=1：有武将模拟器里没有（程昱、守城精兵等）的场次跳过，不然对手少一人、结果没法比
  if (process.env.SKIP_UNK === '1' && unknown.some((u) => u.startsWith('武将'))) continue;
  if (process.env.EN_BARE) for (const s of enSlots) if (s) { delete s.treasure; delete s.chenshou; if (process.env.EN_BARE === 'all') { delete s.secondaryTroop; delete s.secondaryTraits; } }
  if (process.env.DUMP && (globalThis as any).__pick === undefined) (globalThis as any).__pick = 0;
  if (process.env.DUMP && (globalThis as any).__pick++ !== Number(process.env.PICK ?? 0)) continue;
  if (process.env.DUMP) { mySlots.forEach((s: any, i: number) => s && (s._t0 = me[i].t0)); enSlots.forEach((s: any, i: number) => s && (s._t0 = en[i].t0));
  }
  if (process.env.DUMP) { writeFileSync(process.env.DUMP, JSON.stringify([{ name: '我', slots: mySlots }, { name: '敌', slots: enSlots }], null, 1)); console.log('已导出 ' + process.env.DUMP); process.exit(0); }
  // 按真实开战兵力（attack_all_hero_info 第 3 段）设初始兵力；FULL=1 时按满编（对照用）
  // ATTR=1：四维直接用战报 attr_add（÷100，武/统/智/速），不再按"主属性全加"猜加点（2026-11-28 校准）
  const build = (ss: any[], hs: any[], attrs: string[] = []) => ss.map((s, i) => {
    if (!s) return null;
    const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic');
    const a = (attrs[i] ?? '').split(',').map(Number);
    if (process.env.ATTR === '1' && a.length >= 4 && a.slice(0, 4).every((x) => x > 0))
      [g.attack, g.defense, g.strategy, g.speed] = a.slice(0, 4).map((x) => x / 100);
    const t0 = hs[i]?.t0;
    return process.env.FULL !== '1' && t0 && t0 > 0 ? { ...g, maxTroops: Math.min(g.maxTroops, t0) } : g;
  }).filter(Boolean) as any[];
  const st = simulateWinRate(build(mySlots, me, amL), build(enSlots, en, aeL), { runs, baseSeed: 777001, awakenedSkillIds } as any);
  const res = { 0: o.me_att ? '负' : '胜', 1: o.me_att ? '胜' : '负', 2: o.me_att ? '胜' : '负', 6: '平' }[o.result as 0 | 1 | 2 | 6] ?? String(o.result);
  const p = (n: number) => ((100 * n) / st.runs).toFixed(0).padStart(3);
  const desc = (t: any[]) => t.map((h) => `${h.hero}${h.lv}/${h.star}红【${(h.skills ?? []).slice(1).map((x: any) => x[0]).join('+')}】`).join(' ');
  // 兵力损失对照：真实 = 开战 − 战后；模拟 = 同样口径（不换边，N/2 场）
  const myT = build(mySlots, me, amL), enT = build(enSlots, en, aeL);
  let lm = 0, le = 0; const M = Math.max(50, Math.floor(runs / 2));
  for (let sd = 1; sd <= M; sd++) {
    const r: any = runBattle({ myTeam: structuredClone(myT), enemyTeam: structuredClone(enT), seed: 9000 + sd, maxRounds: 8, awakenedSkillIds } as any);
    lm += myT.reduce((a: number, g: any) => a + g.maxTroops, 0) - r.finalMyTroops.reduce((a: number, b: number) => a + b, 0);
    le += enT.reduce((a: number, g: any) => a + g.maxTroops, 0) - r.finalEnemyTroops.reduce((a: number, b: number) => a + b, 0);
  }
  const realLm = me.reduce((a: number, h: any) => a + (h.t0 - h.t1), 0), realLe = en.reduce((a: number, h: any) => a + (h.t0 - h.t1), 0);
  rows.push({ key, res, att: o.me_att, realLm, realLe, simLm: lm / M, simLe: le / M });
  const tt = (t: any[]) => t.map((h) => `${h.t0}→${h.t1}`).join(' ');
  console.log(`\n${key}  真实：${res}（${o.me_att ? '我攻' : '我守'}；开战→战后兵力 我 ${tt(me)} ｜ 敌 ${tt(en)}）`);
  console.log(`  我 ${desc(me)}`);
  console.log(`  敌 ${desc(en)}`);
  console.log(`  模拟 ${st.runs} 场：斩首胜${p(st.victory)}%  优势平${p(st.edgeDraw)}%  劣势平${p(st.deficitDraw)}%  被斩首${p(st.defeat)}%  场均阵亡 我${Math.round(st.meanMyDead)} 敌${Math.round(st.meanEnemyDead)}${unknown.length ? '  ⚠ 未识别：' + [...new Set(unknown)].join('、') : ''}`);
}
console.log(`\n共 ${rows.length} 场`);
console.log('\n兵力损失（真实 vs 模拟均值）');
for (const r of rows) console.log(`  ${r.key.padEnd(10)} ${r.res} ${r.att ? '我攻' : '我守'}  我方损失 真${r.realLm} 模${Math.round(r.simLm)}（×${(r.simLm / Math.max(1, r.realLm)).toFixed(2)}）  敌方损失 真${r.realLe} 模${Math.round(r.simLe)}（×${(r.simLe / Math.max(1, r.realLe)).toFixed(2)}）`);
const agg = (f: (r: any) => boolean) => { const rs = rows.filter(f); const s = (k: string) => rs.reduce((a, r) => a + r[k], 0); return `${rs.length} 场：攻方损失 模/真 = ${(s(rs[0]?.att ? 'simLm' : 'simLe') / Math.max(1, s(rs[0]?.att ? 'realLm' : 'realLe'))).toFixed(2)}，守方损失 模/真 = ${(s(rs[0]?.att ? 'simLe' : 'simLm') / Math.max(1, s(rs[0]?.att ? 'realLe' : 'realLm'))).toFixed(2)}`; };
console.log('我攻 ' + agg((r) => r.att));
console.log('我守 ' + agg((r) => !r.att));
