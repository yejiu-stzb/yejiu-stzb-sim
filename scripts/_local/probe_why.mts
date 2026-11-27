// 拆解：对面伤害来源（普攻/主动/指挥/被动/追击）、我方伤害、按回合分布
// npx tsx scripts/_local/probe_why.mts <presets.json> <我方前缀> <对手前缀> [场数]
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { SKILL_REGISTRY } from '../../src/data/skills';
import { BAIJIA_SKILLS } from '../../src/data/baijia';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, me, en, n] = process.argv.slice(2);
const P = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (name: string) => P.find((p: any) => p.name.startsWith(name)).slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const ALL: any = { ...SKILL_REGISTRY, ...BAIJIA_SKILLS };
const kind = (sid: string) => ALL[sid]?.type ?? (sid ? 'basic' : 'other');
const N = Number(n ?? 200);
const enemyBy: Record<string, number> = {}; const myBy: Record<string, number> = {};
const enemyByRound = Array(9).fill(0), myByRound = Array(9).fill(0);
const evTypes = new Set<string>();
let hes: Record<string, number> = {}; const casts: Record<string, number> = {};
let rounds = 0;
const my0 = team(me), en0 = team(en);
const myIds = new Set(my0.map((g: any) => g.id));
for (let seed = 1; seed <= N; seed++) {
  const r = runBattle({ myTeam: team(me), enemyTeam: team(en), seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  let round = 0;
  for (const e of r.events as any[]) {
    evTypes.add(e.type);
    if (e.type === 'round_start') round = e.round ?? round + 1;
    if (e.type === 'damage' || e.type === 'attack_hit' || e.type === 'split_damage' || e.type === 'dot_tick') {
      if (typeof e.damage !== 'number') continue;
      const mine = myIds.has(String(e.sourceId).replace(/#\d+$/, ''));
      const k = e.type === 'attack_hit' ? 'basic' : e.type === 'split_damage' ? 'split' : e.type === 'dot_tick' ? 'dot' : kind(e.skillId);
      const tgt = mine ? myBy : enemyBy; tgt[k] = (tgt[k] ?? 0) + e.damage;
      (mine ? myByRound : enemyByRound)[Math.min(round, 8)] += e.damage;
    }
    if (e.type === 'skill_cast' && ALL[e.skillId]?.type === 'active' && !myIds.has(String(e.unitId).replace(/#\d+$/, ''))) {
      const k = `敌主动施放R${Math.min(round, 4)}${round >= 4 ? '+' : ''}`; casts[k] = (casts[k] ?? 0) + 1;
    }
    if (e.type === 'status_inflicted' && e.statusType === 'hesitation' && !myIds.has(String(e.unitId).replace(/#\d+$/, ''))) {
      const k = `${e.unitId.replace(/#\d+$/, '')}@R${round}`; hes[k] = (hes[k] ?? 0) + 1;
    }
  }
  rounds += r.rounds ?? 0;
}
const per = (o: Record<string, number>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, Math.round(v / N)]));
console.log('对面伤害来源(场均)', per(enemyBy));
console.log('我方伤害来源(场均)', per(myBy));
console.log('对面伤害按回合(场均)', enemyByRound.map((v) => Math.round(v / N)).join(' '));
console.log('我方伤害按回合(场均)', myByRound.map((v) => Math.round(v / N)).join(' '));
console.log('犹豫(次/场)', Object.fromEntries(Object.entries(hes).map(([k, v]) => [k, (v / N).toFixed(2)])));
console.log('敌主动战法施放(次/场)', Object.fromEntries(Object.entries(casts).sort().map(([k, v]) => [k, (v / N).toFixed(2)])));
if (process.env.DEBUG) console.log([...evTypes].join(','));
