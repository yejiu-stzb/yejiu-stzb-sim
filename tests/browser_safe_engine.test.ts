/**
 * 野韭版：引擎会被打包进网页，浏览器里没有 `process`。
 * 2026-11-27 线上事故：action.ts 里直接读 process.env 的实验开关，让网页「开始模拟」报 process is not defined。
 * 这里锁死：src/engine 下不允许直接出现 `process.env`（统一走 action.ts 的 localFlag）。
 */
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

describe('引擎浏览器安全', () => {
  it('src/engine 不直接读 process.env', () => {
    const dir = join(__dirname, '../src/engine');
    const hits = readdirSync(dir)
      .filter((f) => f.endsWith('.ts'))
      .flatMap((f) =>
        readFileSync(join(dir, f), 'utf8')
          .split('\n')
          .map((line, i) => ({ f, i: i + 1, line }))
          .filter((x) => /process\.env/.test(x.line) && !/^\s*(\*|\/\/)/.test(x.line)),
      );
    expect(hits.map((h) => `${h.f}:${h.i}`)).toEqual([]);
  });
});
