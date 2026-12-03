// 拆解一对阵容：每个武将按战法的场均伤害 / 治疗、阵亡回合、结果分布（本地校准用）
// npx tsx scripts/_local/probe_mirror.mts <pair.json: [{name:'我',slots},{name:'敌',slots}]> [场数=300]
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, n] = process.argv.slice(2);
const [A, B] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
// 槽位带 _t0（真实开战兵力）时按它设初始兵力
const team = (p: any) => p.slots.map((s: any, i: number) => { const g: any = buildGeneralForSlot(s, POS[i], 120, 'classic'); return s._t0 ? { ...g, maxTroops: Math.min(g.maxTroops, s._t0) } : g; });
const N = Number(n ?? 300);
const nm = (sid: string) => (SKILL_REGISTRY as any)[sid]?.name ?? (sid || '普攻');
const dmg: Record<string, Record<string, number>> = {};
const heal: Record<string, Record<string, number>> = {};
const taken: Record<string, Record<string, number>> = {};
const casts: Record<string, Record<string, number>> = {};
const deathRound: Record<string, number[]> = {};
const out = { win: 0, lose: 0, draw: 0 };
let rounds = 0;
const add = (o: any, u: string, k: string, v: number) => { (o[u] ??= {}); o[u][k] = (o[u][k] ?? 0) + v; };
let label: Record<string, string> = {};
for (let seed = 1; seed <= N; seed++) {
  const my = team(A), en = team(B);
  // 镜像同名武将：敌方重复的 id 带 #2
  label = {};
  my.forEach((g: any) => (label[g.id] = '我' + g.name));
  en.forEach((g: any) => (label[label[g.id] ? g.id + '#2' : g.id] = '敌' + g.name));
  const r: any = runBattle({ myTeam: my, enemyTeam: en, seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  let round = 0;
  const lab = (id: string) => label[String(id)] ?? label[String(id).replace(/#\d+$/, '')] ?? String(id);
  for (const e of r.events) {
    if (e.type === 'round_start') round = e.round ?? round + 1;
    if (e.type === 'skill_cast') add(casts, lab(e.unitId), nm(e.skillId), 1);
    if ((e.type === 'damage' || e.type === 'attack_hit' || e.type === 'dot_tick' || e.type === 'split_damage') && typeof e.damage === 'number')
      { add(dmg, lab(e.sourceId), e.type === 'attack_hit' ? '普攻' : e.type === 'dot_tick' ? `持续:${nm(e.skillId)}` : nm(e.skillId), e.damage);
        add(taken, lab(e.targetId ?? e.unitId), lab(e.sourceId) + ':' + (e.type === 'attack_hit' ? '普攻' : nm(e.skillId)), e.damage); }
    if ((e.type === 'heal' || e.type === 'dot_tick_heal') && typeof (e.amount ?? e.heal) === 'number')
      add(heal, lab(e.sourceId ?? e.unitId), nm(e.skillId), e.amount ?? e.heal);
    if (e.type === 'unit_defeated' || e.type === 'death' || e.type === 'unit_dead') (deathRound[lab(e.unitId)] ??= []).push(round);
  }
  rounds += r.rounds ?? 0;
  const w = r.result;
  if (w === 'my' || w === 'win' || w === 'myTeam') out.win++; else if (w === 'enemy' || w === 'loss' || w === 'enemyTeam') out.lose++; else out.draw++;
}
const show = (title: string, o: any) => {
  console.log(`\n${title}（场均）`);
  for (const u of Object.keys(o).sort()) {
    const tot = Object.values(o[u] as Record<string, number>).reduce((a, b) => a + b, 0);
    const parts = Object.entries(o[u] as Record<string, number>).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${Math.round(v / N)}`);
    console.log(`  ${u} 合计 ${Math.round(tot / N)}：${parts.join('，')}`);
  }
};
console.log(`结果 ${N} 场：我胜 ${out.win} / 平 ${out.draw} / 我负 ${out.lose}，平均回合 ${(rounds / N).toFixed(1)}`);
show('伤害', dmg);
show('治疗', heal);
show('承受伤害', taken);
console.log('\n发动次数（场均）'); for (const u of Object.keys(casts).sort()) console.log(`  ${u}：` + Object.entries(casts[u]).map(([k, v]) => `${k} ${(v / N).toFixed(1)}`).join('，'));
console.log('\n阵亡（次数 / 平均回合）', Object.fromEntries(Object.entries(deathRound).map(([k, v]) => [k, `${v.length} / ${(v.reduce((a, b) => a + b, 0) / v.length).toFixed(1)}`])));
