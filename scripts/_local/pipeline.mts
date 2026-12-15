/**
 * 配队自动流水线（本地用，2026-12-01）：一条命令跑完「规则过滤 → 分轮淘汰初筛 → 两两组合 → 1500 场确认 + 战损 → 总表」。
 *
 * 用法：npx tsx scripts/_local/pipeline.mts <spec.json>
 * spec 字段：
 *   presets      预设文件（含 14 支主流对手）
 *   base         基准预设名（我方现配置）
 *   slots        可换的位置 [[武将下标 0大营/1中军/2前锋, 战法下标 0/1], ...]
 *   candidates   "own"（用户战法库 scratch own.txt）或战法 id 数组
 *   ownFile      own.txt 路径（candidates = "own" 时）
 *   exclude      其它队在用、不能用的战法名数组
 *   rounds       分轮场数，缺省 [100, 400, 1500]
 *   keep         每轮保留比例，缺省 [0.3, 0.5]（第 1 轮后留 30%，第 2 轮后留 50%）
 *   combineTop   每个位置取前几名做两两组合，缺省 4
 *   confirmTop   最后确认几组（含基准），缺省 8
 *   lossRuns     确认阶段战损每对手场数，缺省 200
 *   extra        额外要一起确认的预设名
 *   out          总表 markdown 输出路径
 * 规则（用户配将思路）：一将一典藏；同队不重复；不用武将自带主战法；久战/知己只带一个；
 *   计险远近要三人攻击距离不同；形兵之极要兵系不同；衡轭只能骑步；众谋不懈要有追击战法；合纵连横要阵营各不同。
 * 缓存：sim-local-runs/pipeline_cache.json，键 = 配置 + 场数 + 引擎指纹（src/web 源码哈希），引擎改动后自动失效。
 */
import { readFileSync, writeFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';
import { join, dirname, resolve } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '../..');
const MAIN = ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流13', '主流14', '主流15', '主流10', '主流11', '主流12'];
const POS = ['大营', '中军', '前锋'] as const;
const BASE_SEED = 777001;

// ───────────────────────── worker 模式 ─────────────────────────
if (process.argv[2] === '--worker') {
  // 校准缺省见 src/engine/formulas.ts CAL_DEFAULT
// 城池设施：四维各 +20（用户 2026-12-01 确认）；CITY_BONUS=0 关掉
process.env.CITY_BONUS ??= '0';
  const { buildGeneralForSlot } = await import('../../web/deputy');
  const { simulateWinRate } = await import('../../web/winRate');
  const { runBattle } = await import('../../src/engine/combat');
  const { initHeroDB } = await import('../../src/data/heroes');
  const { AWAKEN15_OPS } = await import('../../src/data/awakened15');
  await (initHeroDB as any)?.();
  const awakenedSkillIds = Object.keys(AWAKEN15_OPS);
  const team = (slots: any[]) => slots.map((s, i) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter(Boolean);
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  let opps: any[] = [];
  const rl = createInterface({ input: process.stdin });
  for await (const line of rl) {
    const msg = JSON.parse(line);
    if (msg.init) { opps = msg.init; continue; }
    const my = team(msg.slots);
    let v = 0, e = 0, l = 0;
    const per: Record<string, number> = {};
    for (const op of opps) {
      const s: any = simulateWinRate(my, team(op.slots), { runs: msg.runs, baseSeed: BASE_SEED, awakenedSkillIds } as any);
      const pv = s.victory / s.runs, pe = s.edgeDraw / s.runs, pl = s.defeat / s.runs;
      v += pv; e += pe; l += pl; per[op.name.slice(0, 4)] = Math.round(100 * (pv + pe));
    }
    const n = opps.length;
    const out: any = { id: msg.id, win: (100 * (v + e)) / n, kill: (100 * v) / n, lost: (100 * l) / n, per };
    if (msg.lossRuns) {
      const start = sum(my.map((g: any) => g.maxTroops));
      let ml = 0, md = 0, el = 0, games = 0;
      for (const op of opps) {
        const en = team(op.slots); const enStart = sum(en.map((g: any) => g.maxTroops));
        for (let i = 0; i < msg.lossRuns; i++) {
          const swap = i % 2 === 1;
          const r: any = runBattle({ myTeam: structuredClone(swap ? en : my), enemyTeam: structuredClone(swap ? my : en), seed: BASE_SEED + i, maxRounds: 8, awakenedSkillIds } as any);
          const [mT, eT, mD] = swap ? [r.finalEnemyTroops, r.finalMyTroops, r.finalEnemyDead] : [r.finalMyTroops, r.finalEnemyTroops, r.finalMyDead];
          ml += start - sum(mT); md += sum(mD); el += enStart - sum(eT); games++;
        }
      }
      Object.assign(out, { myLoss: ml / games, myDead: md / games, enLoss: el / games, ratio: el / ml, remain: 100 * (1 - ml / games / start) });
    }
    process.stdout.write(JSON.stringify(out) + '\n');
  }
  process.exit(0);
}

// ───────────────────────── 主控 ─────────────────────────
const specPath = resolve(process.argv[2]);
const spec = JSON.parse(readFileSync(specPath, 'utf8'));
const rel = (p: string) => resolve(dirname(specPath), p);
const rounds: number[] = spec.rounds ?? [100, 400, 1500];
const keep: number[] = spec.keep ?? [0.3, 0.5];
const presets: any[] = JSON.parse(readFileSync(rel(spec.presets), 'utf8'));
const opps = MAIN.map((k) => presets.find((p) => p.name.startsWith(k))).filter(Boolean);
const base = structuredClone(presets.find((p) => p.name === spec.base));
if (!base) throw new Error('找不到基准预设：' + spec.base);

const { SKILL_REGISTRY } = await import('../../src/data/skills');
const { AWAKEN15_OPS } = await import('../../src/data/awakened15');
const { buildGeneralForSlot } = await import('../../web/deputy');
const { effectiveTroopLine } = await import('../../src/engine/secondaryTroop');
const { initHeroDB } = await import('../../src/data/heroes');
await (initHeroDB as any)?.();
const R: any = SKILL_REGISTRY;
const DC = new Set(Object.keys(AWAKEN15_OPS));
const heroes: any[] = JSON.parse(readFileSync(join(ROOT, 'web/data/heroes.json'), 'utf8'));
const mains = new Set(heroes.map((h) => h.mainSkillId));
const nameOf = (id: string) => R[id]?.name ?? id;

// 引擎指纹
function hashDir(dir: string, h: ReturnType<typeof createHash>) {
  for (const f of readdirSync(dir).sort()) {
    const p = join(dir, f); const st = statSync(p);
    if (st.isDirectory()) hashDir(p, h); else if (/\.(ts|json)$/.test(f)) h.update(f + readFileSync(p));
  }
}
const eh = createHash('sha1'); hashDir(join(ROOT, 'src'), eh); for (const f of ['web/deputy.ts', 'web/winRate.ts', 'web/heroes.ts', 'web/data/heroes.json']) eh.update(readFileSync(join(ROOT, f)));
// 校准缺省见 src/engine/formulas.ts CAL_DEFAULT（伤害×1.1 恢复×2，2026-12-14）
process.env.CITY_BONUS ??= '0';
const ENGINE = eh.digest('hex').slice(0, 12) + ':' + process.env.CAL_HEAL + ':city' + process.env.CITY_BONUS;
const CACHE_FILE = join(ROOT, '../sim-local-runs/pipeline_cache.json');
const cache: Record<string, any> = existsSync(CACHE_FILE) ? JSON.parse(readFileSync(CACHE_FILE, 'utf8')) : {};
const keyOf = (slots: any[], runs: number, lossRuns = 0) => createHash('sha1').update(JSON.stringify([ENGINE, slots, opps.map((o) => o.name), runs, lossRuns])).digest('hex');

// 候选
let candIds: string[] = [];
if (spec.candidates === 'own') {
  const own = new Set(readFileSync(rel(spec.ownFile), 'utf8').split('\n').map((s) => s.trim()).filter(Boolean));
  const byName = new Map<string, string>();
  for (const [id, s] of Object.entries(R) as any) if (!byName.has(s.name) && !mains.has(id) && !id.startsWith('bj_')) byName.set(s.name, id);
  for (const n of own) if (byName.has(n)) candIds.push(byName.get(n)!);
  if (own.has('桃源问津')) candIds.push('bj_550032'); // 桃源问津只考虑息交
} else candIds = spec.candidates;
const excl = new Set<string>(spec.exclude ?? []);
candIds = [...new Set(candIds)].filter((id) => R[id] && !excl.has(R[id].name) && !mains.has(id));

// 规则过滤
function illegal(slots: any[]): string | null {
  const all = slots.flatMap((s) => s.extraSkillIds);
  if (new Set(all).size !== all.length) return '同队战法重复';
  for (const s of slots) if (s.extraSkillIds.filter((x: string) => DC.has(x)).length > 1) return '一将多典藏';
  if (all.includes('jiuzhan_shumou') && all.includes('zhiji_zhibi')) return '久战与知己冲突';
  const gs: any[] = slots.map((s, i) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
  const distinct = (a: any[]) => new Set(a).size === a.length;
  for (const id of all) {
    const k = R[id];
    if (k?.teamAttackRangeDistinct && !distinct(gs.map((g) => g.attackRange))) return '计险远近：攻击距离不各不相同';
    if (k?.teamTroopDistinct && !distinct(gs.map((g) => effectiveTroopLine(g)))) return '兵系不各不相同';
    if (k?.teamFactionDistinct && !distinct(gs.map((g) => g.faction))) return '阵营不各不相同';
    if (k?.teamTroopFilter && !gs.every((g) => k.teamTroopFilter.includes(effectiveTroopLine(g)))) return '兵种不满足';
    if (id === 'zhongmou_buxie' && !gs.some((g) => (g.pursuitSkillIds ?? []).length > 0)) return '众谋不懈：队里没有追击战法';
  }
  return null;
}

type Cfg = { name: string; slots: any[]; tag?: string };
const label = (changes: string[]) => (changes.length ? changes.join(' + ') : '现配置');
const singles: Cfg[] = [];
const skipped: Record<string, number> = {};
const usedBase = new Set(base.slots.flatMap((s: any) => s.extraSkillIds));
for (const [si, k] of spec.slots) {
  const hn = heroes.find((h) => h.id === base.slots[si].heroId)?.name ?? base.slots[si].heroId;
  for (const id of candIds) {
    if (usedBase.has(id)) continue;
    const slots = structuredClone(base.slots); const old = slots[si].extraSkillIds[k];
    slots[si].extraSkillIds[k] = id;
    const why = illegal(slots);
    if (why) { skipped[why] = (skipped[why] ?? 0) + 1; continue; }
    singles.push({ name: `${hn}：${nameOf(old)}→${nameOf(id)}`, slots, tag: `${si}:${k}` });
  }
}
console.log(`候选 ${candIds.length} 个战法 → 单换 ${singles.length} 种（规则剔除：${JSON.stringify(skipped)}）；引擎 ${ENGINE}`);

// worker 池
const W = Math.max(1, Math.min(Number(process.env.WORKERS ?? 9), 16));
const workers = Array.from({ length: W }, () => {
  const p = spawn(process.execPath, ['--import', 'tsx', fileURLToPath(import.meta.url), '--worker'], { cwd: ROOT, stdio: ['pipe', 'pipe', 'inherit'], env: process.env });
  p.stdin.write(JSON.stringify({ init: opps.map((o) => ({ name: o.name, slots: o.slots })) }) + '\n');
  const rl = createInterface({ input: p.stdout });
  const waiters = new Map<number, (r: any) => void>();
  rl.on('line', (l) => { if (!l.startsWith('{')) return; const r = JSON.parse(l); waiters.get(r.id)?.(r); waiters.delete(r.id); });
  return { p, waiters, busy: false };
});
let seq = 0;
async function evalMany(cfgs: Cfg[], runs: number, lossRuns = 0): Promise<Map<Cfg, any>> {
  const res = new Map<Cfg, any>(); const queue = [...cfgs]; let done = 0;
  const t0 = Date.now();
  await Promise.all(workers.map(async (w) => {
    while (queue.length) {
      const c = queue.shift()!; const key = keyOf(c.slots, runs, lossRuns);
      if (cache[key]) { res.set(c, cache[key]); done++; continue; }
      const id = ++seq;
      const r = await new Promise<any>((ok) => { w.waiters.set(id, ok); w.p.stdin.write(JSON.stringify({ id, slots: c.slots, runs, lossRuns }) + '\n'); });
      cache[key] = r; res.set(c, r); done++;
      if (done % 25 === 0) process.stderr.write(`  ${runs} 场：${done}/${cfgs.length}（${((Date.now() - t0) / 1000).toFixed(0)} 秒）\n`);
    }
  }));
  writeFileSync(CACHE_FILE, JSON.stringify(cache));
  return res;
}
const top = (m: Map<Cfg, any>, n: number) => [...m.entries()].sort((a, b) => b[1].win - a[1].win).slice(0, n).map(([c]) => c);

const baseCfg: Cfg = { name: '现配置', slots: base.slots };
// 第 1 轮
let pool: Cfg[] = [baseCfg, ...singles];
let r1 = await evalMany(pool, rounds[0]);
let survivors = top(r1, Math.max(10, Math.ceil(pool.length * keep[0])));
if (!survivors.includes(baseCfg)) survivors.push(baseCfg);
// 第 2 轮
let r2 = await evalMany(survivors, rounds[1]);
// 组合：每个位置取前 combineTop 名，不同位置两两组合
const byTag = new Map<string, Cfg[]>();
for (const c of top(r2, r2.size)) if (c.tag) { const a = byTag.get(c.tag) ?? []; if (a.length < (spec.combineTop ?? 4) && r2.get(c)!.win > r2.get(baseCfg)!.win - 1) a.push(c); byTag.set(c.tag, a); }
const combos: Cfg[] = [];
const tags = [...byTag.keys()];
for (let i = 0; i < tags.length; i++) for (let j = i + 1; j < tags.length; j++)
  for (const a of byTag.get(tags[i])!) for (const b of byTag.get(tags[j])!) {
    const [si, k] = b.tag!.split(':').map(Number); const slots = structuredClone(a.slots);
    slots[si].extraSkillIds[k] = b.slots[si].extraSkillIds[k];
    if (illegal(slots)) continue;
    combos.push({ name: `${a.name} ＆ ${b.name}`, slots });
  }
const rc = combos.length ? await evalMany(combos, rounds[1]) : new Map();
const merged = new Map([...r2, ...rc]);
const finals = top(merged, spec.confirmTop ?? 8);
if (!finals.includes(baseCfg)) finals.push(baseCfg);
for (const n of spec.extra ?? []) { const p = presets.find((x) => x.name === n); if (p) finals.push({ name: n, slots: p.slots }); }
// 确认 + 战损
const r3 = await evalMany(finals, rounds[2], spec.lossRuns ?? 200);
for (const w of workers) w.p.kill();

// 总表
const rows = [...r3.entries()].sort((a, b) => b[1].win - a[1].win);
const desc = (slots: any[]) => slots.map((s: any) => `${heroes.find((h) => h.id === s.heroId)?.name ?? s.heroId}【${s.extraSkillIds.map(nameOf).join(' ')}】`).join(' / ');
let md = `# ${spec.title ?? spec.base}\n\n引擎 ${ENGINE}；对手 14 支主流队；确认 ${rounds[2]} 场，战损 ${spec.lossRuns ?? 200} 场/对手。\n\n`;
md += `| 改动 | 胜率 | 斩首胜 | 被斩首 | 我方损失 | 交换比 | 战后剩余 |\n|---|---|---|---|---|---|---|\n`;
for (const [c, r] of rows) md += `| ${c.name} | ${r.win.toFixed(1)} | ${r.kill.toFixed(1)} | ${r.lost.toFixed(1)} | ${Math.round(r.myLoss)} | ${r.ratio.toFixed(2)} | ${r.remain.toFixed(1)}% |\n`;
md += `\n**第一名完整配置**：${desc(rows[0][0].slots)}\n`;
md += `\n初筛 ${pool.length} 种（${rounds[0]} 场）→ 复赛 ${survivors.length} 种 + 组合 ${combos.length} 种（${rounds[1]} 场）→ 确认 ${finals.length} 种。规则剔除：${JSON.stringify(skipped)}\n`;
if (spec.out) writeFileSync(rel(spec.out), md);
console.log(md);
