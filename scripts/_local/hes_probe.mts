// 犹豫统计：我方每个武将「行动时带犹豫」的次数、被施加犹豫次数、主动战法发动次数、敛众发动次数（本地校准用）
// npx tsx scripts/_local/hes_probe.mts <presets.json> "<我方名,...>" <对手名前缀> [场数]
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, names, enKey, n] = process.argv.slice(2);
const N = Number(n ?? 300);
const P: any[] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const en = P.find((p) => p.name.startsWith(enKey));
for (const name of names.split(',')) {
  const me = P.find((p) => p.name === name);
  const c: Record<string, number> = {};
  const add = (k: string, v = 1) => (c[k] = (c[k] ?? 0) + v);
  let win = 0;
  for (let sd = 1; sd <= N; sd++) {
    const my = team(me), ee = team(en);
    const myIds = new Map(my.map((g: any) => [g.id, g.name]));
    const r: any = runBattle({ myTeam: my, enemyTeam: ee, seed: 7000 + sd, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
    if (r.result === 'my' || r.result === 'win' || r.result === 'myTeam') win++;
    const hes = new Set<string>();
    for (const e of r.events) {
      const u = String(e.unitId ?? e.targetId ?? '');
      if (e.type === 'status_inflicted' && e.statusType === 'hesitation' && myIds.has(u)) { hes.add(u); add(`被施加犹豫:${myIds.get(u)}`); }
      if (e.type === 'status_expired' && e.statusType === 'hesitation' && myIds.has(u)) hes.delete(u);
      if (e.type === 'control_immune_blocked' || e.type === 'insight_blocked') if (myIds.has(u)) add(`${e.type}:${myIds.get(u)}`);
      if (e.type === 'unit_act_start' && !/prep|准备/.test(String(e.phase))) { const a = String(e.unitId); if (myIds.has(a) && hes.has(a)) add(`行动时带犹豫:${myIds.get(a)}`); }
      if (e.type === 'skill_cast' && myIds.has(String(e.unitId))) { const sk = (SKILL_REGISTRY as any)[e.skillId]; if (sk?.type === 'active') add(`主动发动:${myIds.get(String(e.unitId))}:${sk.name}`); }
    }
  }
  console.log(`\n== ${name} vs ${en.name.slice(0, 14)}（${N} 场，斩首胜 ${(100 * win / N).toFixed(0)}%）`);
  for (const [k, v] of Object.entries(c).sort()) console.log(`  ${k} ${(v / N).toFixed(2)}`);
}
