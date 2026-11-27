// @vitest-environment jsdom
/**
 * 野韭版 · 玩家登记 / 配队记录 / 回头用户反馈（web/collect.ts）
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { BattleReport } from '../src/engine/types';
import type { SlotState } from '../web/teamEditor';

const slot = (heroId: string, skills: string[]): SlotState =>
  ({ heroId, extraSkillIds: skills, freePoints: { attack: 0, defense: 0, strategy: 0, speed: 0 }, redness: 3, level: 40 }) as SlotState;
const report = { result: 'win', rounds: 5, finalMyTroops: [1000, 2000, 3000], finalEnemyTroops: [0, 0, 0], seed: 42 } as unknown as BattleReport;

/** 模拟「表格已接上」：给 collect_config.json 一个假 endpoint（fetch 打桩，不发真请求） */
async function fresh(endpoint = 'https://example.invalid/exec') {
  vi.resetModules();
  vi.doMock('../web/data/collect_config.json', () => ({ default: { endpoint } }));
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve()));
  return import('../web/collect');
}

describe('玩家登记', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('没登记过 → 弹出不能关闭的登记框；空名字提交被拦下', async () => {
    const c = await fresh();
    c.ensurePlayer();
    const gate = document.querySelector('.yj-gate-mask');
    expect(gate).toBeTruthy();
    expect(gate!.querySelector('.m-close')).toBeNull();
    (gate!.querySelector('.yj-submit') as HTMLButtonElement).click();
    expect(document.querySelector('.yj-gate-mask')).toBeTruthy();
    expect(gate!.querySelector('.yj-err')!.textContent).toContain('游戏名');
  });

  it('填名后保存、关闭，并显示「玩家：xxx」；再次进入不再弹', async () => {
    const c = await fresh();
    c.ensurePlayer();
    (document.querySelector('.yj-name') as HTMLInputElement).value = '  我是野韭 ';
    (document.querySelector('.yj-submit') as HTMLButtonElement).click();
    expect(document.querySelector('.yj-gate-mask')).toBeNull();
    expect(c.loadPlayer()?.name).toBe('我是野韭');
    expect(document.querySelector('.yj-player-tag')!.textContent).toContain('我是野韭');
    c.ensurePlayer();
    expect(document.querySelector('.yj-gate-mask')).toBeNull();
  });

  it('表格没接上（endpoint 为空）：不弹登记框、不显示按钮、不发任何请求', async () => {
    const c = await fresh('');
    c.ensurePlayer();
    c.mountCollectUi();
    c.send('user', {});
    expect(document.querySelector('.yj-gate-mask')).toBeNull();
    expect(document.querySelector('.yj-player-tag')).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
  });

  it('登记成功会发一条 user 记录，带游戏名', async () => {
    const c = await fresh();
    c.ensurePlayer();
    (document.querySelector('.yj-name') as HTMLInputElement).value = '我是野韭';
    (document.querySelector('.yj-submit') as HTMLButtonElement).click();
    const body = JSON.parse((fetch as unknown as { mock: { calls: [string, { body: string }][] } }).mock.calls[0][1].body);
    expect(body).toMatchObject({ type: 'user', name: '我是野韭' });
  });
});

describe('回头用户才显示反馈', () => {
  beforeEach(() => {
    localStorage.clear();
    document.body.innerHTML = '';
  });

  it('第一次来（只有今天）不显示反馈按钮，跑多少局都不显示', async () => {
    const c = await fresh();
    c.mountCollectUi();
    for (let i = 0; i < 5; i++) c.logBattle([slot('h34', [])], [slot('h22', [])], report);
    expect(document.querySelector('.yj-fb-btn')).toBeNull();
  });

  it('隔天回来且累计模拟 ≥ MIN_SIMS → 显示按钮；反馈框问的是上次来时测的那套', async () => {
    const c = await fresh();
    // 伪造「昨天来过、跑过 3 局、最后一局是甘宁队」
    const yest = new Date(Date.now() - 86400000);
    const y = `${yest.getFullYear()}-${String(yest.getMonth() + 1).padStart(2, '0')}-${String(yest.getDate()).padStart(2, '0')}`;
    localStorage.setItem('yejiu-visits-v1', JSON.stringify({
      days: [y], sims: c.MIN_SIMS, prevBattle: null,
      todayBattle: { red: '昨天的红队', blue: '昨天的蓝队', result: '红队胜' }, todayKey: y, promptedDay: '',
    }));
    c.mountCollectUi();
    expect(document.querySelector('.yj-fb-btn')).toBeTruthy();
    c.openFeedback();
    const note = document.querySelector('.yj-fb-mask .yj-gate-note')!.textContent!;
    expect(note).toContain('上次来时测的');
    expect(note).toContain('昨天的红队');
  });

  it('teamSummary 带武将名与战法名', async () => {
    const c = await fresh();
    const s = c.teamSummary([slot('h841', ['shiji', 'qiqin_qizong'])]);
    expect(s).toContain('刘秀');
    expect(s).toContain('始计');
    expect(s).toContain('七擒七纵');
  });
});
