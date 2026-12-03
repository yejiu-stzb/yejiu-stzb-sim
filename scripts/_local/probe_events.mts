// 统计一对阵容里各战法相关事件（施放、施加状态、冲突未生效、规避等），按 我/敌 区分（本地校准用）
// npx tsx scripts/_local/probe_events.mts <pair.json> [场数=200] [战法id过滤,逗号]
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, n, filt] = process.argv.slice(2);
const [A, B] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const N = Number(n ?? 200);
const only = filt ? new Set(filt.split(',')) : null;
const cnt: Record<string, number> = {};
for (let seed = 1; seed <= N; seed++) {
  const my = team(A), en = team(B);
  const lab: Record<string, string> = {};
  my.forEach((g: any) => (lab[g.id] = '我' + g.name));
  en.forEach((g: any) => (lab[lab[g.id] ? g.id + '#2' : g.id] = '敌' + g.name));
  const L = (id: any) => lab[String(id)] ?? String(id ?? '');
  const r: any = runBattle({ myTeam: my, enemyTeam: en, seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  for (const e of r.events) {
    const sid = e.skillId ?? e.sourceSkillId ?? '';
    if (only && !only.has(sid)) continue;
    if (!sid) continue;
    const who = L(e.sourceId ?? e.unitId);
    const k = `${(SKILL_REGISTRY as any)[sid]?.name ?? sid} | ${e.type}${e.statusType ? ':' + e.statusType : ''}${e.detail ? ' ' + String(e.detail).slice(0, 24) : ''} | ${who}${e.targetId ? '→' + L(e.targetId) : ''}`;
    cnt[k] = (cnt[k] ?? 0) + 1;
  }
}
for (const [k, v] of Object.entries(cnt).sort()) console.log((v / N).toFixed(2).padStart(6), k);
