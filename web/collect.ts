/**
 * 野韭版 · 玩家登记 / 配队记录 / 反馈
 * ---------------------------------------------------------------------------
 * 用户 2026-11-27：使用前必须先填游戏名；使用时记录配队与结果；加一个「结果符合预期吗？」反馈按钮。
 *
 * 数据发到 `web/data/collect_config.json` 的 `endpoint`（Google Apps Script 网页应用，
 * 接收端代码见 `docs/yejiu/google-apps-script.gs`）。endpoint 为空时：照常要求填名，但不发送任何数据。
 * 发送用 `mode:'no-cors'` + `text/plain`：Apps Script 不回 CORS 头，这是静态站唯一稳定的写法（拿不到回执，失败静默）。
 *
 * 门禁只在前端，懂技术的人能绕过，也能乱填名字——这是静态站的天然限制，页面上不承诺「强制」。
 */
import cfg from './data/collect_config.json';
import type { BattleReport } from '../src/engine/types';
import { SKILL_REGISTRY } from '../src/data/skills';
import { getHeroById } from './heroes';
import { SITE_VERSION } from './changelog';
import type { SlotState } from './teamEditor';

const KEY = 'yejiu-player-v1';
const NAME_MAX = 20;

export interface PlayerInfo {
  name: string;
  server: string;
  clientId: string;
}

interface LastBattle {
  red: string;
  blue: string;
  result: string;
}

let lastBattle: LastBattle | null = null;

/**
 * 回头用户判定（用户 2026-11-27）：「符合预期吗」只对**隔天回来、长期使用**的人有价值——
 * 第一次来玩一玩的人还没拿实战对照过，不打扰他们。
 *   - 本机记录访问过的日期（最多 30 个）和每天的模拟次数；
 *   - 在**不同的 RETURN_DAYS 天**里用过、且累计模拟 ≥ MIN_SIMS 次，才算回头用户：显示「反馈」按钮；
 *   - 回头用户每次回来，本次第一局模拟后轻提示一次，问的是**上一次来时测的那套**实战打下来怎么样；
 *     同一天只提示一次。
 */
const VISIT_KEY = 'yejiu-visits-v1';
export const RETURN_DAYS = 2;
export const MIN_SIMS = 3;

interface VisitLog {
  days: string[];
  sims: number;
  /** 上一次来访（今天以前）最后一局，回头时拿来问 */
  prevBattle: LastBattle | null;
  /** 本次（今天）最后一局，跨天后变成 prevBattle */
  todayBattle: LastBattle | null;
  todayKey: string;
  promptedDay: string;
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function readVisits(): VisitLog {
  const empty: VisitLog = { days: [], sims: 0, prevBattle: null, todayBattle: null, todayKey: '', promptedDay: '' };
  try {
    const raw = storage()?.getItem(VISIT_KEY);
    return raw ? { ...empty, ...(JSON.parse(raw) as Partial<VisitLog>) } : empty;
  } catch {
    return empty;
  }
}

function writeVisits(v: VisitLog): void {
  try {
    storage()?.setItem(VISIT_KEY, JSON.stringify(v));
  } catch {
    /* 存储不可用：按首次来访处理，不弹反馈 */
  }
}

/** 进站记一次访问；跨天时把昨天的最后一局滚成「上次测的」 */
export function noteVisit(): VisitLog {
  const v = readVisits();
  const t = today();
  if (v.todayKey !== t) {
    if (v.todayBattle) v.prevBattle = v.todayBattle;
    v.todayBattle = null;
    v.todayKey = t;
  }
  if (!v.days.includes(t)) v.days = [...v.days, t].slice(-30);
  writeVisits(v);
  return v;
}

export function isReturningUser(v: VisitLog = readVisits()): boolean {
  return v.days.length >= RETURN_DAYS && v.sims >= MIN_SIMS;
}

export function collectEndpoint(): string {
  return String((cfg as { endpoint?: string }).endpoint ?? '').trim();
}

function storage(): Storage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}

export function loadPlayer(): PlayerInfo | null {
  try {
    const raw = storage()?.getItem(KEY);
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<PlayerInfo>;
    if (!p.name || !String(p.name).trim()) return null;
    return { name: String(p.name), server: String(p.server ?? ''), clientId: String(p.clientId ?? newClientId()) };
  } catch {
    return null;
  }
}

function savePlayer(p: PlayerInfo): void {
  try {
    storage()?.setItem(KEY, JSON.stringify(p));
  } catch {
    /* 存储不可用：本次会话内仍可用，下次进入再填 */
  }
}

function newClientId(): string {
  const c = (globalThis as { crypto?: Crypto }).crypto;
  if (c?.randomUUID) return c.randomUUID();
  return `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

let session: PlayerInfo | null = null;
export function currentPlayer(): PlayerInfo | null {
  return session ?? loadPlayer();
}

/** 发送一条记录（endpoint 为空 / 无 fetch 时直接跳过） */
export function send(type: 'user' | 'battle' | 'feedback' | 'challenge', data: Record<string, unknown>): void {
  const url = collectEndpoint();
  if (!url || typeof fetch === 'undefined') return;
  const p = currentPlayer();
  const body = JSON.stringify({
    type,
    name: p?.name ?? '',
    server: p?.server ?? '',
    clientId: p?.clientId ?? '',
    version: SITE_VERSION,
    ua: typeof navigator === 'undefined' ? '' : navigator.userAgent.slice(0, 160),
    ...data,
  });
  fetch(url, { method: 'POST', mode: 'no-cors', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body }).catch(() => {
    /* 静默：网络问题不打扰使用 */
  });
}

/** 一队的可读摘要：「甘宁【及锋而试·汜水关】长枪兵(列阵/利刃) 40级2红 / …」 */
export function teamSummary(slots: SlotState[]): string {
  return slots
    .filter((s) => s?.heroId)
    .map((s) => {
      const hero = getHeroById(s.heroId!);
      const skills = (s.extraSkillIds ?? []).map((id) => SKILL_REGISTRY[id]?.name ?? id).join('·');
      const troop = s.secondaryTroop ? `${s.secondaryTroop}${s.secondaryTraits?.length ? `(${s.secondaryTraits.join('/')})` : ''}` : '';
      return `${hero?.name ?? s.heroId}【${skills}】${troop} ${s.level}级${s.redness}红`;
    })
    .join(' / ');
}

const RESULT_TEXT: Record<string, string> = { win: '红队胜', loss: '蓝队胜', draw: '平局' };

/** 每次「开始模拟」后调用：记录双方配队与结果 */
export function logBattle(red: SlotState[], blue: SlotState[], report: BattleReport): void {
  if (!collectEndpoint()) return;
  const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);
  lastBattle = { red: teamSummary(red), blue: teamSummary(blue), result: RESULT_TEXT[report.result] ?? report.result };
  const v = noteVisit();
  v.sims += 1;
  v.todayBattle = lastBattle;
  const shouldPrompt = isReturningUser(v) && !!v.prevBattle && v.promptedDay !== v.todayKey;
  if (shouldPrompt) v.promptedDay = v.todayKey;
  writeVisits(v);
  syncFeedbackButton();
  if (shouldPrompt) setTimeout(() => showReturnPrompt(), 1500);
  send('battle', {
    ...lastBattle,
    rounds: report.rounds,
    redTroops: sum(report.finalMyTroops),
    blueTroops: sum(report.finalEnemyTroops),
    seed: report.seed,
  });
}

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

const NOTICE = '为了统计各配队的实战强度、改进模拟器，使用前请填写游戏名。我们会记录：游戏名、区服（选填）、你在本站的配队与模拟结果、你主动提交的反馈；仅用于汇总统计。「一键挑战」的成绩会以游戏名和阵容显示在胜率排行榜上，其余记录不公开。';

/**
 * 首次进入：没有登记过游戏名就弹出登记框（不能关闭，填了才能用）。
 * 已登记 → 什么都不做。`force` = 用于「修改游戏名」入口。
 */
export function ensurePlayer(force = false): void {
  // 没配置接收端（表格还没接上）就不弹登记框：名字填了也存不下来，不该让用户白填
  if (!collectEndpoint()) return;
  const existing = loadPlayer();
  if (existing && !force) {
    session = existing;
    return;
  }
  document.querySelector('.yj-gate-mask')?.remove();
  const mask = document.createElement('div');
  mask.className = 'modal-mask page-mask yj-gate-mask';
  const modal = document.createElement('div');
  modal.className = 'modal yj-gate';
  modal.innerHTML = `
    <div class="m-head"><h3>野韭兵推 · 玩家登记</h3>${force ? '<span class="m-close">×</span>' : ''}</div>
    <div class="m-body">
      <p class="yj-gate-note">${NOTICE}</p>
      <label class="yj-field"><span>游戏名<b>*</b></span>
        <input class="yj-name" maxlength="${NAME_MAX}" placeholder="率土之滨里的名字" value="${esc(existing?.name ?? '')}" /></label>
      <label class="yj-field"><span>区服</span>
        <input class="yj-server" maxlength="${NAME_MAX}" placeholder="选填，如 X1234" value="${esc(existing?.server ?? '')}" /></label>
      <div class="yj-err"></div>
      <button class="btn yj-submit">进入模拟器</button>
    </div>`;
  mask.appendChild(modal);
  document.body.appendChild(mask);
  const nameEl = modal.querySelector('.yj-name') as HTMLInputElement;
  const serverEl = modal.querySelector('.yj-server') as HTMLInputElement;
  const err = modal.querySelector('.yj-err') as HTMLElement;
  const submit = () => {
    const name = nameEl.value.replace(/\s+/g, ' ').trim().slice(0, NAME_MAX);
    if (name.length < 1) {
      err.textContent = '请先填写游戏名';
      nameEl.focus();
      return;
    }
    const p: PlayerInfo = { name, server: serverEl.value.trim().slice(0, NAME_MAX), clientId: existing?.clientId ?? newClientId() };
    session = p;
    savePlayer(p);
    send('user', {});
    mask.remove();
    syncPlayerTag();
  };
  modal.querySelector('.yj-submit')!.addEventListener('click', submit);
  nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') submit(); });
  modal.querySelector('.m-close')?.addEventListener('click', () => mask.remove());
  setTimeout(() => nameEl.focus(), 0);
}

/** 「结果符合预期吗？」反馈框 */
export function openFeedback(): void {
  document.querySelector('.yj-fb-mask')?.remove();
  const mask = document.createElement('div');
  mask.className = 'modal-mask page-mask yj-fb-mask';
  const modal = document.createElement('div');
  modal.className = 'modal yj-gate';
  // 优先问「上次来时测的那套」——那套他们可能已经拿去实战打过了
  const v = readVisits();
  const lb = v.prevBattle ?? lastBattle;
  const which = v.prevBattle ? '上次来时测的' : '最近一局';
  modal.innerHTML = `
    <div class="m-head"><h3>实战打下来，符合预期吗？</h3><span class="m-close">×</span></div>
    <div class="m-body">
      ${lb ? `<p class="yj-gate-note">${which}：模拟 ${esc(lb.result)}<br>红：${esc(lb.red)}<br>蓝：${esc(lb.blue)}</p>` : '<p class="yj-gate-note">还没有模拟记录，也可以直接留言。</p>'}
      <div class="yj-verdict">
        <button class="btn yj-v" data-v="符合">👍 符合预期</button>
        <button class="btn yj-v" data-v="不符合">👎 和实战不一样</button>
      </div>
      <label class="yj-field"><span>说说哪里不一样（选填）</span>
        <textarea class="yj-comment" maxlength="500" rows="3" placeholder="例如：实战这队基本无损吃甘宁流氓，模拟只有 35%"></textarea></label>
      <div class="yj-err"></div>
      <button class="btn yj-submit">提交反馈</button>
    </div>`;
  mask.appendChild(modal);
  document.body.appendChild(mask);
  let verdict = '';
  modal.querySelectorAll<HTMLButtonElement>('.yj-v').forEach((b) => {
    b.onclick = () => {
      verdict = b.dataset.v ?? '';
      modal.querySelectorAll('.yj-v').forEach((x) => x.classList.toggle('on', x === b));
    };
  });
  const close = () => mask.remove();
  modal.querySelector('.m-close')!.addEventListener('click', close);
  mask.addEventListener('click', (e) => { if (e.target === mask) close(); });
  modal.querySelector('.yj-submit')!.addEventListener('click', () => {
    const comment = (modal.querySelector('.yj-comment') as HTMLTextAreaElement).value.trim();
    if (!verdict && !comment) {
      (modal.querySelector('.yj-err') as HTMLElement).textContent = '选一个「符合 / 不一样」，或写一句留言';
      return;
    }
    send('feedback', { verdict, comment, red: lb?.red ?? '', blue: lb?.blue ?? '', result: lb?.result ?? '' });
    modal.querySelector('.m-body')!.innerHTML = '<p class="yj-gate-note">收到，谢谢！这些反馈会用来校准模拟器。</p>';
    setTimeout(close, 1200);
  });
}

/** 右下角浮动「反馈」按钮 + 左下角「玩家：xxx（修改）」 */
export function mountCollectUi(): void {
  if (!collectEndpoint()) return;
  noteVisit();
  syncFeedbackButton();
  syncPlayerTag();
}

/** 「反馈」按钮：只有回头用户才出现（第一次来玩的人看不到） */
function syncFeedbackButton(): void {
  const show = isReturningUser();
  let b = document.querySelector<HTMLButtonElement>('.yj-fb-btn');
  if (!show) {
    b?.remove();
    return;
  }
  if (!b) {
    b = document.createElement('button');
    b.className = 'yj-fb-btn';
    b.type = 'button';
    b.textContent = '反馈';
    b.title = '上次测的阵容，实战打下来符合预期吗？';
    b.onclick = () => openFeedback();
    document.body.appendChild(b);
  }
}

/** 回头用户本次第一局后的轻提示（不挡操作，8 秒自动消失） */
function showReturnPrompt(): void {
  if (document.querySelector('.yj-return-tip')) return;
  const tip = document.createElement('div');
  tip.className = 'yj-return-tip';
  tip.innerHTML = '欢迎回来！上次测的那套，实战打下来符合预期吗？<button type="button">去反馈</button><i>×</i>';
  tip.querySelector('button')!.addEventListener('click', () => { tip.remove(); openFeedback(); });
  tip.querySelector('i')!.addEventListener('click', () => tip.remove());
  document.body.appendChild(tip);
  setTimeout(() => tip.remove(), 8000);
}

function syncPlayerTag(): void {
  const p = currentPlayer();
  let tag = document.querySelector<HTMLButtonElement>('.yj-player-tag');
  if (!p) {
    tag?.remove();
    return;
  }
  if (!tag) {
    tag = document.createElement('button');
    tag.className = 'yj-player-tag';
    tag.type = 'button';
    tag.title = '点击修改游戏名';
    tag.onclick = () => ensurePlayer(true);
    document.body.appendChild(tag);
  }
  tag.textContent = `玩家：${p.name}`;
}
