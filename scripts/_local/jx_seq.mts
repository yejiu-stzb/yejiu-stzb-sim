import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, sd] = process.argv.slice(2);
const [A, B] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const r: any = runBattle({ myTeam: team(A), enemyTeam: team(B), seed: Number(sd ?? 1), maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
let round = 0;
for (const e of r.events) {
  if (e.type === 'round_start') round = e.round;
  if (round !== 1) continue;
  if (e.type === 'unit_act_start') console.log(`-- ${e.unitId} 行动`);
  if (e.type === 'damage' || e.type === 'attack_hit') console.log(`  DMG ${e.sourceId}:${e.skillName ?? '普攻'} → ${e.targetId} ${e.damage}`);
  if (e.type === 'status_inflicted' && /buff/.test(e.statusType ?? e.status?.type ?? '')) console.log(`  ST ${e.skillName ?? e.skillId} → ${e.targetId} ${e.statusType ?? e.status?.type} ${e.detail ?? ''}`);
  if (e.type === 'skill_trigger' && (e.skillId === 'juxian_jueji' || e.skillId === 'huanshi_xuchi')) console.log(`  TRG ${e.skillName} → ${e.targetId} ${e.success ? '✓' : '✗'} ${e.rate ?? ''}`);
}
