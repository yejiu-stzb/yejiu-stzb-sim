import { SKILL_REGISTRY } from '../../src/data/skills';
const names = ['河内世泽', '汜水关', '桃园结义', '枭雄', '凤仪亭', '人中吕布', '鼎足江东', '单骑救主', '火烧连营', '威震逍遥', '当阳桥', '正始之变', '定军山', '七擒七纵'];
const skip = /(^|\.)(range|duration|groupCount|startRound|endRound|atRound|maxStacks|stacks|charges|count|repeats|priorityRounds|threshold|every|rounds)(\.|$|=)/;
for (const n of names) {
  const s = Object.values(SKILL_REGISTRY).find((x: any) => x.name === n) as any;
  if (!s) { console.log(n, 'MISSING'); continue; }
  const out: string[] = [];
  const seen = new WeakSet();
  const walk = (o: any, p: string) => {
    if (p.split('.').length > 9) return;
    if (o && typeof o === 'object') { if (seen.has(o)) return; seen.add(o); for (const k of Object.keys(o)) walk(o[k], p ? p + '.' + k : k); }
    else if (typeof o === 'number' && !skip.test(p)) out.push(`${p}=${o}`);
  };
  walk(s, '');
  console.log('##', n, s.id, s.type);
  console.log('  ' + out.join('\n  '));
}
