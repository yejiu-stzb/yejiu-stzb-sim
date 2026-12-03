/**
 * 野韭版：把 `presets/yejiu-main-pool.json`（2026-11 主流对手池 14 队 + 示例阵容）
 * 写进网页的两个内置层：
 *   - `web/data/hot_presets.json`：热门预设（野韭条目排最前，原有条目保留在后）
 *   - `web/data/opponent_benchmark.json`：顾问 / 实战胜率页的固定对手池（换成 2026-11 主流 14 队）
 * 用法：npx tsx scripts/yejiu/build_builtin_pool.mts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { presetToViewCfg } from '../../web/opponentPool';
import { normalizeSlot, type TeamPreset } from '../../web/presetStore';

const VERSION = '2026-12-03.yejiu2';
const POOL = JSON.parse(readFileSync('presets/yejiu-main-pool.json', 'utf8')) as { name: string; slots: any[] }[];

// 预设名 ≤ 20 字：按对手池代号起短名
const LABEL: Record<string, string> = {
  测敌02: '狗刀', 主流02: '属性刀', 测敌06: '曹彰攻其骑', 测敌12: '撸铁', 测敌13: '曹彰张春华孙权',
  测敌04: '甘宁流氓', 主流07: '甘宁流氓·战必无心', 测敌01: '突击骑', 主流13: '文鸯普攻', 主流14: '黄盖法刀',
  主流15: '张飞流氓', 主流10: '王八·刘备', 主流11: '王八·张机', 主流12: '王八·司马炎',
};
const EXAMPLE: Record<string, { id: string; name: string }> = {
  '示例 甘宁【疾风汜水】 刘秀【敛众始计】 司马炎【垒实正始】': { id: 'hot-yj-liuxiu-orig', name: '野韭·刘秀 敛众始计' },
  '示例 甘宁【疾风汜水】 刘秀【始计七擒】 司马炎【垒实正始】': { id: 'hot-yj-liuxiu-qiqin', name: '野韭·刘秀 始计七擒' },
  '示例 荀彧【河内众谋】 司马懿【久战鼎足】 诸葛亮【战必七擒】': { id: 'hot-yj-simayi', name: '野韭·司马懿 战必七擒' },
  // 2026-12-03 新增：19 支真实对手（真实面板）测试池里，不带鼎足的庞统队最优搭配
  '示例 庞统【三术火烧】 司马炎【正始知己】 刘秀【垒实无心】': { id: 'hot-yj-pangtong', name: '野韭·庞统 三术火烧' },
};

const hotNew: any[] = [];
const benchNew: any[] = [];
for (const p of POOL) {
  const code = p.name.slice(0, 4);
  const slots = p.slots.map((s) => {
    const { chenshou, ...rest } = s; // 热门预设格式不带陈寿特性
    void chenshou;
    return rest;
  });
  if (LABEL[code]) {
    const id = `hot-yj-${code}`;
    hotNew.push({ id, name: `主流·${LABEL[code]}`, side: 'blue', slots });
    const preset: TeamPreset = { id, no: 0, name: LABEL[code], side: 'blue', slots: slots.map((s) => normalizeSlot(s)) } as TeamPreset;
    const cfg = presetToViewCfg(preset);
    if (cfg) benchNew.push({ id: `bench-yj-${code}`, note: `主流·${LABEL[code]}`, cfg });
  } else if (EXAMPLE[p.name]) {
    hotNew.push({ ...EXAMPLE[p.name], side: 'red', slots });
  }
}

const hotFile = JSON.parse(readFileSync('web/data/hot_presets.json', 'utf8'));
const old = hotFile.entries.filter((e: any) => !String(e.id).startsWith('hot-yj-'));
writeFileSync('web/data/hot_presets.json', JSON.stringify({ version: VERSION, entries: [...hotNew, ...old] }, null, 2) + '\n');
writeFileSync('web/data/opponent_benchmark.json', JSON.stringify({ version: VERSION, entries: benchNew }, null, 2) + '\n');
console.log(`热门预设：新增 ${hotNew.length} 条（原有 ${old.length} 条保留）；固定对手池：${benchNew.length} 队`);
