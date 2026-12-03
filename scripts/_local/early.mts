/** 前几回合稳定性（2026-12-02）：每回合我方承伤%、累计阵亡、指定战法每回合发动次数。
 * 用法：npx tsx scripts/_local/early.mts <presets.json> <名字文件> [N=200] [战法名,逗号] */
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
process.env.CAL_HEAL ??= '2'; process.env.CITY_BONUS ??= '20';
await (initHeroDB as any)?.();
const [file, namesFile, nArg, skArg] = process.argv.slice(2); const N = Number(nArg ?? 200); const SK = (skArg ?? '十面埋伏').split(',');
const presets: any[] = JSON.parse(readFileSync(file, 'utf8'));
const names = readFileSync(namesFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const MAIN = ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流13', '主流14', '主流15', '主流10', '主流11', '主流12'];
const opps = MAIN.map((k) => presets.find((p) => p.name.startsWith(k))).filter(Boolean);
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter(Boolean);
const R = 4;
for (const n of names) {
  const p = presets.find((x) => x.name === n); const my0 = team(p); const start = my0.reduce((a: number, g: any) => a + g.maxTroops, 0);
  const eAny = Array(R + 1).fill(0), eDy = Array(R + 1).fill(0), qx = Array(R + 1).fill(0), qxd = Array(R + 1).fill(0), left = Array(R + 1).fill(0), dyDead = Array(R + 1).fill(0), anyDead = Array(R + 1).fill(0), endEarly = Array(R + 1).fill(0);
  const cast: Record<string, number[]> = Object.fromEntries(SK.map((s) => [s, Array(R + 1).fill(0)])); const hitT: Record<string, number[]> = Object.fromEntries(SK.map((s) => [s, [0, 0]]));
  let M = 0;
  for (const op of opps) { const en0 = team(op); const enIds = new Set(en0.map((g: any) => String(g.id)));
    for (let i = 0; i < N; i++) { const swap = i % 2 === 1; M++;
      const r: any = runBattle({ myTeam: structuredClone(swap ? en0 : my0), enemyTeam: structuredClone(swap ? my0 : en0), seed: 777001 + i, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
      const ids = new Set(my0.map((g: any) => (swap && enIds.has(String(g.id)) ? g.id + '#2' : String(g.id))));
      let rd = 0; let lastLeft = 1, lastDy = 0, lastAny = 0, lEA = 0, lED = 0; const seenR = new Set<number>();
      for (const e of r.events) {
        if (e.type === 'round_start') rd = e.round;
        if (e.type === 'round_end' && e.round <= R) { const tr = swap ? e.enemyTroops : e.myTroops; lastLeft = tr.reduce((x: number, y: number) => x + y, 0) / start; lastDy = tr[0] <= 0 ? 1 : 0; lastAny = tr.some((x: number) => x <= 0) ? 1 : 0; const et = swap ? e.myTroops : e.enemyTroops; lEA = et.some((x: number) => x <= 0) ? 1 : 0; lED = et[0] <= 0 ? 1 : 0; eAny[e.round] += lEA; eDy[e.round] += lED; left[e.round] += lastLeft; dyDead[e.round] += lastDy; anyDead[e.round] += lastAny; seenR.add(e.round); }
        if (rd >= 1 && rd <= R && e.type === 'damage' && e.skillName === '其徐如林' && ids.has(String(e.sourceId))) { qx[rd]++; qxd[rd] += e.damage; }
        if (rd >= 1 && rd <= R && e.type === 'skill_cast' && SK.includes(e.skillName) && ids.has(String(e.unitId)) && !e.recastBy) cast[e.skillName][rd]++;
      }
      // 战斗提前结束：后续回合沿用最后状态
      for (let k = 1; k <= R; k++) if (!seenR.has(k)) { eAny[k] += lEA; eDy[k] += lED; left[k] += lastLeft; dyDead[k] += lastDy; anyDead[k] += lastAny; endEarly[k]++; }
    } }
  const f = (a: number[], k = 1) => a.slice(1).map((x) => (x / M * k).toFixed(k === 100 ? 1 : 2)).join(' / ');
  console.log(n);
  console.log('  我方剩余兵力% R1-R4:', left.slice(1).map((x) => (x / M * 100).toFixed(1)).join(' / '));
  console.log('  大营已阵亡% R1-R4:', dyDead.slice(1).map((x) => (x / M * 100).toFixed(1)).join(' / '));
  console.log('  敌方有人阵亡% R1-R4:', eAny.slice(1).map((x) => (x / M * 100).toFixed(1)).join(' / '));
  console.log('  敌方大营阵亡% R1-R4:', eDy.slice(1).map((x) => (x / M * 100).toFixed(1)).join(' / '));
  console.log('  其徐如林 每回合下数/伤害:', qx.slice(1).map((x, k) => (x / M).toFixed(2) + '/' + (qxd[k + 1] / M).toFixed(0)).join('  '));
  console.log('  有人阵亡% R1-R4:', anyDead.slice(1).map((x) => (x / M * 100).toFixed(1)).join(' / '));
  for (const s of SK) console.log(`  ${s} 每回合发动次数:`, f(cast[s]));
}
