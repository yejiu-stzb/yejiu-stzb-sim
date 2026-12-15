// 犹豫时间线：哪回合被施加、被谁清、甘宁行动时是否还带着（本地校准用）
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
// 校准缺省见 src/engine/formulas.ts CAL_DEFAULT（伤害×1.1 恢复×1，2026-12-14）
await initHeroDB?.();
const [file, name, enKey, n] = process.argv.slice(2);
const P: any[] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const me = P.find((p) => p.name === name), en = P.find((p) => p.name.startsWith(enKey));
const N = Number(n ?? 300);
const c: Record<string, number> = {};
const add = (k: string) => (c[k] = (c[k] ?? 0) + 1);
for (let sd = 1; sd <= N; sd++) {
  const my = team(me);
  const gid = my[0].id;
  const r: any = runBattle({ myTeam: my, enemyTeam: team(en), seed: 7000 + sd, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  let round = 0, hes = false, lastCast = '';
  for (const e of r.events) {
    if (e.type === 'round_start') round = e.round ?? round + 1;
    if (e.type === 'skill_cast') lastCast = (SKILL_REGISTRY as any)[e.skillId]?.name ?? '';
    if (String(e.unitId ?? e.targetId) !== gid) continue;
    if (e.type === 'status_inflicted' && e.statusType === 'hesitation') { hes = true; add(`甘宁被犹豫·第${Math.min(round, 5)}回合`); }
    if (e.type === 'status_expired' && e.statusType === 'hesitation' && hes) { hes = false; add(`甘宁犹豫解除·${lastCast === '敛众定气' ? '敛众清掉' : '自然到期/其他'}·第${Math.min(round, 5)}回合`); }
    if (e.type === 'unit_act_start' && !/prep|准备/.test(String(e.phase))) { add(`甘宁行动·第${Math.min(round, 5)}回合${hes ? '·带犹豫' : ''}`); }
  }
}
console.log(`== ${name}（${N} 场，场均）`);
for (const [k, v] of Object.entries(c).sort()) console.log(`  ${k} ${(v / N).toFixed(2)}`);
