// 实测天问「观星」：npx tsx scripts/_local/probe_guanxing.mts <presets.json> <我方> [场数]
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, me, n] = process.argv.slice(2);
const P = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const team = (name: string) => P.find((p: any) => p.name.startsWith(name)).slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const MAIN = ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流09', '主流10', '主流11', '主流12'];
const N = Number(n ?? 100);
const dur: Record<string, number> = {};
let battles = 0, mqCast = 0, hesLanded = 0, gx = 0, hesResisted = 0;
const samples = new Set<string>();
for (const en of MAIN) {
  for (let seed = 1; seed <= N; seed++) {
    const r = runBattle({ myTeam: team(me), enemyTeam: team(en), seed, maxRounds: 8, awakenedSkillIds: Object.keys(AWAKEN15_OPS) } as any);
    battles++;
    let inPrep = true;
    for (const e of r.events as any[]) {
      if (e.type === 'round_start') inPrep = false;
      const s = JSON.stringify(e);
      if (s.includes('观星')) { gx++; if (samples.size < 4) samples.add(s.slice(0, 260)); }
      if (e.type === 'skill_cast' && e.skillId === 'mingqi_xushi') mqCast++;
      if (inPrep && e.type === 'status_inflicted' && e.statusType === 'hesitation') { hesLanded++; const m = String(e.detail).match(/(\d+)\s*回合/); const d = m ? m[1] : '?'; dur[d] = (dur[d] ?? 0) + 1; if (samples.size < 3) samples.add(String(e.detail)); }
      if (inPrep && (e.type === 'status_resisted' || e.type === 'insight_blocked') && /hesitation|犹豫/.test(s)) hesResisted++;
    }
  }
}
console.log({ battles, 明其发动: mqCast, 战前犹豫落地: hesLanded, 战前犹豫被免疫: hesResisted, 观星相关事件: gx, 每场观星: (gx / battles).toFixed(3) });
console.log('战前犹豫持续回合分布', dur);
console.log([...samples].join('\n'));
