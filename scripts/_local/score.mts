/** 收益分（2026-12-02 用户口径「最大化收益：武勋、接队、穿透都要考虑」）
 * 每支主流队 N 场（正反换边），逐场记：结果、敌损失%、我损失%。
 * 收益分(0–100) = 35×杀伤率 + 25×我方剩余 + 25×斩首胜率 + 15×(1−被斩首率)
 *   杀伤率 = 敌损失/敌开战兵力（≈ 武勋）；我方剩余 = 接队 + 少补兵；斩首胜 = 穿透（打回城、能连推）；
 *   被斩首另扣 = 回城重征的时间成本。损失 = 开战 − 战后（伤兵算损失）。
 * 用法：npx tsx scripts/_local/score.mts <presets.json> <名字文件> [N=200] [detail]
 * 输出 TSV：名字 收益分 斩首胜 优势平 劣势平 被斩首 网页胜率 杀伤率 我剩余 交换比 回合 最差3个对手 */
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
process.env.CAL_HEAL ??= '2'; process.env.CITY_BONUS ??= '20';
await (initHeroDB as any)?.();
const [file, namesFile, nArg, detail] = process.argv.slice(2); const N = Number(nArg ?? 200);
const presets: any[] = JSON.parse(readFileSync(file, 'utf8'));
const names = readFileSync(namesFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const MAIN = ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流13', '主流14', '主流15', '主流10', '主流11', '主流12'];
const opps = MAIN.map((k) => presets.find((p) => p.name.startsWith(k))).filter(Boolean);
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter(Boolean);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const short = (p: any) => team(p).map((g: any) => g.name).join('/');
const W = { kill: 35, keep: 25, win: 25, safe: 15 };
const f1 = (x: number) => x.toFixed(1);
console.log(['名字', '收益分', '斩首胜%', '优势平%', '劣势平%', '被斩首%', '网页胜率%', '杀伤率%', '我剩余%', '交换比', '回合', '最差对手(收益分)'].join('\t'));
for (const n of names) {
  const p = presets.find((x) => x.name === n); if (!p) { console.log('找不到\t' + n); continue; }
  const my0 = team(p); const myStart = sum(my0.map((g: any) => g.maxTroops));
  const per: any[] = []; let T = { w: 0, da: 0, dd: 0, l: 0, kill: 0, keep: 0, eL: 0, mL: 0, r: 0 };
  for (const op of opps) {
    const en0 = team(op); const enStart = sum(en0.map((g: any) => g.maxTroops));
    const t = { w: 0, da: 0, dd: 0, l: 0, kill: 0, keep: 0, eL: 0, mL: 0, r: 0 };
    for (let i = 0; i < N; i++) {
      const swap = i % 2 === 1;
      const r: any = runBattle({ myTeam: structuredClone(swap ? en0 : my0), enemyTeam: structuredClone(swap ? my0 : en0), seed: 777001 + i, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
      const [mT, eT] = swap ? [r.finalEnemyTroops, r.finalMyTroops] : [r.finalMyTroops, r.finalEnemyTroops];
      const res = swap ? (r.result === 'win' ? 'loss' : r.result === 'loss' ? 'win' : 'draw') : r.result;
      const m = sum(mT) / myStart, e = sum(eT) / enStart;
      t.kill += 1 - e; t.keep += m; t.eL += enStart - sum(eT); t.mL += myStart - sum(mT); t.r += r.rounds ?? 0;
      if (res === 'win') t.w++; else if (res === 'loss') t.l++; else if (m > e) t.da++; else t.dd++;
    }
    const score = (W.kill * t.kill + W.keep * t.keep + W.win * t.w + W.safe * (N - t.l)) / N;
    per.push({ op: short(op), score, ...t });
    for (const k of Object.keys(T) as (keyof typeof T)[]) T[k] += t[k];
  }
  const M = N * opps.length; const pc = (x: number) => f1((100 * x) / M);
  const score = (W.kill * T.kill + W.keep * T.keep + W.win * T.w + W.safe * (M - T.l)) / M;
  const worst = [...per].sort((a, b) => a.score - b.score).slice(0, 3).map((x) => `${x.op}(${x.score.toFixed(0)})`).join(' ');
  console.log([n, f1(score), pc(T.w), pc(T.da), pc(T.dd), pc(T.l), pc(T.w + T.da), pc(T.kill), pc(T.keep), (T.eL / Math.max(1, T.mL)).toFixed(2), (T.r / M).toFixed(1), worst].join('\t'));
  if (detail) for (const x of per) console.log(['  ' + x.op, f1(x.score), ...[x.w, x.da, x.dd, x.l, x.w + x.da, x.kill, x.keep].map((v: number) => f1((100 * v) / N)), (x.eL / Math.max(1, x.mL)).toFixed(2), (x.r / N).toFixed(1)].join('\t'));
}
