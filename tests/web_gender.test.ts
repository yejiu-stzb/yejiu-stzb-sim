/**
 * 网页建将路径要带上性别（hero_meta.json）。2026-11-30 之前 web/heroes.ts 的 HERO_RECORDS
 * 直接取 heroes.json（无 gender 字段），女性限定宝物效果（障日「阵舞」、比翼「矜节」）从未生效。
 */
import { describe, expect, it } from 'vitest';
import { buildGeneral } from '../web/heroes';

describe('网页 buildGeneral 注入性别', () => {
  it('张春华 = female，曹操 = male', () => {
    expect(buildGeneral('h29', [], {}).gender).toBe('female');
    expect(buildGeneral('h23', [], {}).gender).toBe('male');
  });
});
