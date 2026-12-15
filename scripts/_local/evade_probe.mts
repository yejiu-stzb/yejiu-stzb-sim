// 规避消耗统计：我方每个武将的攻击被规避挡掉的次数（每场平均），以及第 1/2 回合张春华是否先于曹彰行动
// npx tsx scripts/_local/evade_probe.mts <presets.json> "<我方名,...>" [场数] [对手前缀,...]
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
// 校准缺省见 src/engine/formulas.ts CAL_DEFAULT（伤害×1.1 恢复×1，2026-12-14）
await initHeroDB?.();
const [file, names, n, ens] = process.argv.slice(2);
const N = Number(n ?? 200);
const P: any[] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const MAIN = ens ? ens.split(',') : ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流13', '主流14', '主流15', '主流10', '主流11', '主流12'];
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
for (const name of names.split(',')) {
  const me = P.find((p) => p.name === name);
  console.log(`\n== ${name}（每队 ${N} 场；数值=每场平均被规避次数）`);
  for (const k of MAIN) {
    const en = P.find((p) => p.name.startsWith(k));
    const c: Record<string, number> = {};
    const add = (key: string, v = 1) => (c[key] = (c[key] ?? 0) + v);
    for (let sd = 1; sd <= N; sd++) {
      const my = team(me), ee = team(en);
      const myIds = new Map(my.map((g: any) => [g.id, g.name]));
      const r: any = runBattle({ myTeam: my, enemyTeam: ee, seed: 9000 + sd, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
      let round = 0; const order: string[] = [];
      for (const e of r.events) {
        if (e.type === 'round_start') { round = e.round ?? round + 1; }
        if (e.type === 'unit_act_start' && round === 1 && myIds.has(String(e.unitId))) order.push(myIds.get(String(e.unitId))!);
        if (e.type === 'evasion_blocked' && myIds.has(String(e.sourceId))) add(myIds.get(String(e.sourceId))!);
      }
      if (order.indexOf('张春华') >= 0 && order.indexOf('曹彰') >= 0 && order.indexOf('张春华') < order.indexOf('曹彰')) add('R1张春华先于曹彰');
    }
    console.log(`${en.name.slice(0, 16)}\t` + Object.entries(c).map(([a, b]) => `${a} ${(b / N).toFixed(2)}`).join('  '));
  }
}
