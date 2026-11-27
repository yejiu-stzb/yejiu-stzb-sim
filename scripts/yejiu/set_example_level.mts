// 野韭版：把示例阵容（名字以「示例 」开头）统一改到指定等级，自由属性点按官方预算补满到原来的主加点维
import { readFileSync, writeFileSync } from 'node:fs';
import { freePointBudget } from '../../web/heroes';
const file = 'presets/yejiu-main-pool.json';
const lv = Number(process.argv[2] ?? 50);
const P = JSON.parse(readFileSync(file, 'utf8')) as { name: string; slots: any[] }[];
for (const p of P) {
  if (!p.name.startsWith('示例 ')) continue;
  for (const s of p.slots) {
    s.level = lv;
    const fp = s.freePoints;
    const keys = ['attack', 'defense', 'strategy', 'speed'] as const;
    const main = keys.reduce((a, k) => (fp[k] > fp[a] ? k : a), 'attack');
    const budget = freePointBudget(s.heroId, s.redness, lv);
    const others = keys.filter((k) => k !== main).reduce((n, k) => n + fp[k], 0);
    fp[main] = budget - others;
    console.log(`${p.name.slice(3, 20)} ${s.heroId} ${s.redness}红 ${lv}级 ${main}=${fp[main]}`);
  }
}
writeFileSync(file, JSON.stringify(P, null, 2) + '\n');
