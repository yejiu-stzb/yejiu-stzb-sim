// 对比：模拟器算出的四维 vs 战报 attr_add（本地校准用）
import { buildGeneralForSlot } from '../../web/deputy';
import { initHeroDB } from '../../src/data/heroes';
await initHeroDB?.();
const cases: [string, string, number, number, string, string][] = [
  ['甘宁', 'h34', 50, 5, 'attack', '21956,10927,4410,3283,6615'],
  ['刘秀', 'h841', 50, 0, 'strategy', '8085,9163,16415,6862,1960'],
  ['司马炎', 'h703', 45, 0, 'strategy', '4444,8712,13328,3784,5764'],
  ['敌甘宁', 'h34', 42, 5, 'attack', '19004,9143,3690,2747,5535'],
  ['何太后', 'h37', 42, 4, 'strategy', '3362,5740,15617,2624,2952'],
  ['敌司马炎', 'h703', 42, 0, 'strategy', '4141,8118,12692,3526,5371'],
];
for (const [n, id, lv, red, main, attr] of cases) {
  const pts = Math.floor(lv / 10) * 10 + 10 * red;
  const g: any = buildGeneralForSlot({ heroId: id, extraSkillIds: [], level: lv, redness: red, freePoints: { attack: 0, defense: 0, strategy: 0, speed: 0, [main]: pts } } as any, '大营', 120, 'classic');
  const s = g.stats ?? g;
  console.log(n, `模拟 武${(s.attack ?? 0).toFixed?.(1)} 统${(s.defense ?? 0).toFixed?.(1)} 智${(s.strategy ?? 0).toFixed?.(1)} 速${(s.speed ?? 0).toFixed?.(1)}`, '| 战报', attr.split(',').map((x) => (Number(x) / 100).toFixed(1)).join(' '));
}
