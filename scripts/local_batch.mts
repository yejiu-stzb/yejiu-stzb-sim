/**
 * 本地批量胜率（与网页「统计胜率」同口径：buildGeneralForSlot + simulateWinRate，种子正反各一场）
 * 用法：npx tsx scripts/local_batch.mts <presets.json> "<我方预设名>[,<我方预设名>...]" [场数=600] [基础种子=20260922]
 * 预设 JSON = [{ name, slots:[大营, 中军, 前锋] }]；对手 = 名字以「测敌NN」开头的预设。
 */
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../web/deputy';
import { simulateWinRate } from '../web/winRate';
import { initHeroDB } from '../src/data/heroes';

const [file, names, runsArg, seedArg] = process.argv.slice(2);
if (!file || !names) {
  console.error('用法：npx tsx scripts/local_batch.mts <presets.json> "<我方预设名,...>" [场数] [基础种子]');
  process.exit(1);
}
const runs = Number(runsArg ?? 600);
// 真实战报校准（2026-11-28）：缺省恢复倍率 ×2（CAL_HEAL=1 关掉，回到未校准口径）
// 校准缺省见 src/engine/formulas.ts CAL_DEFAULT（伤害×1.1 恢复×1，2026-12-14）
// 城池设施四维 +20 已由引擎 facility.ts 给双方加上；这里再设 20 会加两遍（2026-12-07 用详细战报核对）
process.env.CITY_BONUS ??= '0';
console.log(`校准：恢复倍率 ×${process.env.CAL_HEAL}${process.env.CAL_DMG ? `，伤害倍率 ×${process.env.CAL_DMG}` : ''}`);
// 觉醒 15 级：缺省 = 双方全部典藏 15 级（用户 2026-11-09 口径）；AWAKEN=none 按 10 级；也可给逗号分隔的战法 id
import { AWAKEN15_OPS } from '../src/data/awakened15';
const awakenEnv = process.env.AWAKEN ?? 'all';
const awakenedSkillIds = awakenEnv === 'all' ? Object.keys(AWAKEN15_OPS) : awakenEnv === 'none' ? undefined : awakenEnv.split(',');
if (awakenedSkillIds) console.log('觉醒 15 级：' + awakenedSkillIds.join(','));
const baseSeed = Number(seedArg ?? 20260922);
await initHeroDB?.();

type Preset = { name: string; slots: any[] };
// 敏感性实验（2026-11-26）：SHIMIAN_RATE / SHIMIAN_DUR 覆盖十面埋伏「造成伤害大幅降低」的数值与持续
import { SKILL_REGISTRY } from '../src/data/skills';
if (process.env.SHIMIAN_RATE || process.env.SHIMIAN_DUR) {
  const st = (SKILL_REGISTRY.shimian_maifu as any).output[1].status;
  if (process.env.SHIMIAN_RATE) st.rate = -Number(process.env.SHIMIAN_RATE);
  if (process.env.SHIMIAN_DUR) st.duration = Number(process.env.SHIMIAN_DUR);
  console.log(`十面埋伏覆盖：rate=${st.rate} duration=${st.duration}`);
}
// 消融（2026-11-26）：SHIJI_OFF=boost,reduce,insight → 关掉始计对应效果（boost=大营增伤，reduce=敌兵力最高者减伤，insight=自身洞察）
if (process.env.SHIJI_OFF) {
  const off = process.env.SHIJI_OFF.split(','); const sk: any = SKILL_REGISTRY.shiji;
  sk.onActSegments[0].output = sk.onActSegments[0].output.filter((o: any) =>
    !(off.includes('boost') && o.targetSide === 'ally') && !(off.includes('reduce') && o.targetSide === 'enemy'));
  if (off.includes('insight')) delete sk.onHurt;
  console.log('始计消融：关掉 ' + off.join(','));
}
// 战法等级敏感性（2026-11-27）：SKILL_SET="战法id:路径=值,…" 直接改战法数值（路径用点分，数组下标写数字），
// 配合 AWAKEN=<除该战法外的列表> 模拟「这张典藏没觉醒 / 只有 8 级」。
if (process.env.SKILL_SET) {
  for (const item of process.env.SKILL_SET.split(',')) {
    const [lhs, val] = item.split('=');
    const [sid, path] = lhs.split(':');
    const keys = path.split('.');
    let o: any = (SKILL_REGISTRY as any)[sid];
    for (const k of keys.slice(0, -1)) o = o[k];
    o[keys[keys.length - 1]] = Number(val);
    console.log(`战法数值覆盖：${sid}.${path} = ${val}`);
  }
}
const presets: Preset[] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
// 等级敏感性（2026-11-27）：LV_MY / LV_EN = 把我方 / 对手武将改到该等级，每多 10 级给主加点维 +10 自由属性点
const relevel = (s: any, lv?: number) => {
  if (!s || !lv || !s.level || s.level === lv) return s;
  const fp = { ...(s.freePoints ?? {}) };
  const keys = ['attack', 'defense', 'strategy', 'speed'];
  const main = keys.reduce((a, k) => ((fp[k] ?? 0) > (fp[a] ?? 0) ? k : a), 'attack');
  fp[main] = (fp[main] ?? 0) + Math.round((lv - s.level) / 10) * 10;
  return { ...s, level: lv, freePoints: fp };
};
const team = (p: Preset, lv?: number) =>
  p.slots.map((s, i) => buildGeneralForSlot(relevel(s, lv), POS[i], 120, 'classic')).filter((g): g is NonNullable<typeof g> => g !== null);
const LV_MY = process.env.LV_MY ? Number(process.env.LV_MY) : undefined;
const LV_EN = process.env.LV_EN ? Number(process.env.LV_EN) : undefined;
if (LV_MY || LV_EN) console.log(`等级覆盖：我方 ${LV_MY ?? '原值'} / 对手 ${LV_EN ?? '原值'}`);

// 对手池：POOL=main（缺省，用户 2026-11-09 口径的主流队伍，等权）/ POOL=old（旧 13 队 + 旧权重）
const MAIN = ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流13', '主流14', '主流15', '主流10', '主流11', '主流12'];  // 2026-11-26 用户：去杜预法刀，加文鸯普攻/黄盖法刀/张飞流氓
const poolMode = process.env.POOL ?? 'main';
const MAINX = process.env.POOL_KEYS ? process.env.POOL_KEYS.split(',') : MAIN;
const enemies = poolMode === 'old'
  ? presets.filter((p) => /^测敌\d\d/.test(p.name)).sort((a, b) => a.name.localeCompare(b.name))
  : MAINX.map((k) => presets.find((p) => p.name.startsWith(k))!).filter(Boolean);
// 基准权重（测敌12/13 不计权）
const OLD_W: Record<string, number> = { '02': 22, '03': 13, '10': 10, '01': 10, '06': 9, '04': 8, '08': 7, '05': 6, '07': 6, '11': 6, '09': 3 };
// 规则：一个武将最多带一个典藏战法（用户 2026-11-23 指出）。我方违规 → 跳过；对手违规 → 警告
const DIANCANG = new Set(Object.keys(AWAKEN15_OPS));
const illegal = (p: Preset) =>
  p.slots.map((s, i) => ({ pos: POS[i], n: (s?.extraSkillIds ?? []).filter((x: string) => DIANCANG.has(x)).length }))
    .filter((x) => x.n > 1).map((x) => `${x.pos}带了${x.n}个典藏`);
for (const e of enemies) { const bad = illegal(e); if (bad.length) console.warn(`⚠ 对手 ${e.name}：${bad.join('、')}`); }
const weight = (code: string) => (poolMode === 'old' ? OLD_W[code.slice(2)] ?? 0 : 1);

for (const name of names.split(',')) {
  const me = presets.find((p) => p.name === name);
  if (!me) { console.error('找不到预设：' + name); continue; }
  const bad = illegal(me);
  if (bad.length && process.env.ALLOW_MULTI_DC !== '1') { console.error(`跳过（违反一将一典藏）：${name}：${bad.join('、')}`); continue; }
  const my = team(me, LV_MY);
  let wsum = 0, wv = 0, we = 0, wl = 0;
  const t0 = Date.now();
  const rows: string[] = [];
  for (const e of enemies) {
    const s = simulateWinRate(my, team(e, LV_EN), { runs, baseSeed, awakenedSkillIds });
    const code = e.name.slice(0, 4);
    const v = (100 * s.victory) / s.runs, ed = (100 * s.edgeDraw) / s.runs, l = (100 * s.defeat) / s.runs;
    rows.push(`${e.name}\t网页 ${(v + ed).toFixed(0)}（${v.toFixed(0)}＋${ed.toFixed(0)}）｜被斩首 ${l.toFixed(0)}`);
    const w = weight(code);
    wsum += w; wv += w * v; we += w * ed; wl += w * l;
  }
  console.log(`\n== ${name}  （每队 ${runs} 场，${((Date.now() - t0) / 1000).toFixed(1)} 秒）`);
  console.log(`加权\t网页 ${((wv + we) / wsum).toFixed(1)}（${(wv / wsum).toFixed(1)}＋${(we / wsum).toFixed(1)}）｜被斩首 ${(wl / wsum).toFixed(1)}`);
  for (const r of rows) console.log(r);
}
