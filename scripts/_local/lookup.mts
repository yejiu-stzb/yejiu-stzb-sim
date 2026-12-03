// 按名字查战法 id / 武将 id（本地校准用）
import { SKILL_REGISTRY } from '../../src/data/skills';
import * as H from '../../src/data/heroes';
await (H as any).initHeroDB?.();
const sk = process.argv[2].split(',');
for (const n of sk) console.log('S', n, Object.entries(SKILL_REGISTRY).filter(([, v]: any) => v.name === n).map(([k]) => k).join(' '));
const hs = (process.argv[3] ?? '').split(',').filter(Boolean);
const all: any[] = (H as any).getAllHeroes?.() ?? (H as any).HEROES ?? [];
for (const n of hs) console.log('H', n, all.filter((h: any) => h.name === n).map((h: any) => `${h.id}(${h.faction ?? ''}${h.cost ?? ''}${h.troopType ?? ''})`).join(' '));
