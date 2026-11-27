/**
 * 野韭兵推 · 数据收集接收端（Google Apps Script）
 * ---------------------------------------------------------------------------
 * 用法：
 *   1. 新建一张 Google 表格 → 菜单「扩展程序」→「Apps Script」
 *   2. 把本文件全部内容粘进去（覆盖默认的 myFunction）→ 保存
 *   3. 右上角「部署」→「新建部署」→ 类型选「网页应用」
 *        执行身份：我（你自己）    谁可以访问：任何人
 *   4. 授权后复制「网页应用网址」（https://script.google.com/macros/s/…/exec），交给前端配置
 *
 * 网页会 POST 三种记录（JSON，Content-Type: text/plain）：
 *   type=user      首次登记游戏名
 *   type=battle    每次点「开始模拟」的双方配队与结果
 *   type=feedback  「结果符合预期吗？」反馈
 * 每种记录写进同名工作表（不存在会自动创建并写表头）。
 */

var MAX_CELL = 1000;
/**
 * 表格 ID：网址 docs.google.com/spreadsheets/d/<这一段>/edit。
 * 留空 = 用「扩展程序 → Apps Script」打开时绑定的那张表；独立脚本（script.new 建的）必须填。
 */
var SHEET_ID = '';

var SHEETS = {
  user: {
    name: '玩家登记',
    cols: ['时间', '游戏名', '区服', '客户端ID', '网页版本', '设备'],
    row: function (d) { return [now(), d.name, d.server, d.clientId, d.version, d.ua]; },
  },
  battle: {
    name: '配队记录',
    cols: ['时间', '游戏名', '区服', '红队（我方）', '蓝队（对手）', '结果', '回合数', '红队剩余兵力', '蓝队剩余兵力', '种子', '客户端ID', '网页版本'],
    row: function (d) {
      return [now(), d.name, d.server, d.red, d.blue, d.result, d.rounds, d.redTroops, d.blueTroops, d.seed, d.clientId, d.version];
    },
  },
  challenge: {
    name: '挑战记录',
    cols: ['时间', '游戏名', '区服', '类型', '我方阵容', '加权胜率', '斩首胜', '优势平', '被斩首', '逐队明细', '客户端ID', '网页版本'],
    row: function (d) {
      return [now(), d.name, d.server, d.kind, d.red, d.weighted, d.victory, d.edge, d.defeat, d.detail, d.clientId, d.version];
    },
  },
  feedback: {
    name: '反馈',
    cols: ['时间', '游戏名', '区服', '是否符合预期', '留言', '最近一局红队', '最近一局蓝队', '最近一局结果', '客户端ID', '网页版本', '设备'],
    row: function (d) {
      return [now(), d.name, d.server, d.verdict, d.comment, d.red, d.blue, d.result, d.clientId, d.version, d.ua];
    },
  },
};

function doPost(e) {
  var lock = LockService.getScriptLock();
  lock.tryLock(10000);
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var def = SHEETS[d.type];
    if (!def) return reply({ ok: false, error: 'unknown type' });
    var ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
    var sh = ss.getSheetByName(def.name) || ss.insertSheet(def.name);
    if (sh.getLastRow() === 0) {
      sh.appendRow(def.cols);
      sh.setFrozenRows(1);
    }
    sh.appendRow(def.row(d).map(clean));
    return reply({ ok: true });
  } catch (err) {
    return reply({ ok: false, error: String(err) });
  } finally {
    lock.releaseLock();
  }
}

/**
 * GET：
 *   ?board=hot|yejiu → 胜率排行（只公开 游戏名 / 阵容 / 加权胜率 / 被斩首 / 时间；每个「游戏名+阵容」只留最好一次，前 50）
 *   无参数            → 一句话，确认部署成功
 * 其余数据（区服、客户端ID、设备、配队记录、反馈）一律不对外。
 */
function doGet(e) {
  var board = e && e.parameter && e.parameter.board;
  if (board !== 'hot' && board !== 'yejiu') {
    return ContentService.createTextOutput('野韭兵推数据接收端：运行正常');
  }
  var ss = SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEETS.challenge.name);
  if (!sh || sh.getLastRow() < 2) return reply({ ok: true, rows: [] });
  var values = sh.getRange(2, 1, sh.getLastRow() - 1, 9).getValues();
  var best = {};
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (String(r[3]) !== board) continue;
    var key = r[1] + '\u0001' + r[4];
    var w = Number(r[5]) || 0;
    if (!best[key] || w > best[key].weighted) {
      best[key] = { name: String(r[1]), lineup: String(r[4]), weighted: w, defeat: Number(r[8]) || 0, time: String(r[0]) };
    }
  }
  var rows = Object.keys(best).map(function (k) { return best[k]; });
  rows.sort(function (a, b) { return b.weighted - a.weighted; });
  return reply({ ok: true, rows: rows.slice(0, 50) });
}

function now() {
  return Utilities.formatDate(new Date(), 'Asia/Shanghai', 'yyyy-MM-dd HH:mm:ss');
}

/** 截断超长文本；以 = + - @ 开头的值加单引号，防止被当成表格公式执行 */
function clean(v) {
  if (v === undefined || v === null) return '';
  if (typeof v === 'number') return v;
  var s = String(v).slice(0, MAX_CELL);
  return /^[=+\-@]/.test(s) ? "'" + s : s;
}

function reply(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}
