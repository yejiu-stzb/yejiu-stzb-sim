// 每个武将场均战损 / 阵亡率（对主流池，等权）。npx tsx scripts/_local/loss.mts <presets.json> "<名字,...>" [每队场数=200]
import { readFileSync } from 'node:fs';
import { buildGeneralForSlot } from '../../web/deputy';
import { runBattle } from '../../src/engine/combat';
import { initHeroDB } from '../../src/data/heroes';
import { AWAKEN15_OPS } from '../../src/data/awakened15';
await initHeroDB?.();
const [file, names, n] = process.argv.slice(2);
const N = Number(n ?? 200);
const P: any[] = JSON.parse(readFileSync(file, 'utf8'));
const POS = ['大营', '中军', '前锋'] as const;
const MAIN = ['测敌02', '主流02', '测敌06', '测敌12', '测敌13', '测敌04', '主流07', '测敌01', '主流13', '主流14', '主流15', '主流10', '主流11', '主流12'];
const enemies = MAIN.map((k) => P.find((p) => p.name.startsWith(k))).filter(Boolean);
const team = (p: any) => p.slots.map((s: any, i: number) => buildGeneralForSlot(s, POS[i], 120, 'classic'));
const aw = Object.keys(AWAKEN15_OPS);
for (const name of names.split(',')) {
  const me = P.find((p) => p.name === name); if (!me) { console.log('缺 ' + name); continue; }
  const tm = team(me); const nm = tm.map((g: any) => g.name);
  const loss = [0, 0, 0], dead = [0, 0, 0], perEn: string[] = [];
  let tot = 0;
  for (const e of enemies) {
    const el = [0, 0, 0];
    for (let sd = 1; sd <= N; sd++) {
      const r: any = runBattle({ myTeam: structuredClone(tm), enemyTeam: team(e), seed: 5000 + sd, maxRounds: 8, awakenedSkillIds: aw } as any);
      r.finalMyTroops.forEach((t: number, i: number) => { const l = tm[i].maxTroops - t; loss[i] += l; el[i] += l; if (t <= 0) dead[i]++; });
      tot++;
    }
    perEn.push(`${e.name.slice(0, 10)} ${el.map((x) => Math.round(x / N)).join('/')}`);
  }
  console.log(`\n== ${name}`);
  console.log('  场均战损 ' + nm.map((h: string, i: number) => `${POS[i]}${h} ${Math.round(loss[i] / tot)}（阵亡 ${(100 * dead[i] / tot).toFixed(0)}%）`).join('，') + `；合计 ${Math.round(loss.reduce((a, b) => a + b) / tot)}`);
  console.log('  ' + perEn.join(' | '));
}
