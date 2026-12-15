/**
 * 前三回合指标（法刀类速攻队用，2026-12-01）：对主流 14 队各打 N 场（正反换边），统计前 3 回合的表现。
 * 用法：npx tsx scripts/_local/r3_metrics.mts <presets.json> <名字文件> [每对手场数=200] [关注武将下标=2]
 * 输出：前三回合我方伤害、第 3 回合末敌方损失 / 敌方全灭率、关注武将（缺省前锋）剩余兵力%、前三回合我方损失、最终胜率。
 */
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';

// 校准缺省见 src/engine/formulas.ts CAL_DEFAULT（伤害×1.1 恢复×2，2026-12-14）
// 城池设施：四维各 +20（用户 2026-12-01 确认）；CITY_BONUS=0 关掉
process.env.CITY_BONUS ??= '0';
await (initHeroDB as any)?.();
const [file, namesFile, nArg, focusArg] = process.argv.slice(2);
const N = Number(nArg ?? 200);
const focus = Number(focusArg ?? 2);
const presets: any[] = JSON.parse(readFileSync(file, 'utf8'));
const names = readFileSync(namesFile, 'utf8').split('\n').map((s) => s.trim()).filter(Boolean);
const MAIN = ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流13', '主流14', '主流15', '主流10', '主流11', '主流12'];
const opps = MAIN.map((k) => presets.find((p) => p.name.startsWith(k))).filter(Boolean);
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter(Boolean);
const awakenedSkillIds = Object.keys(AWAKEN15_OPS);

console.log('配置\t前3回合我方伤害\t第3回合末敌损\t第3回合敌全灭%\t关注武将第3回合剩余%\t前3回合我方损失\t最终胜%');
for (const n of names) {
  const p = presets.find((x) => x.name === n); if (!p) { console.log('找不到', n); continue; }
  let dmg = 0, enLoss = 0, enWipe = 0, focusRemain = 0, myLoss = 0, win = 0, games = 0;
  for (const op of opps) {
    for (let i = 0; i < N; i++) {
      const swap = i % 2 === 1;
      const my = team(p), en = team(op);
      const myIds = new Set(my.map((g: any) => g.id)), enIds = new Set(en.map((g: any) => g.id));
      const focusId = my[focus]?.id;
      const r: any = runBattle({ myTeam: structuredClone(swap ? en : my), enemyTeam: structuredClone(swap ? my : en), seed: 777001 + i, maxRounds: 8, awakenedSkillIds } as any);
      // 兵力按事件追踪：开战满编，扣伤害 / 加治疗，第 3 回合结束时取快照
      const troops = new Map<string, number>();
      for (const g of [...my, ...en]) troops.set(g.id, g.maxTroops);
      let round = 0, snap: Map<string, number> | null = null, d3 = 0;
      for (const e of r.events) {
        if (e.type === 'round_start') { round = e.round; if (round === 4 && !snap) snap = new Map(troops); }
        if ((e.type === 'damage' || e.type === 'attack_hit' || e.type === 'dot_tick') && e.targetId && troops.has(e.targetId)) {
          const v = e.damage ?? 0; troops.set(e.targetId, Math.max(0, troops.get(e.targetId)! - v));
          if (round <= 3 && myIds.has(e.sourceId ?? e.creditToId)) d3 += v;
        }
        if (e.type === 'heal' && e.targetId && troops.has(e.targetId)) troops.set(e.targetId, troops.get(e.targetId)! + (e.amount ?? e.heal ?? 0));
      }
      if (!snap) snap = troops; // 3 回合内结束
      const sum = (ids: Set<string>, m: Map<string, number>) => [...ids].reduce((a, id) => a + (m.get(id) ?? 0), 0);
      const myStart = my.reduce((a: number, g: any) => a + g.maxTroops, 0), enStart = en.reduce((a: number, g: any) => a + g.maxTroops, 0);
      dmg += d3; enLoss += enStart - sum(enIds, snap); if (sum(enIds, snap) <= 0 || [...enIds].every((id) => (snap!.get(id) ?? 0) <= 0)) enWipe++;
      const fg = my[focus]; focusRemain += fg ? (snap.get(fg.id) ?? 0) / fg.maxTroops : 0;
      myLoss += myStart - sum(myIds, snap);
      const res = swap ? (r.result === 'win' ? 'loss' : r.result === 'loss' ? 'win' : 'draw') : r.result;
      if (res === 'win') win++;
      games++;
    }
  }
  console.log(`${n}\t${Math.round(dmg / games)}\t${Math.round(enLoss / games)}\t${(100 * enWipe / games).toFixed(1)}\t${(100 * focusRemain / games).toFixed(1)}\t${Math.round(myLoss / games)}\t${(100 * win / games).toFixed(1)}`);
}
