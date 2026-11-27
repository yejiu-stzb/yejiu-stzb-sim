// 探针：我方孙权在实战里被控几次、垒实迎击/九锡黄龙解掉几次
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, myName, enemyKey, nArg] = process.argv.slice(2);
const P = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter(Boolean);
const me = team(P.find((p: any) => p.name === myName));
const en = team(P.find((p: any) => p.name.startsWith(enemyKey)));
const N = Number(nArg ?? 200);
const MYIDS = new Set((me as any[]).map((g) => g.id));
const CTRL = new Set(['confusion', 'rampage', 'cowardice', 'hesitation', 'taunt', 'no_attack', 'silence', 'stun', 'disarm']);
const acc: Record<string, number> = {};
const inc = (k: string, v = 1) => (acc[k] = (acc[k] ?? 0) + v);
let sample = '';
for (let i = 0; i < N; i++) {
  const r: any = runBattle({ myTeam: structuredClone(me), enemyTeam: structuredClone(en), seed: 777001 + i, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
  const evs = r.report?.events ?? r.events;
  if (!evs) { console.log(Object.keys(r)); process.exit(1); }
  for (const e of evs) {
    const uid = String(e.unitId ?? '');
    if (!MYIDS.has(uid)) continue;
    if (i === 0 && !sample) sample = 'unitId 示例：' + uid;
    if (e.type === 'status_inflicted' && CTRL.has(e.statusType)) inc('被控·' + e.statusType + ' @' + uid);
    if (e.type === 'status_inflicted' && CTRL.has(e.statusType) && process.env.DETAIL) inc('  来源 ' + uid + '：' + String(e.detail ?? '').replace(/\n/g,' ').slice(0, 50));
    if (e.type === 'status_resisted') inc('抵御 @' + uid);
    if (e.type === 'status_changed' && /移除/.test(e.detail ?? '')) inc('移除：' + (e.detail ?? '').slice(0, 30) + ' @' + uid);
    if (e.type === 'status_expired' && CTRL.has(e.statusType)) inc('控制消失（到期或被解）·' + e.statusType + ' @' + uid);
  }
}
console.log(sample);
for (const [k, v] of Object.entries(acc).sort()) console.log(`${k}\t每场 ${(v / N).toFixed(2)}`);
