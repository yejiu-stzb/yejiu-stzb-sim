/**
 * 野韭版 · 一键挑战（用户 2026-11-27）
 * ---------------------------------------------------------------------------
 *  - 「挑战热门」：红队（我方当前配置）对 2026-11 主流对手池 14 队逐一对打，给逐队胜率 + 等权加权胜率；
 *  - 「挑战野韭」：对作者本人的「野韭·」阵容（50 级）逐一对打；
 *  - 两种成绩都会（接了表格时）记一条 `challenge`，并可打开「胜率排行」（表格汇总，按加权胜率排）。
 *
 * 口径与本地批量脚本 `scripts/local_batch.mts` 一致：网页胜率 = 斩首胜 + 优势平；被斩首单列；
 * 双方典藏战法按 15 级觉醒；对手士气 120、常规赛季。主流对手池是 40 级，野韭阵容是 50 级（预设里就是这么存的）。
 */
import type { General } from '../src/engine/types';
import { AWAKEN15_OPS } from '../src/data/awakened15';
import { buildGeneralForSlot } from './deputy';
import { loadHotPresets } from './hotPresets';
import type { TeamPreset } from './presetStore';
import type { SlotState } from './teamEditor';
import { simulateWinRateAsync } from './winRate';
import { collectEndpoint, currentPlayer, send, teamSummary } from './collect';

export type ChallengeKind = 'hot' | 'yejiu';

const POS: General['position'][] = ['大营', '中军', '前锋'];
const RUNS: Record<ChallengeKind, number> = { hot: 300, yejiu: 600 };
const TITLE: Record<ChallengeKind, string> = { hot: '挑战热门 · 2026-11 主流 14 队', yejiu: '挑战野韭 · 作者实战阵容（50 级）' };

/** 对手清单：热门 = 内置主流对手池（hot-yj-主流…/测敌…），野韭 = 「野韭·」开头的几套（2026-12-03 起 4 套，含庞统队） */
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
    rows.push({ name: o.name, victory: pct(s.victory), edge: pct(s.edgeDraw), win: pct(s.victory + s.edgeDraw), defeat: pct(s.defeat) });
  }
  onProgress?.(opponents.length, opponents.length, '');
  const avg = (k: keyof Omit<ChallengeRow, 'name'>) => rows.reduce((a, r) => a + r[k], 0) / Math.max(1, rows.length);
  return { rows, weighted: { name: '加权', win: avg('win'), victory: avg('victory'), edge: avg('edge'), defeat: avg('defeat') } };
}

const f1 = (n: number) => n.toFixed(1);
const f0 = (n: number) => n.toFixed(0);
function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

function rowHtml(r: ChallengeRow, strong = false): string {
  const tone = r.win >= 60 ? 'good' : r.win < 40 ? 'bad' : '';
  return `<tr class="${strong ? 'yj-ch-total' : ''}"><td>${esc(r.name)}</td><td class="${tone}"><b>${strong ? f1(r.win) : f0(r.win)}</b><span>（${strong ? f1(r.victory) : f0(r.victory)}＋${strong ? f1(r.edge) : f0(r.edge)}）</span></td><td>${strong ? f1(r.defeat) : f0(r.defeat)}</td></tr>`;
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
      <p class="yj-gate-note">我方：${esc(teamSummary(mySlots) || '（红队为空）')}<br>每队 ${RUNS[kind]} 场，网页胜率 = 斩首胜＋优势平；加权 = ${opponents.length} 队等权平均。</p>
      <div class="yj-ch-prog"><i></i></div><div class="yj-ch-status">准备中…</div>
      <table class="yj-ch-table" hidden><thead><tr><th>对手</th><th>网页胜率（斩首胜＋优势平）</th><th>被斩首</th></tr></thead><tbody></tbody></table>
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
  const table = modal.querySelector('.yj-ch-table') as HTMLTableElement;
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
    table.hidden = false;
    table.querySelector('tbody')!.innerHTML = rowHtml(res.weighted, true) + res.rows.map((r) => rowHtml(r)).join('');
    status.textContent = `加权胜率 ${f1(res.weighted.win)}%`;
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
