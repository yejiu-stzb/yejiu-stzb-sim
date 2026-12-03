/** 按对手拆分（2026-12-01）：每支主流队 N 场（正反换边），斩首胜 / 优势平 / 其他平 / 负，敌方剩余兵力%。
 * 用法：npx tsx scripts/_local/per_opp.mts <presets.json> <名字文件> [N=200] */
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
process.env.CAL_HEAL ??= '2'; process.env.CITY_BONUS ??= '20';
await (initHeroDB as any)?.();
const [file, namesFile, nArg] = process.argv.slice(2); const N = Number(nArg ?? 200);
const presets: any[] = JSON.parse(readFileSync(file, 'utf8'));
const names = readFileSync(namesFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const MAIN = ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流13', '主流14', '主流15', '主流10', '主流11', '主流12'];
const opps = MAIN.map((k) => presets.find((p) => p.name.startsWith(k))).filter(Boolean);
const POS = ['大营', '中军', '前锋'] as const;
const TROOPS = Number(process.env.TROOPS ?? 0); // 本地 2026-12-02：TROOPS=10000 把双方每人兵力封顶，测低兵力局
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter(Boolean).map((g: any) => (TROOPS ? { ...g, maxTroops: Math.min(g.maxTroops, TROOPS) } : g));
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
const short = (p: any) => team(p).map((g: any) => g.name).join('/');
for (const n of names) {
  const p = presets.find((x) => x.name === n); if (!p) { console.log('找不到', n); continue; }
  console.log(`\n## ${n}\n对手\t斩首胜%\t优势平%\t劣势平%\t负%\t敌剩余%\t我剩余%`);
  const my0 = team(p); const myStart = sum(my0.map((g: any) => g.maxTroops));
  for (const op of opps) {
    const en0 = team(op); const enStart = sum(en0.map((g: any) => g.maxTroops));
    let w = 0, da = 0, dd = 0, l = 0, er = 0, mr = 0;
    for (let i = 0; i < N; i++) {
      const swap = i % 2 === 1;
      const r: any = runBattle({ myTeam: structuredClone(swap ? en0 : my0), enemyTeam: structuredClone(swap ? my0 : en0), seed: 777001 + i, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
      const [mT, eT] = swap ? [r.finalEnemyTroops, r.finalMyTroops] : [r.finalMyTroops, r.finalEnemyTroops];
      const res = swap ? (r.result === 'win' ? 'loss' : r.result === 'loss' ? 'win' : 'draw') : r.result;
      const m = sum(mT) / myStart, e = sum(eT) / enStart; er += e; mr += m;
      if (res === 'win') w++; else if (res === 'loss') l++; else if (m > e) da++; else dd++;
    }
    const f = (x: number) => (100 * x / N).toFixed(0);
    console.log(`${short(op)}\t${f(w)}\t${f(da)}\t${f(dd)}\t${f(l)}\t${f(er)}\t${f(mr)}`);
  }
}
