/**
 * 战损 / 交换比对照（本地用，2026-12-01）：对主流 14 队（等权）逐个打，统计兵力损失。
 * 用法：npx tsx scripts/_local/loss_cmp.mts <presets.json> <名字文件> [每对手场数=300]
 * - 我方损失 = 开战兵力 − 战后兵力（阵亡 + 伤兵，下一场少掉的兵）；阵亡 = totalDead。
 * - 交换比 = Σ敌方损失 ÷ Σ我方损失（总量比）。每颗种子正反两场（换边），与胜率统计同口径。
 */
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';

// 校准缺省见 src/engine/formulas.ts CAL_DEFAULT（伤害×1.1 恢复×1，2026-12-14）
// 城池设施：四维各 +20（用户 2026-12-01 确认）；CITY_BONUS=0 关掉
process.env.CITY_BONUS ??= '0';
await initHeroDB?.();
const [file, namesFile, nArg] = process.argv.slice(2);
const N = Number(nArg ?? 300);
const presets: any[] = JSON.parse(readFileSync(file, 'utf8'));
const names = readFileSync(namesFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const MAIN = ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流13', '主流14', '主流15', '主流10', '主流11', '主流12'];
const opps = MAIN.map((k) => presets.find((p) => p.name.startsWith(k))).filter(Boolean);
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter(Boolean);
const awakenedSkillIds = Object.keys(AWAKEN15_OPS);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

console.log('配置\t我方开战\t我方损失\t我方阵亡\t敌方损失\t交换比\t战后剩余%');
for (const n of names) {
  const p = presets.find((x) => x.name === n);
  if (!p) { console.log(`找不到：${n}`); continue; }
  const my = team(p);
  const start = sum(my.map((g: any) => g.maxTroops));
  let ml = 0, md = 0, el = 0, games = 0;
  for (const op of opps) {
    const en = team(op);
    const enStart = sum(en.map((g: any) => g.maxTroops));
    for (let i = 0; i < N; i++) {
      const swap = i % 2 === 1;
      const r: any = runBattle({ myTeam: structuredClone(swap ? en : my), enemyTeam: structuredClone(swap ? my : en), seed: 777001 + i, maxRounds: 8, awakenedSkillIds } as any);
      const [mT, eT] = swap ? [r.finalEnemyTroops, r.finalMyTroops] : [r.finalMyTroops, r.finalEnemyTroops];
      const [mD] = swap ? [r.finalEnemyDead] : [r.finalMyDead];
      ml += start - sum(mT); md += sum(mD); el += enStart - sum(eT); games++;
    }
  }
  console.log(`${n}\t${start}\t${Math.round(ml / games)}\t${Math.round(md / games)}\t${Math.round(el / games)}\t${(el / ml).toFixed(2)}\t${(100 * (1 - ml / games / start)).toFixed(1)}`);
}
