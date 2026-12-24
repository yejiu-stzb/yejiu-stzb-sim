/**
 * 野韭版 · 一键挑战（用户 2026-11-27）
 * ---------------------------------------------------------------------------
 *  - 「挑战热门」：红队（我方当前配置）对 2026-11 主流对手池 14 队逐一对打，给逐队胜率 + 等权加权胜率；
 *  - 「挑战野韭」：对作者本人的「野韭·」阵容（50 级）逐一对打；
 *  - 两种成绩都会（接了表格时）记一条 `challenge`，并可打开「胜率排行」（表格汇总，按加权胜率排）。
 *
 * 结果页（2026-12-23）：我方配置卡 + 总成绩 + 逐队表（综合胜 / 斩首 / 被斩 / 交换比），点一行看对手配置，
 * 同一次打开网页内连着跑两套会标出和上一套的差。交换比 = 敌方损失兵力 ÷ 我方损失兵力（含伤兵，越大越好）。
 *
 * 口径与本地批量脚本 `scripts/local_batch.mts` 一致：网页胜率 = 斩首胜 + 优势平；被斩首单列；
 * 双方典藏战法按 15 级觉醒；对手士气 120、常规赛季。主流对手池是 40 级，野韭阵容是 50 级（预设里就是这么存的）。
 */
import type { General } from '../src/engine/types';
import { AWAKEN15_OPS } from '../src/data/awakened15';
import { buildGeneralForSlot } from './deputy';
import { getTreasure } from '../src/data/treasures';
import { SKILL_REGISTRY } from '../src/data/skills';
import { avatarSrc, getHeroById } from './heroes';
import { loadHotPresets } from './hotPresets';
import type { TeamPreset } from './presetStore';
import type { SlotState } from './teamEditor';
import { simulateWinRateAsync } from './winRate';
import { collectEndpoint, currentPlayer, send, teamSummary } from './collect';

export type ChallengeKind = 'hot' | 'yejiu';

const POS: General['position'][] = ['大营', '中军', '前锋'];
const RUNS: Record<ChallengeKind, number> = { hot: 300, yejiu: 600 };
const TITLE: Record<ChallengeKind, string> = { hot: '挑战热门 · 2026-11 主流 14 队', yejiu: '挑战野韭 · 作者实战阵容（50 级）' };

/** 对手清单：热门 = 内置主流对手池（hot-yj-主流…/测敌…），野韭 = 「野韭·」开头的几套（现役 4 队，2026-12-23 起为刘秀 / 曹彰 / 荀彧 / 刘备） */
export function challengeOpponents(kind: ChallengeKind): TeamPreset[] {
  const hot = loadHotPresets().filter((p) => p.id.startsWith('hot-yj-'));
  return kind === 'yejiu' ? hot.filter((p) => p.name.startsWith('野韭·')) : hot.filter((p) => p.name.startsWith('主流·'));
}

export interface ChallengeRow {
  name: string;
  /** 网页胜率（%）= 斩首胜 + 优势平 */
  win: number;
  victory: number;
  edge: number;
  /** 被斩首（%） */
  defeat: number;
  /** 劣势平（%） */
  deficit: number;
  /** 场均损失兵力（含伤兵） */
  myLost: number;
  enemyLost: number;
  /** 交换比 = 敌损 ÷ 我损；我方零损失为 null */
  exchange: number | null;
  /** 剩余兵力（%） */
  keep: number;
  rounds: number;
}

export interface ChallengeResult {
  rows: ChallengeRow[];
  weighted: ChallengeRow;
}

function teamOf(p: TeamPreset): General[] {
  return p.slots.map((s, i) => buildGeneralForSlot(s, POS[i], 120, 'classic')).filter((g): g is General => g !== null);
}

/** 跑一轮挑战（等权加权）。onProgress(已完成对手数, 总数, 当前对手名) */
export async function runChallenge(
  my: General[],
  opponents: TeamPreset[],
  runs: number,
  onProgress?: (done: number, total: number, label: string) => void,
): Promise<ChallengeResult> {
  const awakenedSkillIds = Object.keys(AWAKEN15_OPS);
  const rows: ChallengeRow[] = [];
  for (let i = 0; i < opponents.length; i++) {
    const o = opponents[i];
    onProgress?.(i, opponents.length, o.name);
    const s = await simulateWinRateAsync(my, teamOf(o), { runs, baseSeed: 777001, awakenedSkillIds, yieldEvery: 50 });
    const pct = (n: number) => (100 * n) / s.runs;
    rows.push({
      name: o.name,
      victory: pct(s.victory),
      edge: pct(s.edgeDraw),
      win: pct(s.victory + s.edgeDraw),
      defeat: pct(s.defeat),
      deficit: pct(s.deficitDraw),
      myLost: s.meanMyLost,
      enemyLost: s.meanEnemyLost,
      exchange: s.exchangeRatio,
      keep: 100 * s.keepRate,
      rounds: s.meanRounds,
    });
  }
  onProgress?.(opponents.length, opponents.length, '');
  const avg = (k: keyof Omit<ChallengeRow, 'name' | 'exchange'>) => rows.reduce((a, r) => a + r[k], 0) / Math.max(1, rows.length);
  const myLost = avg('myLost');
  const enemyLost = avg('enemyLost');
  return {
    rows,
    weighted: {
      name: '加权',
      win: avg('win'),
      victory: avg('victory'),
      edge: avg('edge'),
      defeat: avg('defeat'),
      deficit: avg('deficit'),
      myLost,
      enemyLost,
      // 总量比（各队场次相同），不是逐队比值的平均——否则一两队碾压局会把它拉飞
      exchange: myLost > 0 ? enemyLost / myLost : null,
      keep: avg('keep'),
      rounds: avg('rounds'),
    },
  };
}

const f1 = (n: number) => n.toFixed(1);
const f0 = (n: number) => n.toFixed(0);
function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const ratio = (n: number | null) => (n === null ? '—' : n.toFixed(2));
const tone = (v: number | null, good: number, bad: number) => (v === null || v >= good ? 'good' : v < bad ? 'bad' : '');

/** 一名武将的配置：头像 / 等级红度 / 宝物词条 / 兵种特性 / 三个战法（副将主战法占第二格） */
function heroCardHtml(s: SlotState, pos: string): string {
  const h = s.heroId ? getHeroById(s.heroId) : undefined;
  if (!h) return '';
  const t = s.treasure ? getTreasure(s.treasure.treasureId) : undefined;
  const affix = s.treasure?.affix;
  const affixUnit = affix && ['艮止', '灵动'].includes(affix.name) ? '点' : affix && ['坚毅', '强击', '清毅', '惑言', '识破'].includes(affix.name) ? '' : '%';
  const skill = (id: string) => SKILL_REGISTRY[id]?.name ?? id;
  const deputy = s.deputy ? getHeroById(s.deputy.heroId) : undefined;
  const skills = [h.mainSkillName ?? '', ...(deputy ? [deputy.mainSkillName ?? ''] : []), ...s.extraSkillIds.map(skill)].filter(Boolean);
  return `<div class="yj-hc"><span class="yj-hc-pos">${pos}</span><img src="${avatarSrc(h.id)}" alt="" onerror="this.style.visibility='hidden'">
    <div class="yj-hc-b"><div class="yj-hc-l"><span><b>${esc(h.name)}</b><small>Lv.${s.level} · ${s.redness}红${deputy ? ` · 副将${esc(deputy.name)}` : ''}</small></span>
      <span><b>${t ? esc(t.name) : '无宝物'}</b><small>${affix ? `${esc(affix.name)} ${affix.value}${affixUnit}` : ''}</small></span>
      <span><b>${s.secondaryTroop ? esc(s.secondaryTroop) : '未转兵种'}</b><small>${esc((s.secondaryTraits ?? []).join('、'))}</small></span></div>
      <div class="yj-hc-s">${skills.map((n) => `<i>${esc(n)}</i>`).join('')}</div></div></div>`;
}

export function teamCardHtml(slots: SlotState[]): string {
  return `<div class="yj-team">${slots.map((s, i) => heroCardHtml(s, POS[i])).join('')}</div>`;
}

/** 上一套的成绩（只活在本次打开的网页里，用来标「比上一套」） */
export interface ChallengeSnapshot {
  lineup: string;
  result: ChallengeResult;
}
const lastRun: Partial<Record<ChallengeKind, ChallengeSnapshot>> = {};

function deltaHtml(now: number | null, before: number | null | undefined, digits: number, moreIsBetter = true): string {
  if (now === null || before === null || before === undefined) return '';
  const d = Number((now - before).toFixed(digits));
  if (d === 0) return '<em class="yj-d">持平</em>';
  return `<em class="yj-d ${d > 0 === moreIsBetter ? 'up' : 'down'}">${d > 0 ? '+' : '−'}${Math.abs(d).toFixed(digits)}</em>`;
}

/** 结果区 HTML（纯函数，方便测试；不含任何上传逻辑） */
export function challengeResultHtml(res: ChallengeResult, opponents: TeamPreset[], prev?: ChallengeSnapshot): string {
  const w = res.weighted;
  const p = prev?.result.weighted;
  const tile = (label: string, value: string, delta: string) => `<div><small>${label}</small><b>${value}</b>${delta}</div>`;
  const rows = res.rows
    .map((r, i) => {
      const before = prev?.result.rows.find((x) => x.name === r.name);
      const lineup = (opponents[i]?.slots ?? []).map((s) => (s.heroId ? getHeroById(s.heroId)?.name ?? '' : '')).join(' · ');
      return `<tbody><tr class="yj-ch-o"><td><button type="button" aria-expanded="false">${esc(r.name)}<small>${esc(lineup)}</small></button></td>
        <td class="${tone(r.win, 60, 40)}"><b>${f0(r.win)}</b>${deltaHtml(r.win, before?.win, 0)}</td><td>${f0(r.victory)}</td><td>${f0(r.defeat)}</td><td class="${tone(r.exchange, 2, 1)}"><b>${ratio(r.exchange)}</b></td></tr>
      <tr class="yj-ch-x" hidden><td colspan="5"><p>斩首 ${f0(r.victory)}% · 优势平 ${f0(r.edge)}% · 劣势平 ${f0(r.deficit)}% · 被斩 ${f0(r.defeat)}%<br>剩兵 ${f0(r.keep)}% · 平均 ${f1(r.rounds)} 回合 · 场均杀 ${Math.round(r.enemyLost)}、损 ${Math.round(r.myLost)}</p>${opponents[i] ? teamCardHtml(opponents[i].slots) : ''}</td></tr></tbody>`;
    })
    .join('');
  return `<div class="yj-sum">
      ${tile('综合胜率', `${f1(w.win)}%`, deltaHtml(w.win, p?.win, 1))}
      ${tile('斩首率', `${f1(w.victory)}%`, deltaHtml(w.victory, p?.victory, 1))}
      ${tile('被斩率', `${f1(w.defeat)}%`, deltaHtml(w.defeat, p?.defeat, 1, false))}
      ${tile('交换比', ratio(w.exchange), deltaHtml(w.exchange, p?.exchange, 2))}
      ${tile('剩兵', `${f0(w.keep)}%`, deltaHtml(w.keep, p?.keep, 0))}
      ${tile('平均回合', f1(w.rounds), '')}
    </div>
    ${prev ? `<p class="yj-ch-prev">小字是和上一套的差。上一套：${esc(prev.lineup)}</p>` : ''}
    <table class="yj-ch-table yj-ch-main"><thead><tr><th>对手（点开看配置）</th><th>综合胜</th><th>斩首</th><th>被斩</th><th>交换比</th></tr></thead>${rows}</table>
    <p class="yj-ch-prev">综合胜 = 斩首胜 + 优势平；交换比 = 敌方损失兵力 ÷ 我方损失兵力（含伤兵），越大越好。</p>`;
}

/** 点一行展开 / 收起对手配置 */
export function bindChallengeRows(root: HTMLElement): void {
  root.querySelectorAll<HTMLTableRowElement>('.yj-ch-o').forEach((tr) => {
    tr.addEventListener('click', () => {
      const detail = tr.nextElementSibling as HTMLTableRowElement;
      detail.hidden = !detail.hidden;
      tr.querySelector('button')!.setAttribute('aria-expanded', String(!detail.hidden));
    });
  });
}

/** 打开挑战面板并立即开跑 */
export function openChallengePanel(kind: ChallengeKind, my: General[], mySlots: SlotState[]): void {
  document.querySelector('.yj-ch-mask')?.remove();
  const mask = document.createElement('div');
  mask.className = 'modal-mask page-mask yj-ch-mask';
  const modal = document.createElement('div');
  modal.className = 'modal yj-ch';
  const opponents = challengeOpponents(kind);
  modal.innerHTML = `
    <div class="m-head"><h3>${TITLE[kind]}</h3><span class="m-close">×</span></div>
    <div class="m-body">
      ${teamCardHtml(mySlots)}
      <p class="yj-gate-note">每队 ${RUNS[kind]} 场，总成绩 = ${opponents.length} 队等权平均。</p>
      <div class="yj-ch-prog"><i></i></div><div class="yj-ch-status">准备中…</div>
      <div class="yj-ch-result"></div>
      <div class="yj-ch-actions">
        ${collectEndpoint() ? '<button class="btn ghost yj-ch-board" type="button">胜率排行</button>' : ''}
        <button class="btn yj-ch-close" type="button">关闭</button>
      </div>
    </div>`;
  mask.appendChild(modal);
  document.body.appendChild(mask);
  let cancelled = false;
  const close = () => { cancelled = true; mask.remove(); };
  modal.querySelector('.m-close')!.addEventListener('click', close);
  modal.querySelector('.yj-ch-close')!.addEventListener('click', close);
  modal.querySelector('.yj-ch-board')?.addEventListener('click', () => openLeaderboard(kind));

  const bar = modal.querySelector('.yj-ch-prog i') as HTMLElement;
  const status = modal.querySelector('.yj-ch-status') as HTMLElement;
  const resultEl = modal.querySelector('.yj-ch-result') as HTMLElement;
  if (my.length === 0) {
    status.textContent = '红队至少需要 1 名武将：先在红队配好你的阵容，再来挑战。';
    return;
  }
  void runChallenge(my, opponents, RUNS[kind], (done, total, label) => {
    if (cancelled) return;
    bar.style.width = `${(100 * done) / total}%`;
    status.textContent = done < total ? `正在对打：${label}（${done + 1}/${total}）` : '完成';
  }).then((res) => {
    if (cancelled) return;
    resultEl.innerHTML = challengeResultHtml(res, opponents, lastRun[kind]);
    bindChallengeRows(resultEl);
    lastRun[kind] = { lineup: teamSummary(mySlots), result: res };
    status.textContent = '';
    send('challenge', {
      kind,
      red: teamSummary(mySlots),
      weighted: Number(f1(res.weighted.win)),
      victory: Number(f1(res.weighted.victory)),
      edge: Number(f1(res.weighted.edge)),
      defeat: Number(f1(res.weighted.defeat)),
      detail: res.rows.map((r) => `${r.name} ${f0(r.win)}｜${f0(r.defeat)}`).join('；'),
    });
  });
}

/** 排行榜一行（接收端 doGet?board=hot|yejiu 返回） */
export interface BoardRow {
  name: string;
  lineup: string;
  weighted: number;
  defeat: number;
  time: string;
}

/** 拉排行榜：接收端按加权胜率排好，每个「游戏名 + 阵容」只留最好一次 */
export async function fetchLeaderboard(kind: ChallengeKind): Promise<BoardRow[]> {
  const url = collectEndpoint();
  if (!url) return [];
  const res = await fetch(`${url}?board=${kind}`);
  const data = (await res.json()) as { ok?: boolean; rows?: BoardRow[] };
  return Array.isArray(data.rows) ? data.rows : [];
}

export function openLeaderboard(kind: ChallengeKind): void {
  document.querySelector('.yj-lb-mask')?.remove();
  const mask = document.createElement('div');
  mask.className = 'modal-mask page-mask yj-lb-mask';
  const modal = document.createElement('div');
  modal.className = 'modal yj-ch';
  const me = currentPlayer()?.name ?? '';
  modal.innerHTML = `
    <div class="m-head"><h3>胜率排行 · ${kind === 'hot' ? '挑战热门' : '挑战野韭'}</h3><span class="m-close">×</span></div>
    <div class="m-body">
      <div class="yj-lb-tabs"><button class="tagf ${kind === 'hot' ? 'on' : ''}" data-k="hot">挑战热门</button><button class="tagf ${kind === 'yejiu' ? 'on' : ''}" data-k="yejiu">挑战野韭</button></div>
      <div class="yj-ch-status">加载中…</div>
      <table class="yj-ch-table" hidden><thead><tr><th>#</th><th>玩家</th><th>阵容</th><th>加权胜率</th><th>被斩首</th></tr></thead><tbody></tbody></table>
    </div>`;
  mask.appendChild(modal);
  document.body.appendChild(mask);
  const close = () => mask.remove();
  modal.querySelector('.m-close')!.addEventListener('click', close);
  mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
  modal.querySelectorAll<HTMLButtonElement>('.yj-lb-tabs button').forEach((b) => {
    b.onclick = () => openLeaderboard(b.dataset.k as ChallengeKind);
  });
  const status = modal.querySelector('.yj-ch-status') as HTMLElement;
  const table = modal.querySelector('.yj-ch-table') as HTMLTableElement;
  fetchLeaderboard(kind)
    .then((rows) => {
      if (!rows.length) {
        status.textContent = '还没有成绩，来当第一名吧。';
        return;
      }
      status.textContent = `共 ${rows.length} 条（每个玩家的每套阵容只算最好一次）`;
      table.hidden = false;
      table.querySelector('tbody')!.innerHTML = rows
        .map((r, i) => `<tr class="${r.name === me ? 'yj-lb-me' : ''}"><td>${i + 1}</td><td>${esc(r.name)}</td><td class="yj-lb-lineup">${esc(r.lineup)}</td><td><b>${Number(r.weighted).toFixed(1)}</b></td><td>${Number(r.defeat).toFixed(1)}</td></tr>`)
        .join('');
    })
    .catch(() => {
      status.textContent = '排行榜暂时打不开（网络问题），稍后再试。';
    });
}
