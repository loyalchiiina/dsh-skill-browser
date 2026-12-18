// dsh-skill-browser - host half.
// Serves a JSON API for the client panel: skill library scanning (root is
// user-configurable per machine - see detectRoot), category tree, Chinese
// one-liners, full SKILL.md bodies, and the skill-failure ledger engine.
// Pure host service; visual work lives in lib/client.js.
// v1.7.0/1.7.1/1.7.2/1.7.3 rebuild (2026-09-12):
//   - POST /toggle {dir, disable?} -> setSkillDisabled on one skill.
//   - POST /toggle-batch {dirs:[...]} | {category}, disable? -> batch toggling.
//   - GET /skills now carries `ui` (lib/zh.js UI_TEXT) and per-skill `disabled`.
import { existsSync, readFileSync, mkdirSync, writeFileSync, appendFileSync, readdirSync, unlinkSync, statSync, realpathSync } from "node:fs";
import { join, dirname, basename } from "node:path";
import { homedir } from "node:os";
import { spawn, execFileSync } from "node:child_process";

// ── v1.9.4 热加载：子模块走「带版本查询串的动态 import」 ───────────────
// 首次加载 RELOAD_V 为空串（等价静态 import）；/reload 用 ?v=<ts> 重新导入本
// 模块时，RELOAD_V 跟着变成 ?v=<ts>，五个子模块也一并换新，而不是命中 ESM
// 缓存里的旧代码。解构出来的仍是原来的裸标识符，下游调用点一个都不用改。
var RELOAD_V = new URL(import.meta.url).search || "";
var scanMod = await import("./scan.js" + RELOAD_V);
var lwMod = await import("./ledger-writer.js" + RELOAD_V);
var lsMod = await import("./ledger-stats.js" + RELOAD_V);
var zhMod = await import("./zh.js" + RELOAD_V);
var grMod = await import("./groups.js" + RELOAD_V);
var kwMod = await import("./keyword-groups.js" + RELOAD_V);
var suMod = await import("./selfupdate.js" + RELOAD_V);

var scanSkills = scanMod.scanSkills, categoriesMeta = scanMod.categoriesMeta,
  readSkillBody = scanMod.readSkillBody, parseLedgerTable = scanMod.parseLedgerTable,
  parseLedgerDetail = scanMod.parseLedgerDetail, findLedgerFile = scanMod.findLedgerFile,
  readLedgerAtPath = scanMod.readLedgerAtPath, ledgerDefaultPath = scanMod.ledgerDefaultPath,
  setSkillDisabled = scanMod.setSkillDisabled;
var createLedgerState = lwMod.createLedgerState, setLedgerRoot = lwMod.setLedgerRoot,
  setLedgerPath = lwMod.setLedgerPath, recordSkillResult = lwMod.recordSkillResult,
  reportFailure = lwMod.reportFailure, flushNow = lwMod.flushNow,
  initializeLedger = lwMod.initializeLedger, ledgerFilePath = lwMod.ledgerFilePath,
  autoLogFilePath = lwMod.autoLogFilePath, readAutoLog = lwMod.readAutoLog,
  autoLogStat = lwMod.autoLogStat, readAutoLogTail = lwMod.readAutoLogTail;
var buildStats = lsMod.buildStats;
var ZH = zhMod.ZH, UI_TEXT = zhMod.UI_TEXT;
var listGroups = grMod.listGroups, createGroup = grMod.createGroup,
  renameGroup = grMod.renameGroup, deleteGroup = grMod.deleteGroup,
  moveGroup = grMod.moveGroup, assignSkill = grMod.assignSkill,
  assignSkills = grMod.assignSkills, aiClassify = grMod.aiClassify,
  applyPlan = grMod.applyPlan, aiCover = grMod.aiCover, storePath = grMod.storePath,
  describeModelRoute = grMod.describeModelRoute;
var keywordClassify = kwMod.keywordClassify;

// ── v2.0.0 MCP 管理子模块（同样走 RELOAD_V 热加载） ──
var mcpMod = await import("./mcp.js" + RELOAD_V);
var collectMcp = mcpMod.collectMcp, setMcpEnabled = mcpMod.setMcpEnabled,
  reconnectMcp = mcpMod.reconnectMcp, disconnectMcp = mcpMod.disconnectMcp,    // v2.2.29
    recordMcpCall = mcpMod.recordMcpCall,
  getMcpStats = mcpMod.getMcpStats, clearMcpStats = mcpMod.clearMcpStats,
  exportMcp = mcpMod.exportMcp,
  detectMcpResidue = mcpMod.detectMcpResidue, cleanMcpResidue = mcpMod.cleanMcpResidue,
  scanLocalMcp = mcpMod.scanLocalMcp, mcpAiDiagnose = mcpMod.mcpAiDiagnose, mcpAiFixApply = mcpMod.mcpAiFixApply,
  uninstallMcp = mcpMod.uninstallMcp, installMcp = mcpMod.installMcp; // v2.0.6: 从 profile 补丁文件里新增一条 MCP
  // v2.2.16: 按对话逐项屏蔽/开启单个 MCP（只遮 loader 工具，不杀进程）
  var getSessionMcpState = mcpMod.getSessionMcpState, setSessionMcpEnabled = mcpMod.setSessionMcpEnabled,
    dropSessionMcpState = mcpMod.dropSessionMcpState, listLoaderTools = mcpMod.listLoaderTools,
    applySessionDefaults = mcpMod.applySessionDefaults;   // v2.2.16: 新对话默认全关
var marketMod = await import("./market.js" + RELOAD_V);
var buildMarket = marketMod.buildMarket, MARKET_CATS = marketMod.MARKET_CATS, fetchRegistry = marketMod.fetchRegistry, warmMarketCache = marketMod.warmMarketCache; // v2.0.6: MCP 市场（v2.2.11 加 warmMarketCache）

var PREFIX = "/dsh-skill-browser";
export var VERSION = "2.3.4";
// ── v2.2.50 退出并重启（仅桌面端）───────────────────────────────────
// 官方桌面端把「内核自己退出」一律当致命故障：app.asar/lib/main.js 里
// child.once("close") 无论退出码都调用 this.fail()，会弹「应用无法使用」
// 恢复框。所以插件绝不能让内核自己 exit，也不能直接 taskkill 内核。
// 可行姿势反过来：先优雅关掉 Electron 主进程（界面壳）→ 内核收到 IPC
// 断开后自己收尾 → 主进程一死就没有任何东西能弹恢复框 → 由 detached 的
// powershell 等老进程真的消失、端口释放，再拉起同一个 exe。
// 参考开源实现：foreee/dsh-app-restart、taoziliyouchong/dsh-reload-buttons（MIT）。
// v2.2.51：日志与脚本一律落在「本插件自己的数据根」下（ownDataRoot()），
// 绝不写死 ~/.dsh —— 那是 NEXT 的根；官方版下会把日志写进对面那套，排查时看不到自己的记录。
function restartLogPath() { return join(ownDataRoot(), "data", "dsh-skill-browser", "restart.log"); }
function restartStage2Path() { return join(ownDataRoot(), "data", "dsh-skill-browser", "restart-stage2.ps1"); }

// 取某个 PID 的命令行。绝不用 Get-CimInstance：本机实测它不管 PID 存不存在都固定卡 10 秒
// （WMI 服务侧慢），会让点击「退出并重启」后干等 10 秒。改用 tasklist 的老牌 /fo list /v，几十毫秒返回。
function winCommandLine(pid) {
  try {
    var out = (execFileSync("tasklist.exe", ["/fo", "list", "/v", "/fi", "PID eq " + pid], { timeout: 4000, windowsHide: true }) || "").toString("utf8");
    var mm = out.match(/命令行:?\s*([\s\S]*?)(\r?\n[A-Za-z\u4e00-\u9fa5][^\r\n:]*:|\s*$)/);
    if (!mm) mm = out.match(/Command Line:?\s*([\s\S]*?)(\r?\n[A-Za-z][^\r\n:]*:|\s*$)/i);
    return mm ? mm[1].trim() : "";
  } catch (e) { return ""; }
}

// ── v2.2.51 「本次内核到底用哪个数据根」零延迟判定 ──────────────────
// 背景（2026-11-28 用户实测事故）：本机同时装了官方版(DATA_ROOT=.dsh-official)与
// DSH NEXT(DATA_ROOT=.dsh)，两边都有名为 desktop 的 profile、都挂着本插件。
// v2.2.50 曾以为顶层有个 DOCS_ROOT 变量可用 —— 实际全文件只有 typeof 判断那一处，
// 它永远是 undefined，于是退回「按插件目录反查根」；万一两套客户端都把插件链接进来
// （或某一侧缺链接），就会认错根 → 重启到另一套的 desktop。
// 正解：内核自己就把答案写在环境变量里（子进程一律继承），且是零成本读取：
//   DSH_HOME       = 本次内核的数据根（= DATA_ROOT）
//   DSH_PROFILE_DIR= 本次内核真正加载的 profile 绝对路径（最权威）
// 所以顺序改成：DSH_PROFILE_DIR → DSH_HOME + <profile 名> → 环境变量 DATA_ROOT → 目录反查。
function envDataRoots() {
  var out = [];
  var pick = function (v) {
    var s = String(v || "").trim().replace(/^"|"$/g, "");
    if (!s) return;
    if (/^[a-z]+:\/\//i.test(s)) return;
    if (s.indexOf("/") < 0 && s.indexOf("\\") < 0) return;
    if (out.indexOf(s) < 0) out.push(s);
  };
  pick(process.env.DSH_HOME);
  pick(process.env.DSH_DATA_DIR);
  pick(process.env.DATA_ROOT);
  pick(process.env.DSH_DOCS_ROOT);
  return out;
}

// 本次内核加载的 profile 绝对路径（零延迟；无则返回 ""）
function envProfileDir() {
  var p = String(process.env.DSH_PROFILE_DIR || "").trim().replace(/^"|"$/g, "");
  if (!p) return "";
  try { if (!statSync(p).isDirectory()) return ""; } catch (e) { return ""; }
  return p;
}

// 「本插件自己的数据根」= 日志/config/origin 这类文件该落的地方。
// 绝不写死 ~/.dsh —— 那是 NEXT 的根，官方版下会写错地方（本次事故的日志就落到对面去了）。
// 顺序：环境变量里的真实根 → profile 目录上推两级（<根>\profiles\<名> → <根>）→ ~/.dsh-official → ~/.dsh。
function ownDataRoot() {
  var roots = envDataRoots();
  if (roots.length) return roots[0];
  var pd = envProfileDir();
  if (pd) {
    var up1 = dirname(pd);
    if (String(up1).toLowerCase().slice(-9) === "\\profiles") return dirname(up1);
    return up1;
  }
  return join(homedir(), ".dsh-official");
}

// 两个 Windows 路径是否指向同一处（不区分大小写；先做一次 realpath 折叠 junction/符号链接）
function samePath(a, b) {
  if (!a || !b) return false;
  var na = a, nb = b;
  try { na = realpathSync(a); } catch (e1) { na = a; }
  try { nb = realpathSync(b); } catch (e2) { nb = b; }
  return String(na).replace(/[\\\/]+/g, "\\").replace(/\\+$/, "").toLowerCase() ===
         String(nb).replace(/[\\\/]+/g, "\\").replace(/\\+$/, "").toLowerCase();
}

// ── v2.2.54 环境卫生自检（方案 C，2026-11-28 用户拍板）─────────────────
// 背景：官方桌面端起内核时是 spawn(process.execPath, [...], { env: desktopNodeEnvironment(...) })
// （app.asar/lib/main.js L16206 + L15961），也就是「内核继承谁的环境，取决于谁把它拉起来的」。
// 危险形态：
//   ELECTRON_RUN_AS_NODE=1 被**别的壳**继承 → 用本 exe 去拉 Electron 应用时，对方按纯 Node 解释器跑，静默退出（无窗口无报错）；
//   DSH_HOME / DSH_PROFILE_DIR 指向另一套客户端的数据根 → 重启后回到「另一套的 profile」；
//   Node 注入变量（NODE_OPTIONS 等）→ 直接把内核变成调试/预加载模式。
// 本插件只在内核跑起来之后才被加载，所以**无法阻止第一次被污染的启动**（那是拉起者的事），
// 但可以在内核睁眼的第一时间把这件事喊出来，并给一键自愈（/restart-app 会全清再拉起）。
//
// 🔴 v2.2.54 判据铁律（2026-11-28 实测踩到误报后定）：**只按「与实际不符」报，绝不按「变量存在」报**。
//   实测：官方内核进程自己的环境里就有 ELECTRON_RUN_AS_NODE=1（desktopNodeEnvironment 主动加的，
//   这是它此刻正确运行的方式），若照「存在即报」来判，每一次正常启动都会亮红条 = 提示彻底沦为噪音。
//   同理 DSH_HOME / DSH_PROFILE / DSH_PROFILE_DIR 与真实 profile 一致时也是正常配置（加固启动器就这么设）。
//   所以判据一律收敛成三条客观事实：
//     ① 变量值与内核真正在用的那一套对不上（DSH_* 类，路径比较用 samePath 折叠 junction/大小写）；
//     ② DSH_HOME 与 DSH_PROFILE_DIR 互相对不上（自相矛盾 = 被另一套客户端拉起来的物证）；
//     ③ 会把本 exe 变成「纯 Node 解释器」的 ELECTRON_RUN_AS_NODE —— 仅当本进程**没有被 Electron 主进程
//        直接当子进程拉起**（ppid ≤ 0 或 ppid === 自身）时才成立；正常桌面端本进程的父级就是 Electron 主进程，
//        该变量由 desktopNodeEnvironment 主动注入，属正常，不报。
// 不写死任何客户端名，社区 fork 同样适用。
var ENV_KEYS = [
  { name: "ELECTRON_RUN_AS_NODE", kind: "electron-node" },
  { name: "ELECTRON_NO_ATTACH_CONSOLE", kind: "danger" },
  { name: "ELECTRON_ENABLE_LOGGING", kind: "danger" },
  { name: "NODE_OPTIONS", kind: "nodeOptions" },
  { name: "NODE_ENV", kind: "warn" },
  { name: "DSH_HOME", kind: "root" },
  { name: "DSH_PROFILE_DIR", kind: "profileDir" },
  { name: "DSH_PROFILE", kind: "profileName" },
  { name: "DSH_DATA_DIR", kind: "root" },
  { name: "DSH_DOCS_ROOT", kind: "root" }
];
// ── v2.3.2 NODE_OPTIONS 按值分级 + 来源定位（2026-12-06 用户反馈后重写）──────
// 旧判据「存在即 danger」把 --max-http-header-size=131072 这类纯调参照「预加载/调试注入」报红，
// 而该值往往写在 HKCU\Environment（用户级持久环境变量）里 —— 重启只清进程副本，注册表值不动，
// 于是下次从桌面/开始菜单启动又继承回来，用户会误以为「重启没用 / 客户端坏了」而反复重启。
// 新判据分两层：
//   ① 按值分级：只有真正改变启动行为的 flag（--require/-r/--loader/--inspect/--experimental-*）才报；
//      纯调参（--max-*-size / --stack-size / --no-warnings 等）静默放行；
//   ② 按来源给修法：注册表持久值 → 必须删注册表（重启无效）；父级临时值 → 重启即可清掉。
var NODE_OPTIONS_HAZARDS = [
  { re: /(?:^|\s)--require(?:=|\s|$)/, name: "--require" },
  { re: /(?:^|\s)-r(?:\s|$|=)/, name: "-r" },
  { re: /(?:^|\s)--import(?:=|\s|$)/, name: "--import" },
  { re: /(?:^|\s)--loader(?:=|\s|$)/, name: "--loader" },
  { re: /(?:^|\s)--experimental-loader(?:=|\s|$)/, name: "--experimental-loader" },
  { re: /(?:^|\s)--experimental-policy(?:=|\s|$)/, name: "--experimental-policy" },
  { re: /(?:^|\s)--experimental-specifier-resolution(?:=|\s|$)/, name: "--experimental-specifier-resolution" },
  { re: /(?:^|\s)--inspect-brk(?:=|\s|$)/, name: "--inspect-brk" },
  { re: /(?:^|\s)--inspect-wait(?:=|\s|$)/, name: "--inspect-wait" },
  { re: /(?:^|\s)--inspect(?:=|\s|$)/, name: "--inspect" }
];
function nodeOptionsHazards(value) {
  var s = " " + String(value || "") + " ";
  var hits = [];
  for (var hz = 0; hz < NODE_OPTIONS_HAZARDS.length; hz++) {
    if (NODE_OPTIONS_HAZARDS[hz].re.test(s) && hits.indexOf(NODE_OPTIONS_HAZARDS[hz].name) < 0) hits.push(NODE_OPTIONS_HAZARDS[hz].name);
  }
  return hits;
}
// 这个变量的「真身」是在注册表里（持久），还是只在拉起本进程的父级环境里（临时）？
// 只在有告警时调用并缓存；查不到一律当「临时」，不干扰原判据。
var PERSIST_ENV_CACHE = Object.create(null);
function persistentEnvSource(name) {
  var nm = String(name || "");
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(nm)) return "";
  if (Object.prototype.hasOwnProperty.call(PERSIST_ENV_CACHE, nm)) return PERSIST_ENV_CACHE[nm];
  var found = "";
  var regOpts = { stdio: ["ignore", "pipe", "ignore"], windowsHide: true, timeout: 4000 };
  try {
    var u = execFileSync("reg", ["query", "HKCU\\Environment", "/v", nm], regOpts).toString("utf8");
    if (u && /REG_/.test(u)) found = "user";
  } catch (eU) {}
  try {
    var m = execFileSync("reg", ["query", "HKLM\\SYSTEM\\CurrentControlSet\\Control\\Session Manager\\Environment", "/v", nm], regOpts).toString("utf8");
    if (m && /REG_/.test(m)) found = found ? "both" : "system";
  } catch (eM) {}
  PERSIST_ENV_CACHE[nm] = found;
  return found;
}
function envWarnings(info) {
  var out = [];
  var env = process.env || {};
  var ownerPid = (info && info.parentPid) || 0;
  // ── v2.2.54 环境卫生自检实现 ────────────────────────────────────
  // 输入 info 里带 profileDir / dataRoot（desktopRestartInfo() 已经零延迟算好），据此判断「变量值与实际是否相符」。
  var ENV_WHY = {
    "ELECTRON_NO_ATTACH_CONSOLE": "Electron 不挂控制台，崩溃时连日志都看不到",
    "ELECTRON_ENABLE_LOGGING": "强制 Electron 调试日志，污染输出、拖慢启动",
    "NODE_OPTIONS": "NODE_OPTIONS 里含改变启动行为的 flag（预加载/调试）；纯调参不算问题",
    "NODE_ENV": "让插件走进生产/开发分支的可能不一致",
    "DSH_HOME": "数据根与实际不一致；若指向另一套客户端，重启会回到对面的 profile",
    "DSH_DATA_DIR": "数据目录与实际数据根不一致",
    "DSH_DOCS_ROOT": "文档根与实际数据根不一致",
    "DSH_PROFILE_DIR": "profile 目录与实际加载的 profile 不一致",
    "DSH_PROFILE": "profile 名与实际加载的 profile 不一致",
    "ELECTRON_RUN_AS_NODE": "本 exe 被当纯 Node 解释器用；若这个值被别的壳继承，它拉起的 Electron 应用会静默退出"
  };
  var appIsElectronHost = false;
  try { appIsElectronHost = !!(info && info.electron && info.parentPid > 0 && info.parentPid !== info.hostPid); } catch (eAH) { appIsElectronHost = false; }
  var realDir = String((info && info.profileDir) || "");
  var realRoot = String((info && info.dataRoot) || "");
  var realName = String((info && info.profileName) || "");
  for (var ii = 0; ii < ENV_KEYS.length; ii++) {
    var key = ENV_KEYS[ii];
    var rawv = env[key.name];
    if (rawv === void 0 || rawv === null || String(rawv).trim() === "") continue;
    var val = String(rawv).trim().replace(/^"|"$/g, "");
    var level = "warn";
    var why = ENV_WHY[key.name] || "环境变量与实际运行状态不一致";
    var bad = true;
    if (key.kind === "electron-node") {
      // 正常桌面端：本进程由 Electron 主进程 spawn，desktopNodeEnvironment 主动注入这个变量 → 不报
      bad = !appIsElectronHost;
      level = "danger";
      if (!bad && !/^1$/i.test(val)) { bad = true; why = "值不是 1，Electron 行为不可预期"; }
    } else if (key.kind === "nodeOptions") {
      // v2.3.2：按值分级 —— 只有真会改变启动路径的 flag 才算危险；纯调参静默放行（不报、不亮条）。
      var hzHits = nodeOptionsHazards(val);
      bad = hzHits.length > 0;
      level = "danger";
      if (bad) why = "NODE_OPTIONS 含 " + hzHits.join(" / ") + "，会让内核走预加载/调试路径";
    } else if (key.kind === "danger") {
      level = "danger";
    } else if (key.kind === "root") {
      bad = !realRoot || !samePath(val, realRoot);
    } else if (key.kind === "profileDir") {
      bad = !realDir || !samePath(val, realDir);
    } else if (key.kind === "profileName") {
      bad = !realName || String(val).toLowerCase() !== realName.toLowerCase();
    }
    if (!bad) continue;
    out.push({ name: key.name, value: String(rawv).slice(0, 160), level: level, why: why, source: persistentEnvSource(key.name) });
  }
  // 第二类：数据根自相矛盾（DSH_HOME 与 DSH_PROFILE_DIR 不落在同一个根下）。
  // 这是「被另一套客户端拉起来」最直接的物证 —— 本机 2026-11-28 那次 00:49 的事故正是 DSH_HOME=.dsh
  // 却把官方版 exe 拉起来，于是内核加载了 NEXT 的 desktop profile。
  var home = String(env.DSH_HOME || "").trim();
  var pdir = String(env.DSH_PROFILE_DIR || "").trim();
  if (home && pdir) {
    var up = dirname(pdir);
    var upUp = String(up).toLowerCase().slice(-9) === "\\profiles" ? dirname(up) : up;
    if (!samePath(upUp, home)) {
      out.push({ name: "DSH_HOME ↔ DSH_PROFILE_DIR", value: home + " ↔ " + pdir, level: "danger",
        why: "这两个值的所属根不一致 —— 环境是从另一套客户端继承来的", source: persistentEnvSource("DSH_HOME") });
    }
  }
  var danger = 0, warn = 0;
  for (var k = 0; k < out.length; k++) { if (out[k].level === "danger") danger++; else warn++; }
  return { items: out, count: out.length, danger: danger, warn: warn, ownerPid: ownerPid };
}

function desktopRestartInfo() {
  var exe = String(process.execPath || "");
  var info = {
    available: false,
    reason: "",
    appPath: exe,
    parentPid: process.ppid || 0,
    hostPid: process.pid,
    platform: process.platform,
    electron: !!(process.versions && process.versions.electron),
    packaged: false,
    profileName: "",
    knownProfiles: []
  };
  try { info.packaged = !!exe && existsSync(join(dirname(exe), "resources", "app.asar")); } catch (e) { info.packaged = false; }
  // restArgs 不再去问 WMI / tasklist 拿主进程命令行 —— 本机实测这两个查询固定卡 8~10 秒，
  // 会让「退出并重启」按钮干等。真正要带上的只有「当前 profile 绝对路径」，用零延迟办法自己算出来：
  // 本机同时装了官方版(.dsh-official)与 DSH NEXT(.dsh)，两边都有名为 desktop 的 profile，只能按真实目录认。
  //   ① DSH_PROFILE_DIR / DSH_HOME（内核自己写进环境、子进程继承）直接给出答案，零成本；
  //   ② 兜底按插件实装位置：哪个 <根>\profiles\<名>\node_modules\dsh-skill-browser 的真实路径 === 本插件目录，
  //      就说明本次加载的是那份 profile（全是一次系统调用，绝不碰 WMI）。
  info.profileDir = "";
  info.profileName = "";
  info.dataRoot = ownDataRoot();
  try {
    var selfPlugin = dirname(dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")));
    // ① 环境变量优先（最权威：内核自己就是这么启动的）
    var envPd = envProfileDir();
    if (envPd) { info.profileDir = envPd; info.profileName = basename(envPd); }
    if (!info.profileDir) {
      var probeName = String(process.env.DSH_PROFILE || "").trim();
      var envRoots = envDataRoots();
      for (var ei = 0; ei < envRoots.length && !info.profileDir; ei++) {
        var cands = [];
        if (probeName) cands.push(probeName);
        var pd2 = join(envRoots[ei], "profiles");
        try { cands = cands.concat(readdirSync(pd2)); } catch (eL0) { }
        for (var ci = 0; ci < cands.length && !info.profileDir; ci++) {
          var nm2 = cands[ci];
          if (!nm2 || nm2.charAt(0) === "_" || nm2 === "node_modules" || nm2 === "shared-agent-presets") continue;
          var pd3 = join(pd2, nm2);
          try { if (!statSync(pd3).isDirectory()) continue; } catch (eS0) { continue; }
          info.profileDir = pd3; info.profileName = nm2;
        }
      }
    }
    if (!info.profileDir) {
      // 兜底：按「哪个 profile 里挂的正是本插件」反查。selfPlugin 取本文件真实目录，
      // 两边都做 realpath 折叠（profile 里是指向 local-plugins 的目录符号链接），再统一分隔符/大小写比较。
      var meUrl = "";
      try { meUrl = (typeof import.meta !== "undefined" && import.meta && import.meta.url) ? import.meta.url : ""; } catch (eM) { meUrl = ""; }
      var meDir = "";
      if (meUrl) {                    // 纯字符串处理，不额外 import（避免与文件后段的局部 import 冲突）
        var mePath = meUrl.replace(/^file:\/{2,}/i, "").replace(/[?#].*$/, "");
        try { mePath = decodeURIComponent(mePath); } catch (eD) { }
        if (/^\/[A-Za-z]:/.test(mePath)) mePath = mePath.slice(1);
        meDir = dirname(mePath);
      }
      if (!meDir) meDir = selfPlugin;
      var roots = envDataRoots();
      roots.push(join(homedir(), ".dsh-official"));
      var pick = function (root) {
        var pdir = join(root, "profiles");
        var names = [];
        try { names = readdirSync(pdir); } catch (eL) { return; }
        for (var i = 0; i < names.length && !info.profileDir; i++) {
          var nm = names[i];
          if (nm.charAt(0) === "_" || nm === "node_modules" || nm === "shared-agent-presets") continue;
          var pd = join(pdir, nm);
          try { if (!statSync(pd).isDirectory()) continue; } catch (eS) { continue; }
          var link = join(pd, "node_modules", "dsh-skill-browser");
          var real = "";
          try { real = realpathSync(link); } catch (eR) { real = ""; }
          if (real && meDir && samePath(real, meDir)) { info.profileDir = pd; info.profileName = nm; }
        }
      };
      var ordered = [];
      for (var oi = 0; oi < roots.length; oi++) { var rr = String(roots[oi] || ""); if (rr && ordered.indexOf(rr) < 0) ordered.push(rr); }
      for (var ri = 0; ri < ordered.length && !info.profileDir; ri++) pick(ordered[ri]);
    }
  } catch (ePD) { info.profileDir = ""; info.profileName = ""; }
  info.restArgs = info.profileDir ? [info.profileDir] : [];
  // ── v2.2.53 配对校验：只对本机官方版做，社区版一律通用 ──────────────────
  // 用户口径（m00968）：「只做前面官方的配对就行了，因为社区版本不只有 next，
  //   为了确保别人安装也能正常重启，得有兼容性和通用性。」
  // 所以这里不做「exe ↔ 数据根」的硬编码白名单配对（那会把未来的 fork 全拦死）。
  // 只保留一条**通用铁律**，任何客户端都成立：**exe 旁边的 resources\app.asar 必须存在**。
  // 因为它正是「这个 exe 能不能当桌面端跑」的唯一客观判据；一旦数据根来自另一套，
  // 顺手拉起的往往是一个「没有 app.asar」的路径（或干脆是另一个程序），这条检查能兜住。
  // 官方版另有专属自查（officialEnvMismatch），只在本机官方版 + 数据根被污染时报出来，不影响他处。
  try {
    var exePath = String(info.appPath || "");
    var rootPath = String(info.dataRoot || "");
    info.pairMismatch = "";
    info.officialEnvMismatch = "";
    // 通用判据：exe 自身必须是可运行的打包桌面端（与客户端种类无关）
    if (exePath && !info.packaged) {
      info.pairMismatch = "重启目标 exe 旁没有 resources\\app.asar，不是打包桌面端";
    }
    // 官方版专属：数据根写的是官方版（.dsh-official）而 exe 明显不是官方版 → 环境被另一套客户端污染。
    // 仅在「本机确实存在官方版数据根」时才有意义，社区版机器上 rootIsOfficial 恒为 false，天然不触发。
    var rootIsOfficial = /[\\/]\.dsh-official(?:[\\/]|$)/i.test(rootPath);
    var exeLooksOfficial = /\\Programs\\DeepSeek Harness\\/i.test(exePath);
    if (rootIsOfficial && !exeLooksOfficial) {
      info.officialEnvMismatch = "数据根是官方版（.dsh-official），但 exe 不在官方版安装目录 —— 环境变量可能被另一套客户端污染";
    }
  } catch (ePair) { info.pairMismatch = ""; info.officialEnvMismatch = ""; }
  // v2.2.54：环境卫生自检结果随 info 一起返回（面板据此挂提示条 + 一键自愈）
  try { info.env = envWarnings(info); } catch (eEnv) { info.env = { items: [], count: 0, danger: 0, warn: 0, ownerPid: info.parentPid || 0 }; }
  var finish = function () {
    if (info.platform !== "win32") { info.reason = "目前只支持 Windows 桌面端"; return info; }
    if (!info.electron) { info.reason = "当前不是桌面端进程（终端里的 dsh 没有界面壳可重启）"; return info; }
    if (!info.packaged) { info.reason = "可执行文件旁没有 resources\\app.asar，不是打包桌面端"; return info; }
    // v2.2.53：通用硬门只拦「exe 不可运行」这一种；官方版专属的污染提示不拦，只作说明（社区版不受影响）
    if (info.pairMismatch) { info.reason = info.pairMismatch; return info; }
    if (!(info.parentPid > 0) || info.parentPid === info.hostPid) { info.reason = "拿不到 Electron 主进程 PID（process.ppid 无效）"; return info; }
    info.available = true;
    return info;
  };
  return finish();
}

// 重启编排 = 落盘的 stage2.ps1 + WMI 脱钩。
// 内核只发起一次 WMI Win32_Process.Create（新进程父级是 WmiPrvSE，与内核无血缘），
// 真正干活的是 stage2.ps1，内核随后被关掉也不会连坐杀掉它。
// 实测踩坑（三条都别再试）：
// ① Node 的 detached:true 在 Windows 上会让 powershell 秒退，一行都执行不到；
// ② 普通 spawn 起的 powershell 与父共享隐藏控制台，父被 TerminateProcess 时收到 CTRL_CLOSE 被连坐；
// ③ taskkill 在「Start-Process 拉起的无控制台 powershell」里会挂死，只能用 CloseMainWindow/Stop-Process。
function spawnDesktopRestart(info, port) {
  var log = restartLogPath();
  var stage2 = restartStage2Path();
  try { mkdirSync(dirname(log), { recursive: true }); } catch (e0) {}
  // WMI 创建进程不继承调用者环境变量，所以一切参数都字面量内联（PS 单引号，内部 ' → ''）
  var q = function (s) { return "'" + String(s).replace(/'/g, "''") + "'"; };
  var lq = q(log);
  var pp = String(info.parentPid);
  var hp = String(info.hostPid);
  var pn = port ? String(parseInt(port, 10) || 0) : "0";
  // 重启后 Start-Process 拉起 exe 必须带「当前 profile 绝对路径」，否则会用默认数据根（=最容易落到另一套客户端）。
  // 先把这次重启的来源（profile 名 / 绝对路径 / 数据根）落盘一份标记，便于事后核对与排查。
  try {
    if (info && (info.profileDir || info.profileName)) {
      var notePath = join(info.dataRoot || ownDataRoot(), "data", "dsh-skill-browser", "restart-origin.json");
      try { mkdirSync(dirname(notePath), { recursive: true }); } catch (eN) {}
      writeFileSync(notePath, JSON.stringify({ at: new Date().toISOString(), profile: info.profileName, profileDir: info.profileDir, hostPid: info.hostPid, appPath: info.appPath, args: info.restArgs }, null, 2), "utf8");
    }
  } catch (ePn) {}
  // 重启参数 = 当前 profile 绝对路径（desktopRestartInfo() 零延迟算出）。拿不到才退化为空参数（旧行为）。
  var restartArgs = (info && info.restArgs && info.restArgs.length) ? info.restArgs.slice() : [];
  var restartArgList = restartArgs.length ? restartArgs.map(q).join(", ") : "";
  // 空参数时绝不能生成 "-ArgumentList @()"：PowerShell 会把空数组当作 null 做参数校验并抛
  // 「无法对参数“ArgumentList”执行参数验证。该参数为 Null 或为空」→ Start-Process 抛错、软件不回来。
  var argClause = restartArgList ? (" -ArgumentList @(" + restartArgList + ")") : "";
  // 关键实测（血泪）：在「无窗口的隐藏 PowerShell」里调 $p.CloseMainWindow() 会**把整个脚本卡死**
  // （它内部等窗口消息响应，隐藏进程没有窗口应答就永远不返回），CloseMainWindow 之后的日志一行都不会写。
  // 所以这里一律直接强杀（.Kill() / Stop-Process -Force，实测 3ms 完成），绝不用 CloseMainWindow。
  var lines = [
    "try {",
    "  Add-Content -LiteralPath " + lq + " -Value ('[' + (Get-Date -Format 'yyyy-MM-dd HH:mm:ss') + '] restart: parent=" + pp + " host=" + hp + " port=" + pn + " profile=' + " + q(info.profileDir || "") + ")",
    "  $pk = Get-Process -Id " + pp + " -ErrorAction SilentlyContinue",
    "  if ($pk) { try { $pk.Kill() } catch { try { Stop-Process -Id " + pp + " -Force -ErrorAction SilentlyContinue } catch {} } }",
    "  for ($i = 0; $i -lt 80; $i++) { if (-not (Get-Process -Id " + pp + " -ErrorAction SilentlyContinue)) { break }; Start-Sleep -Milliseconds 250 }",
    "  if (Get-Process -Id " + pp + " -ErrorAction SilentlyContinue) { Stop-Process -Id " + pp + " -Force -ErrorAction SilentlyContinue; Add-Content -LiteralPath " + lq + " -Value 'parent force-killed' } else { Add-Content -LiteralPath " + lq + " -Value 'parent exited' }",
    "  $hk = Get-Process -Id " + hp + " -ErrorAction SilentlyContinue",
    "  if ($hk) { try { $hk.Kill() } catch { try { Stop-Process -Id " + hp + " -Force -ErrorAction SilentlyContinue } catch {} } }",
    "  for ($i = 0; $i -lt 40; $i++) { if (-not (Get-Process -Id " + hp + " -ErrorAction SilentlyContinue)) { break }; Start-Sleep -Milliseconds 250 }",
    "  if (Get-Process -Id " + hp + " -ErrorAction SilentlyContinue) { Stop-Process -Id " + hp + " -Force -ErrorAction SilentlyContinue; Add-Content -LiteralPath " + lq + " -Value 'host force-killed' } else { Add-Content -LiteralPath " + lq + " -Value 'host exited' }",
    pn === "0"
      ? "  # no port wait"
      : "  for ($i = 0; $i -lt 80; $i++) { $c = New-Object Net.Sockets.TcpClient; $busy = $false; try { $c.Connect('127.0.0.1', " + pn + "); $busy = $true } catch { $busy = $false } finally { try { $c.Dispose() } catch {} }; if (-not $busy) { break }; Start-Sleep -Milliseconds 250 }",
    "  Start-Sleep -Milliseconds 800",
    // v2.2.52（2026-11-28 用户实测事故）：只清 ELECTRON_RUN_AS_NODE 不够。
    // 本机装的是 DSH NEXT 的「消毒启动器」；如果这一次启动是从 NEXT 的终端/它拉起的进程继承来的环境，
    // DSH_HOME / DSH_PROFILE_DIR 会带着 NEXT 那套的值，而 Start-Process 是**继承调用者环境**的 ——
    // 于是新进程带着旧根的 DSH_HOME 起来 = 表面看「重启回到 next」。
    // 更严重：ELECTRON_RUN_AS_NODE=1 若被继承，Electron 会当纯 Node 解释器跑完就静默退出（窗口都没了）。
    // 所以：先清掉全部 DSH_* 与 Electron 注入变量，再把本插件认出的数据根/端口按目标显式写回。
    "  foreach ($n in @('ELECTRON_RUN_AS_NODE','ELECTRON_NO_ATTACH_CONSOLE','ELECTRON_ENABLE_LOGGING','NODE_OPTIONS','NODE_ENV','DSH_HOME','DSH_PROFILE_DIR','DSH_PROFILE','DSH_DATA_DIR','DSH_DOCS_ROOT','DSH_WEB_URL')) { Remove-Item ('Env:' + $n) -ErrorAction SilentlyContinue }",
    (info.dataRoot ? "  $env:DSH_HOME = " + q(info.dataRoot) : "  # dataRoot unknown, leave DSH_HOME unset"),
    "  if (" + q(info.profileName || "") + " -ne '') { $env:DSH_PROFILE = " + q(info.profileName || "") + " }",
    "  if (" + q(info.profileDir || "") + " -ne '') { $env:DSH_PROFILE_DIR = " + q(info.profileDir || "") + " }",
    (port && parseInt(port, 10) > 0 ? "  $env:DSH_WEB_URL = " + q("http://127.0.0.1:" + (parseInt(port, 10) || 0)) : "  # no port"),
    // 只有确认同一 exe 没有其它实例在跑才拉起；否则会命中 requestSingleInstanceLock
    // 只把旧窗口提到前台，看着像「窗口回来了」其实没重启。
    "  $keep = Get-Process -Id " + hp + ", " + pp + " -ErrorAction SilentlyContinue",
    "  if ($keep) { Add-Content -LiteralPath " + lq + " -Value 'abort: old process still alive' } else {",
    "    Start-Process -FilePath " + q(info.appPath) + " -WorkingDirectory " + q(dirname(info.appPath)) + " -WindowStyle Normal" + argClause,
    "    Add-Content -LiteralPath " + lq + " -Value ('env: DSH_HOME=' + [string]$env:DSH_HOME + ' PROFILE_DIR=' + [string]$env:DSH_PROFILE_DIR + ' RUN_AS_NODE=' + [string]$env:ELECTRON_RUN_AS_NODE)",
    "    Add-Content -LiteralPath " + lq + " -Value ('relaunched exe=' + " + q(info.appPath) + " + ' args=' + (" + q(restartArgs.join(" | ")) + "))",
    "  }",
    "} catch { Add-Content -LiteralPath " + lq + " -Value ('[ERR] ' + $_.Exception.Message) }",
    "finally {",
    "  Start-Sleep -Milliseconds 1500",
    "  Remove-Item -LiteralPath " + q(stage2) + " -Force -ErrorAction SilentlyContinue",
    "}"
  ];
  // 带 BOM 写盘：PowerShell 5.1 用 -File 读无 BOM 的 UTF-8 会按 ANSI 解析
  try {
    writeFileSync(stage2, "\ufeff" + lines.join("\r\n") + "\r\n", "utf8");
  } catch (e1) {
    return { error: "写不了重启脚本：" + (e1 && e1.message ? e1.message : String(e1)), log: log };
  }
  var baseSize = 0;
  try { var b0 = readFileSync(log); if (b0) baseSize = b0.length; } catch (e2) { baseSize = 0; }
  var inner = 'powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + stage2 + '"';
  // 黑窗根因（2026-12-05 实测）：Invoke-CimMethod 只传 CommandLine，WMI 创建进程时会先给一个**新控制台窗口**，
  // 而 inner 里的 "-WindowStyle Hidden" 要等 powershell 起来解析参数后才生效 —— 窗口在那之前已经闪出来了。
  // 唯一可靠做法 = 用 Win32_ProcessStartup 把 ShowWindow 设成 0（SW_HIDE），让窗口从创建那一刻就不显示。
  // 另注：Invoke-CimMethod + -Arguments @{ ProcessStartupInformation = $si } 本机实测报
  // "Could not infer CimType from the provided .NET object"，必须走经典三参 Create。
  // 创建动作仍拆成「极薄的 powershell」立即返回，node 不等它（本机 WMI 服务侧慢）。
  var launcher =
    "$startup = ([WMIClass]'Win32_ProcessStartup').CreateInstance(); " +
    "$startup.ShowWindow = 0; " +
    "$r = ([WMIClass]'Win32_Process').Create(" + q(inner) + ", [NullString]::Value, $startup); " +
    "if ($r -and $r.ReturnValue -eq 0) { Add-Content -LiteralPath " + lq + " -Value ('wmi spawned stage2 pid=' + $r.ProcessId) } " +
    "else { Add-Content -LiteralPath " + lq + " -Value ('[ERR] wmi create rc=' + $(if ($r) { $r.ReturnValue } else { 'null' })) }";
  // Launcher 里只用一次 WMIClass.Create（WMI 创建进程，带 ShowWindow=0），不碰任何「当前会话」资源；
  // 它自己也只是短暂存在，创建完 stage2 立刻退出（实测这条隐藏 launcher 约 1 秒完成）。
  // 不用 detached（Windows 上 detached 会让这段 powershell 直接秒退），只 unref 让 node 不等。
  var child = spawn("powershell.exe", ["-NoProfile", "-NonInteractive", "-ExecutionPolicy", "Bypass", "-WindowStyle", "Hidden", "-Command", launcher], {
    stdio: "ignore", windowsHide: true
  });
  if (child && typeof child.unref === "function") { try { child.unref(); } catch (eU) {} }
  return { log: log, pid: child ? child.pid : 0, stage2: stage2, baseSize: baseSize };
}

// 等 stage2 被 WMI 真正接管（日志增量里出现 "stage2 pid=" 或 "[ERR] wmi"）：
// 内核必须在 stage2 已起来之后再回包/被关 —— 否则内核一被主进程关掉，还在冷启动的 launcher 会连坐被杀。
function pollStage2Launch(log, baseSize, ms, cb) {
  var t0 = Date.now();
  var done = false;
  var finish = function (ok, why) { if (done) return; done = true; cb(ok, why); };
  var tick = function () {
    var buf = null;
    try { buf = readFileSync(log); } catch (e) { buf = null; }
    if (buf && buf.length > (baseSize || 0)) {
      var tail = buf.slice(baseSize || 0).toString("utf8");
      if (tail.indexOf("stage2 pid=") >= 0) return finish(true, "wmi");
      if (tail.indexOf("[ERR] wmi create") >= 0) return finish(false, "wmi-error");
    }
    // 兜底：WMI 有时慢了半步才写日志，但 stage2 其实已经在跑（它第一行会写 restart 日志）。
    // 用「stage2 进程已存在」作为第二判据，避免误判 timeout 导致客户端看到失败但其实重启在路上。
    if (Date.now() - t0 > 600 && baseSize > 0 && buf && buf.length > baseSize) {
      var t2 = buf.slice(baseSize).toString("utf8");
      if (t2.indexOf("restart: parent=") >= 0) return finish(true, "stage2-log");
    }
    if (Date.now() - t0 > ms) return finish(false, "timeout");
    setTimeout(tick, 150);
  };
  tick();
}
var CACHE_TTL_MS = 30 * 1000;
var DIAG_FILE = join(homedir(), ".dsh-official", "data", "dsh-skill-browser", "diag.log");
var CONFIG_FILE = join(homedir(), ".dsh-official", "data", "dsh-skill-browser", "config.json");
// v2.1.0: 卡片列表磁盘缓存。启动首开面板直接读它，避免为了渲染卡片同步扫全库；
// 之后由后台轻量重建（3s 后）刷新。详情仍按需加载，不进缓存。
var CARDS_CACHE_FILE = join(homedir(), ".dsh-official", "data", "dsh-skill-browser", "cards-cache.json");
function readCardsCache() {
  try {
    var o = JSON.parse(readFileSync(CARDS_CACHE_FILE, "utf8"));
    if (o && o._v === 1 && Array.isArray(o.skills) && o.skills.length) return o;
  } catch (e) {}
  return null;
}
function writeCardsCache(p) {
  try {
    mkdirSync(join(homedir(), ".dsh-official", "data", "dsh-skill-browser"), { recursive: true });
    writeFileSync(CARDS_CACHE_FILE, JSON.stringify({
      _v: 1, savedAt: Date.now(), generatedAt: p.generatedAt, total: p.total,
      categories: p.categories, skills: p.skills, ui: p.ui
    }), "utf8");
  } catch (e) {}
}
// v1.7.2: hard cap on one batch call (skill libraries are ~hundreds, this is
// only an abuse guard - the panel never sends more than the full library).
var BATCH_MAX = 2000;

export var name = "dsh-skill-browser";
// v1.9.0: "llm" is required for the two AI features (auto-classify into
// groups / one-click group cover art). Without it those endpoints return a
// clear "宿主未提供 llm 服务" error instead of silently doing nothing.
// llm is an OPTIONAL capability: NOT declared here, so the panel still loads
// on a host/profile without it. groups.js reads it through ctx.get("llm").
export var inject = ["webServer", "agents"]; // v2.2.16: agents 用于按对话 restrict

function isLoopback(req) {
  var a = (req.socket && req.socket.remoteAddress) || "";
  var n = a.toLowerCase();
  if (n === "::1") return true;
  if (n.startsWith("::ffff:")) return n.slice(7).startsWith("127.");
  return n.startsWith("127.");
}

// ── 运行时配置（设置页保存的覆盖项，存 ~/.dsh/data 下，无 BOM） ──
function loadRuntimeConfig() {
  try {
    if (!existsSync(CONFIG_FILE)) return {};
    var parsed = JSON.parse(readFileSync(CONFIG_FILE, "utf8"));
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch (e) { return {}; }
}

function saveRuntimeConfig(cfg) {
  try {
    mkdirSync(dirname(CONFIG_FILE), { recursive: true });
    writeFileSync(CONFIG_FILE, JSON.stringify(cfg, null, 2), "utf8");
    return true;
  } catch (e) { return false; }
}

// Skill root resolution (shared-plugin safe: ZERO machine-specific paths):
//   1. runtime config override (settings page "技能库位置" / folder picker)
//   2. env DSH_SKILLS_DIR
//   3. cordis config.skillsDir
//   4. official default user root ~/.dsh/skills
// No hit at all → root stays empty and the panel asks the user to pick a
// folder in settings. Every machine teaches the plugin its own location.
function countSkills(dir) {
  try {
    var entries = readdirSync(dir, { withFileTypes: true });
    var n = 0;
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (!e.isDirectory()) continue;
      if (e.name.charAt(0) === "_" || e.name.charAt(0) === ".") continue;
      if (existsSync(join(dir, e.name, "SKILL.md"))) n++;
    }
    return n;
  } catch (e) { return 0; }
}

function detectRoot(config, runtime) {
  var candidates = [];
  function push(p, source) {
    if (!p || typeof p !== "string") return;
    candidates.push({ path: p, source: source, missing: !existsSync(p), count: 0 });
  }
  var rc = runtime || {};
  push(rc.skillsDir, "settings-override");
  push(process.env.DSH_SKILLS_DIR, "env");
  push(config && typeof config.skillsDir === "string" ? config.skillsDir : "", "config");
  push(join(homedir(), ".dsh-official", "skills"), "auto-detect");
  for (var i = 0; i < candidates.length; i++) {
    if (!candidates[i].missing) candidates[i].count = countSkills(candidates[i].path);
  }
  if (!candidates.length) return { root: "", source: "none", candidates: [] };
  // explicit sources: user intent wins as long as the path exists
  for (var j = 0; j < candidates.length; j++) {
    var c = candidates[j];
    if (c.source !== "auto-detect" && !c.missing) return { root: c.path, source: c.source, candidates: candidates };
  }
  // auto-detect: only the official default root; prefer non-empty over empty
  var best = null;
  for (var k = 0; k < candidates.length; k++) {
    var a = candidates[k];
    if (a.missing) continue;
    if (!best || a.count > best.count) best = a;
  }
  if (!best) return { root: "", source: "none", candidates: candidates };
  return { root: best.path, source: best.count > 0 ? "auto-detect" : "auto-detect(empty)", candidates: candidates };
}

function sendJson(res, code, obj) {
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(JSON.stringify(obj));
}

// ── 系统目录选择框（Windows FolderBrowserDialog，宿主端直弹） ──
// Electron renderer 的 File API 拿不到可靠真实路径（Electron 32+ 移除
// File.path，webUtils 依赖 preload 暴露，webkitdirectory 实测失败），改由
// 宿主端 spawn powershell -STA -File pick-dir.ps1 弹 WinForms 对话框。
// ⚠ ps1 必须落盘执行：-Command 内联会在嵌套 shell 层被吞 $ 变量。
// 返回 Promise<string|null>；用户取消/超时为 null。
import { fileURLToPath } from "node:url";

function pickDirViaPowerShell() {
  return new Promise(function (resolve) {
    var script = join(dirname(fileURLToPath(import.meta.url)), "pick-dir.ps1");
    var child;
    try {
      // ⚠ 不设 windowsHide:true（SW_HIDE 链）；控制台窗口用 -WindowStyle Hidden
      // 隐藏（只藏控制台，不影响 WinForms 对话框）。弹框期间控制台不闪现。
      child = spawn("powershell.exe", ["-NoProfile", "-STA", "-WindowStyle", "Hidden", "-ExecutionPolicy", "Bypass", "-File", script], {
        stdio: ["ignore", "pipe", "pipe"]
      });
    } catch (e) {
      resolve(null);
      return;
    }
    var out = "";
    var settled = false;
    function finish(path) {
      if (settled) return;
      settled = true;
      resolve(path);
    }
    child.stdout.on("data", function (d) { out += d; });
    child.on("close", function () {
      var p = out.trim();
      finish(p === "" ? null : p);
    });
    child.on("error", function () { finish(null); });
    // 保险丝：10 分钟无操作视为放弃（用户可能一直不关对话框）
    setTimeout(function () {
      if (!settled) { try { child.kill(); } catch (e) {} finish(null); }
    }, 10 * 60 * 1000);
  });
}

// ── v1.9.4 热加载：当前生效的 API 实例（挂在 globalThis 上） ──────────
// 必须跨模块实例共享：热重载会造出新的模块实例，如果 LIVE 是模块级变量，
// 新实例的 handler 会读到自己那份空 LIVE，第二次重载就断链。
var LIVE = globalThis.__DSB_LIVE__ || (globalThis.__DSB_LIVE__ = { api: null, gen: 0 });

/** 用 ?v=<ts> 重新导入自身模块，换掉正在服务的 handler（host 半热重载）。 */
async function selfReload(ctx, config) {
  var base = new URL(import.meta.url);
  base.search = "";
  var fresh = await import(base.href + "?v=" + Date.now());
  if (!fresh || typeof fresh.createApi !== "function") throw new Error("重新导入的模块没有 createApi()");
  var api = fresh.createApi(ctx, config);
  var old = LIVE.api;
  LIVE.api = api;
  LIVE.gen += 1;
  if (old && typeof old.dispose === "function") { try { old.dispose(); } catch (e) {} }
  // client 半：让 client-modules 重新从磁盘读 client.js，浏览器刷新即新界面
  var clientRev = null;
  try {
    var cm = typeof ctx.get === "function" ? ctx.get("clientModules") : null;
    if (cm && typeof cm.rebuilt === "function") clientRev = cm.rebuilt("dsh-skill-browser");
  } catch (e) { /* client 半刷新失败不影响 host 半 */ }
  LIVE.clientRev = clientRev || null;
  return { version: fresh.VERSION || VERSION, gen: LIVE.gen, clientRev: LIVE.clientRev };
}


/** 作者插件包的 npm 累计下载量（宿主侧抓，10 分钟内存缓存；客户端只读取用）。 */
var AUTHOR_STATS_PKGS = ["dsh-loyalchiiina-plugin-pack","dsh-font-enhancer","dsh-skill-browser","dsh-todo-float-ball","dsh-deepseek-web-free","dsh-model-fold","dsh-voice-alert","dsh-archive-favorites-forge","dsh-chat-image-lightbox","dsh-lit-fetch","dsh-schedule-calendar","dsh-console-sentinel","dsh-browser-hub","dsh-sidebar-media-player","dsh-agent-team-auto-orchestrator","dsh-artifact-linker","dsh-piliaurora-wall"];
var _authorStats = { total: { ts: 0, data: null }, month: { ts: 0, data: null } };
/** 作者插件包近 14 日逐日下载量（一次多包 range 请求；客户端「下载趋势」页取最后 3 个有效日）。 */
var AUTHOR_TREND_DAYS = 14;
var _authorTrend = { ts: 0, data: null };
function getAuthorTrend(force) {
  var now = Date.now();
  if (!force && _authorTrend.data && now - _authorTrend.ts < 10 * 60 * 1000) return Promise.resolve(_authorTrend.data);
  var d = new Date();
  var to = d.toISOString().slice(0, 10);
  var from = new Date(d.getTime() - (AUTHOR_TREND_DAYS - 1) * 86400000).toISOString().slice(0, 10);
  var url = "https://api.npmjs.org/downloads/range/" + from + ":" + to + "/" + AUTHOR_STATS_PKGS.join(",");
  function attempt(n) {
    var ctl = (typeof AbortController === "function") ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 15000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) {
      if (timer) clearTimeout(timer);
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      if (!j || Array.isArray(j.downloads)) throw new Error("unexpected npm payload");
      var days = [], seen = {}, totals = {}, pkgs = {};
      Object.keys(j).forEach(function (pkg) {
        var arr = j[pkg] && j[pkg].downloads;
        if (!Array.isArray(arr)) return;
        var m = {};
        arr.forEach(function (row) {
          if (!row || typeof row.day !== "string") return;
          var v = (typeof row.downloads === "number") ? row.downloads : 0;
          m[row.day] = v;
          if (!seen[row.day]) { seen[row.day] = 1; days.push(row.day); }
          totals[row.day] = (totals[row.day] || 0) + v;
        });
        pkgs[pkg] = m;
      });
      days.sort();
      return { ok: true, asOf: to, from: from, days: days, totals: totals, pkgs: pkgs, error: null };
    }).catch(function (e) {
      if (timer) clearTimeout(timer);
      if (n < 2) return new Promise(function (rs) { setTimeout(rs, 900); }).then(function () { return attempt(n + 1); });
      throw e;
    });
  }
  return attempt(0).then(function (data) {
    _authorTrend = { ts: Date.now(), data: data };
    return data;
  }).catch(function (e) {
    return { ok: false, asOf: to, from: from, days: [], totals: {}, pkgs: {}, error: String((e && e.message) || e) };
  });
}
function getAuthorStats(range, force) {
  var rng = (range === "month") ? "month" : "total";
  var cache = _authorStats[rng];
  var now = Date.now();
  if (!force && cache.data && now - cache.ts < 10 * 60 * 1000) return Promise.resolve(cache.data);
  var asOf = new Date().toISOString().slice(0, 10);
  var out = { ok: true, range: rng, asOf: asOf, stats: {} };
  var jobs = AUTHOR_STATS_PKGS.map(function (pkg) {
    var url = (rng === "month")
      ? "https://api.npmjs.org/downloads/point/last-month/" + pkg
      : "https://api.npmjs.org/downloads/point/2015-01-01:" + asOf + "/" + pkg;
    var ctl = (typeof AbortController === "function") ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { try { ctl.abort(); } catch (e) {} }, 8000) : null;
    return fetch(url, ctl ? { signal: ctl.signal } : {}).then(function (r) { return r.json(); }).then(function (j) {
      out.stats[pkg] = { total: (j && typeof j.downloads === "number") ? j.downloads : null };
    }).catch(function () { out.stats[pkg] = { total: null }; }).then(function () { if (timer) clearTimeout(timer); });
  });
  return Promise.all(jobs).then(function () {
    // 只有拿到至少一个真实数字才按 10 分钟缓存；全失败/全空只缓存 30 秒，
    // 这样网络抖动或 npm 延迟导致的空结果不会把「空」锁死 10 分钟，用户点刷新能尽快拿到数。
    var anyNum = false;
    for (var p in out.stats) { if (out.stats[p] && typeof out.stats[p].total === "number") { anyNum = true; break; } }
    _authorStats[rng] = { ts: anyNum ? Date.now() : (Date.now() - 10 * 60 * 1000 + 30 * 1000), data: out };
    return out;
  });
}

export function apply(ctx, config) {
  ctx.effect(function () {
    var api = createApi(ctx, config);
    LIVE.api = api;
    var dispose = ctx.webServer.register({
      kind: "prefix",
      path: PREFIX,
      handler: function (req, res) {
        var cur = LIVE.api;
        if (!cur) { res.writeHead(503); res.end(); return; }
        return cur.handler(req, res);
      }
    });
    return function () {
      try { dispose(); } catch (e) {}
      // 释放「当前生效」的那一份（热重载后已换新，不能只放最初那个实例）
      try { if (LIVE.api && LIVE.api.dispose) LIVE.api.dispose(); } catch (e) {}
      try { if (api.dispose) api.dispose(); } catch (e) {}
    };
  }, "dsh-skill-browser: api routes");
}

/** 构造一套完整 API（配置/根/台账/监听/全部路由）。热重载靠它换新。 */
export function createApi(ctx, config) {
  var runtime = loadRuntimeConfig();
  var detected = detectRoot(config, runtime);
  var root = detected.root;
  var cache = { ts: 0, payload: null };
  var cacheLedger = { ts: 0, payload: null };
  ctx.logger.info("dsh-skill-browser: host mounted, skill root = " + (root || "(not found)") + " (source: " + detected.source + ")");

  // v2.2.11: 市场缓存预热——缓存缺失/过期时，插件起来后安静地拉一次并写缓存。
  // 用户打开「市场」Tab 时命中新鲜缓存，不再同步干等 30 页 Registry 拉取（实测 7.6s+）。
  try { warmMarketCache(ctx); } catch (e) {}

  // ── 失效台账：搜索已有 + 初始化 + 自动登记 ──────────────────
  // 台账发现：先全库搜索（失效台账/失败台账等关键词文件，约定路径优先）；
  // 搜到 → 直接用它（人工内容不动，首接管备份一次）；没搜到 → 在约定路径
  // 创建默认台账（对齐现行格式、零隐私、内置登记口令）+ skill-master 骨架。
  var ledger = createLedgerState({ root: root, logger: ctx.logger });
  var ledgerFile = null; // 解析到的台账实际路径（缓存）
  function resolveLedger(force) {
    if (!root) return null;
    if (!force && ledgerFile) return ledgerFile;
    var found = findLedgerFile(root);
    if (found) {
      setLedgerPath(ledger, found);
      ledgerFile = found;
      ctx.logger.info("dsh-skill-browser: ledger found at " + found);
      return ledgerFile;
    }
    // 未搜索到：初始化（创建默认台账 + skill-master 骨架），台账落在约定路径
    initializeLedger(ledger);
    ledgerFile = ledgerDefaultPath(root);
    setLedgerPath(ledger, ledgerFile);
    ctx.logger.info("dsh-skill-browser: no ledger found, default created at " + ledgerFile);
    return ledgerFile;
  }
  if (root) resolveLedger(false);
  var offTools = null;
  try {
    offTools = ctx.on("tools/result", function (exec, result) {
      try {
        if (runtime.ledgerEnabled === false) return;
        recordSkillResult(ledger, exec, result);
      } catch (e) { /* 监听器绝不影响工具调用本身 */ }
    });
    ctx.logger.info("dsh-skill-browser: ledger auto-recorder armed (tools/result)");
  } catch (e) {
    ctx.logger.warn("dsh-skill-browser: tools/result listener failed: " + (e && e.message));
  }

  // ── v2.2.16 按对话 MCP 屏蔽：会话销毁时释放其 restrict 记录 ──
  // ── v2.2.16 新对话默认全关：MCP 目录默认不出现在新对话的系统提示里 ──
  // 用户勾选开启的 MCP 除外；关闭状态由 applySessionDefaults 对每个 loader 施加 restrict。
  try {
    ctx.on("agent/created", function (payload) {
      try {
        var ag = payload && payload.agent;
        if (ag) applySessionDefaults(ctx, ag);
      } catch (e) { /* 单会话失败不影响其他 */ }
    });
  } catch (e) {
    ctx.logger.warn("dsh-skill-browser: agent/created listener failed: " + (e && e.message));
  }

  try {
    ctx.on("agent/disposed", function (payload) {
      try {
        var sid = payload && payload.agent && payload.agent.session ? payload.agent.session.id : "";
        if (sid) dropSessionMcpState(sid);
      } catch (e) { /* 清理失败不影响主流程 */ }
    });
  } catch (e) {
    ctx.logger.warn("dsh-skill-browser: agent/disposed listener failed: " + (e && e.message));
  }

  // ── v2.0.0 MCP 调用统计：官方 tools/result 事件，按 mcp__<server>__ 前缀归类 ──
  var offMcp = null;
  try {
    offMcp = ctx.on("tools/result", function (exec, result) {
      try {
        var nm = exec && exec.name;
        if (typeof nm !== "string" || nm.indexOf("mcp__") !== 0) return;
        var seg = nm.split("__");
        var server = seg.length >= 3 && seg[1] ? seg[1] : "(unknown)";
        var ok = !(result && result.isError);
        var err = "";
        if (!ok && result) {
          if (result.error && typeof result.error === "string") err = result.error;
          else if (Array.isArray(result.content)) {
            for (var ii = 0; ii < result.content.length; ii++) {
              var blk = result.content[ii];
              if (blk && typeof blk.text === "string") { err = blk.text; break; }
            }
          }
        }
        recordMcpCall(server, nm, ok, err, 0);
      } catch (e2) { /* 统计失败绝不影响工具调用本身 */ }
    });
    ctx.logger.info("dsh-skill-browser: mcp call recorder armed (tools/result)");
  } catch (e) {
    ctx.logger.warn("dsh-skill-browser: mcp stats listener failed: " + (e && e.message));
  }

  function buildPayload() {
    var skills = scanSkills(root, ZH);
    // Per-category counts, emitted in CATS order so the client renders a
    // stable chip sequence; categories with zero skills are dropped.
    var meta = categoriesMeta();
    var counts = {};
    for (var i = 0; i < skills.length; i++) {
      counts[skills[i].cat] = (counts[skills[i].cat] || 0) + 1;
    }
    var categories = [];
    for (var j = 0; j < meta.length; j++) {
      var c = meta[j];
      if (!counts[c.id]) continue;
      categories.push({ id: c.id, label: c.label, icon: c.icon, subs: c.subs || [] });
    }
    return {
      ok: true,
      root: root,
      total: skills.length,
      generatedAt: new Date().toISOString(),
      categories: categories,
      skills: skills,
      // v1.7.1/1.7.2: 面板 UI 文案（客户端 T()/TF() 优先取用，缺失时走
      // client.js 内置 UI_FALLBACK 兜底）。
      ui: UI_TEXT
    };
  }

  var diskTried = false;
  function getPayload(force) {
    var now = Date.now();
    if (!force && cache.payload && now - cache.ts < CACHE_TTL_MS) return cache.payload;
    // v2.1.0: 首次请求先回磁盘缓存（陈旧但立即可用），并安排后台重建。
    if (!force && !cache.payload && !diskTried) {
      diskTried = true;
      var disk = readCardsCache();
      if (disk) {
        cache.payload = disk;
        cache.ts = now - CACHE_TTL_MS + 5000; // 5s 后过期，触发重建
        setTimeout(function () { try { getPayload(true); } catch (e) {} }, 3000).unref?.();
        return disk;
      }
    }
    if (!root) {
      var re = detectRoot(config, runtime);
      root = re.root;
      setLedgerRoot(ledger, root);
      ledgerFile = null; // 换根重搜台账
    }
    if (root) resolveLedger(force); // 首扫/强刷时：搜索台账，无则创建（幂等）
    cache.payload = buildPayload();
    cache.ts = now;
    writeCardsCache(cache.payload);
    return cache.payload;
  }

  // 查询串取值（query 是去掉前导 ? 的串）
function qp(query, key) {
  var re = new RegExp("(^|&)" + key + "=([^&]*)");
  var m = re.exec(String(query || ""));
  if (!m) return "";
  try { return decodeURIComponent(m[2]); } catch (e) { return m[2]; }
}

// 调用台账统计（带 30s 缓存，键含全部参数）
var cacheStats = { key: "", ts: 0, payload: null };
function getLedgerStats(opts) {
  var o = opts || {};
  var now = Date.now();
  // v1.9.6 性能：把 jsonl 的 size+mtime 拼进缓存键 —— 文件没变就直接命中，
  // 不再因为"切粒度/改排序"而重读整个 jsonl（原实现只按参数缓存，跨参数必重读）。
  var probe = { exists: false, size: 0, mtimeMs: 0 };
  try { probe = autoLogStat(root); } catch (e0) {}
  var key = [o.from || "", o.to || "", o.gran || "", o.sort || "", o.top || "",
    probe.exists ? probe.size : -1, probe.exists ? Math.round(probe.mtimeMs) : -1].join("|");
  if (cacheStats.payload && cacheStats.key === key && now - cacheStats.ts < CACHE_TTL_MS) {
    return cacheStats.payload;
  }
  // 同一份 jsonl 只解析一次：文件未变时，不同参数复用同一次解析结果
  var records;
  if (cacheStats.records && cacheStats.recSize === probe.size && cacheStats.recMtime === Math.round(probe.mtimeMs)) {
    records = cacheStats.records;
  } else {
    try { records = readAutoLog(root); } catch (e) { records = []; }
    cacheStats.records = records;
    cacheStats.recSize = probe.size;
    cacheStats.recMtime = Math.round(probe.mtimeMs);
  }
  var out = buildStats(records, {
    from: o.from, to: o.to, gran: o.gran, sort: o.sort, top: o.top
  });
  out.autoLogPath = root ? autoLogFilePath(root) : null;
  cacheStats.key = key; cacheStats.ts = now; cacheStats.payload = out;
  return out;
}
function getLedgerPayload(force) {
    var now = Date.now();
    if (!force && cacheLedger.payload && now - cacheLedger.ts < CACHE_TTL_MS) return cacheLedger.payload;
    if (!ledgerFile && root) resolveLedger(force);
    var text = ledgerFile ? readLedgerAtPath(ledgerFile) : null;
    var entries = text == null ? [] : parseLedgerTable(text);
    var totalFail = 0, failCount = 0;
    for (var z = 0; z < entries.length; z++) {
      if (entries[z].fails > 0) { failCount++; totalFail += entries[z].fails; }
    }
    // v1.9.6 性能：统计总数用轻量计数（不保留整表），最近 30 条只从文件尾部读
    var autoTotal = 0, autoFailTotal = 0;
    try {
      var allAuto = readAutoLog(root);
      autoTotal = allAuto.length;
      for (var a = 0; a < allAuto.length; a++) { if (!allAuto[a].ok) autoFailTotal++; }
      allAuto = null;
    } catch (e) {}
    var autoRecent = [];
    try { autoRecent = readAutoLogTail(root, 30).slice().reverse(); } catch (e) {}
    cacheLedger.payload = {
      ok: true,
      ledgerPath: ledgerFile || (root ? ledgerDefaultPath(root) : null),
      ledgerFound: !!ledgerFile,
      autoLogPath: root ? autoLogFilePath(root) : null,
      totalFailSkills: failCount,
      totalFails: totalFail,
      entries: entries,
      autoTotal: autoTotal,
      autoFailTotal: autoFailTotal,
      autoRecent: autoRecent
    };
    cacheLedger.ts = now;
    return cacheLedger.payload;
  }

  // ── v1.7.2 启用/停用 ──────────────────────────────────────
  // POST /toggle {dir, disable?(缺省=true)} → 单技能启停，成功后使 /skills
  // 缓存失效。响应：{ok:true, dir, changed, backup, disabled} / {ok:false, dir, error}。
  function handleToggle(req, res) {
    var chunks = [];
    req.on("data", function (c) { chunks.push(c); });
    req.on("end", function () {
      var dir = "", wantOff = true;
      try {
        var body = JSON.parse(Buffer.concat(chunks).toString("utf8")) || {};
        dir = String(body.dir || "");
        wantOff = body.disable === undefined ? true : !!body.disable;
        var r = setSkillDisabled(root, dir, wantOff);
        if (r.ok) {
          cache.payload = null; // 下次 /skills 重扫，拿到最新 disabled
          ctx.logger.info("dsh-skill-browser: toggle " + dir + " -> " + (wantOff ? "disabled" : "enabled") +
            " (changed=" + r.changed + ", backup=" + (r.backup || "none") + ")");
          sendJson(res, 200, { ok: true, dir: dir, changed: r.changed, backup: r.backup, disabled: r.disabled });
        } else {
          ctx.logger.warn("dsh-skill-browser: toggle " + dir + " failed: " + r.error);
          sendJson(res, 200, { ok: false, dir: dir, error: r.error });
        }
      } catch (e) {
        sendJson(res, 200, { ok: false, dir: dir, error: String(e && e.message || e) });
      }
    });
  }

  // POST /toggle-batch {dirs:[...]} 或 {category:"<cat-id>"}，可选 disable
  // （缺省=true）→ 循环单技能启停，部分失败不影响其余。
  // 响应：{ok:true, total, okCount, failCount, anyChanged, results:[{dir, ok, changed, error|null}]}。
  function handleToggleBatch(req, res) {
    var chunks = [];
    req.on("data", function (c) { chunks.push(c); });
    req.on("end", function () {
      try {
        var body = JSON.parse(Buffer.concat(chunks).toString("utf8")) || {};
        var wantOff = body.disable === undefined ? true : !!body.disable;
        var dirs = [];
        if (Object.prototype.toString.call(body.dirs) === "[object Array]") {
          for (var i = 0; i < body.dirs.length && dirs.length < BATCH_MAX; i++) {
            var d = String(body.dirs[i] || "");
            if (d && dirs.indexOf(d) < 0) dirs.push(d);
          }
        } else if (typeof body.category === "string" && body.category) {
          // 分类批量：现扫一遍技能库取该分类全部目录（不走缓存，避免脏数据）
          var skills = scanSkills(root, ZH);
          for (var j = 0; j < skills.length; j++) {
            if (skills[j].cat === body.category) dirs.push(skills[j].dir);
          }
        } else {
          sendJson(res, 200, { ok: false, error: "need dirs:[...] or category:<cat-id>" });
          return;
        }
        var results = [], okCount = 0, failCount = 0, anyChanged = false;
        for (var k = 0; k < dirs.length; k++) {
          var r = setSkillDisabled(root, dirs[k], wantOff);
          if (r.ok) {
            okCount++;
            if (r.changed) anyChanged = true;
            results.push({ dir: dirs[k], ok: true, changed: r.changed, error: null });
          } else {
            failCount++;
            results.push({ dir: dirs[k], ok: false, changed: false, error: r.error });
          }
        }
        if (anyChanged) cache.payload = null;
        ctx.logger.info("dsh-skill-browser: toggle-batch " +
          (body.category ? "category=" + body.category : "dirs=" + dirs.length) +
          " -> " + (wantOff ? "disabled" : "enabled") +
          " (ok=" + okCount + ", fail=" + failCount + ", changed=" + anyChanged + ")");
        sendJson(res, 200, {
          ok: true,
          total: dirs.length,
          okCount: okCount,
          failCount: failCount,
          anyChanged: anyChanged,
          results: results
        });
      } catch (e) {
        sendJson(res, 200, { ok: false, error: String(e && e.message || e) });
      }
    });
  }

  // ── v1.9.0 视图分组（groups）──────────────────────────────
  // 分组只是"视图层归档"：写入 ~/.dsh/data/dsh-skill-browser/groups.json，
  // 技能目录本身既不移动也不改名，绝不触碰任何 SKILL.md。
  function readBody(req, done) {
    var chunks = [];
    req.on("data", function (c) { chunks.push(c); });
    req.on("end", function () {
      try { done(JSON.parse(Buffer.concat(chunks).toString("utf8")) || {}); }
      catch (e) { done({}); }
    });
  }

  function handleGroupsList(res) {
    var validDirs = [];
    try {
      var sk = scanSkills(root, ZH);
      for (var i = 0; i < sk.length; i++) validDirs.push(sk[i].dir);
    } catch (e) { /* root 不可用时不清空，只返回已有分组 */ }
    var out = listGroups(validDirs.length ? validDirs : null);
    out.storePath = storePath();
    sendJson(res, 200, out);
  }

  // POST /groups {action, ...}
  //   create   {name, emoji?, color?, parent?}   parent 为空 = 大类
  //   rename   {id, name?, emoji?, color?}
  //   move     {id, parent}          两级结构里调整归属（""=升为大类）
  //   delete   {id}                  删大类会连带删掉它的子类
  //   assign   {dir, gid}            gid 为空字符串 = 移出分组
  //   assign-batch {dirs:[...], gid}
  //   ai-classify {mode?}            AI 出「大类→子类」两级方案，**不落盘**
  //   ai-apply {plan, mode?}         用户确认后落盘（replace 覆盖旧 AI 组 / merge 只追加）
  //   ai-cover {id}                   AI 一键生成该分组封面图
  // Skill dirs must be plain single-segment names AND actually exist in the
  // current library. A group assignment is view-only, so an unknown dir is
  // always a client bug - reject it instead of polluting groups.json.
  var SAFE_SKILL_DIR_RE = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
  function knownSkillDirs() {
    var out = {};
    try {
      var list = scanSkills(root, ZH) || [];
      for (var i = 0; i < list.length; i++) out[list[i].dir] = true;
    } catch (e) { /* an unreadable root yields an empty set -> all dirs rejected */ }
    return out;
  }
  function validateDirs(dirs) {
    var known = knownSkillDirs();
    var good = [], bad = [];
    for (var i = 0; i < dirs.length; i++) {
      var d = String(dirs[i] || "");
      if (!d || !SAFE_SKILL_DIR_RE.test(d) || d === "." || d === "..") { bad.push(d); continue; }
      if (!known[d]) { bad.push(d); continue; }
      good.push(d);
    }
    return { good: good, bad: bad };
  }

  function handleGroupsPost(req, res) {
    readBody(req, function (body) {
      var action = String(body.action || "");
      try {
        if (action === "create") {
          var cg = createGroup(body.name, body.emoji, body.color, body.parent);
          sendJson(res, cg.ok ? 200 : 400, cg);
          return;
        }
        if (action === "rename") {
          var rg = renameGroup(String(body.id || ""), body.name, body.emoji, body.color);
          sendJson(res, rg.ok ? 200 : 400, rg);
          return;
        }
        if (action === "move") {
          var mg = moveGroup(String(body.id || ""), body.parent);
          sendJson(res, mg.ok ? 200 : 400, mg);
          return;
        }
        if (action === "delete") {
          var dg = deleteGroup(String(body.id || ""));
          sendJson(res, dg.ok ? 200 : 400, dg);
          return;
        }
        if (action === "assign") {
          var one = validateDirs([body.dir]);
          if (!one.good.length) { sendJson(res, 400, { ok: false, error: "无效的技能目录名：" + String(body.dir || "") }); return; }
          var as = assignSkill(one.good[0], body.gid);
          sendJson(res, as.ok ? 200 : 400, as);
          return;
        }
        // Kept for bulk moves from the client (not wired to a button yet).
        if (action === "assign-batch") {
          var dirs = Object.prototype.toString.call(body.dirs) === "[object Array]" ? body.dirs : [];
          var v = validateDirs(dirs.slice(0, BATCH_MAX));
          if (!v.good.length) { sendJson(res, 400, { ok: false, error: "没有有效的技能目录名" }); return; }
          var bulk = assignSkills(v.good, body.gid);
          bulk.rejected = v.bad;
          sendJson(res, 200, bulk);
          return;
        }
        // v1.9.9 模型发现探针：告诉面板「AI 分组会用哪个模型」，
        // 让别人装完插件零配置就知道能不能用、用的是哪个。
        // 不触发任何模型调用，只解析路由。
        if (action === "model-info") {
          describeModelRoute(ctx, runtime).then(function (r) {
            sendJson(res, 200, r);
          }).catch(function (e) {
            sendJson(res, 200, { ok: false, provider: "", model: "", source: "", error: String((e && e.message) || e) });
          });
          return;
        }
        // v1.9.7 关键词快速分组：零 token、毫秒级、完全确定。
        // 与 ai-classify 一样只出方案不落盘，用户确认后仍走 ai-apply。
        if (action === "kw-classify") {
          var kwSkills = scanSkills(root, ZH);
          if (!kwSkills.length) { sendJson(res, 400, { ok: false, error: "技能库为空或未找到技能" }); return; }
          try {
            sendJson(res, 200, keywordClassify(kwSkills));
          } catch (e) {
            ctx.logger.warn("dsh-skill-browser: kw-classify failed: " + (e && e.message));
            sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
          }
          return;
        }
        if (action === "clear-classify-cache") {
          var ccRes = grMod.clearClassifyCache ? grMod.clearClassifyCache() : { ok: false, error: "groups 模块不支持清缓存" };
          sendJson(res, ccRes.ok ? 200 : 500, ccRes);
          return;
        }
        if (action === "ai-classify") {
          var skills = scanSkills(root, ZH);
          if (!skills.length) { sendJson(res, 400, { ok: false, error: "技能库为空或未找到技能" }); return; }
          // Build a PLAN only - nothing is written until the user confirms via
          // ai-apply. Replacing existing groups must be an explicit choice.
          aiClassify(ctx, runtime, skills, { mode: body.mode }).then(function (r) {
            sendJson(res, r && r.ok ? 200 : 500, r);
          }).catch(function (e) {
            ctx.logger.warn("dsh-skill-browser: ai-classify failed: " + (e && e.message));
            sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
          });
          return;
        }
        if (action === "ai-apply") {
          var plan = body.plan;
          if (!plan || typeof plan !== "object") { sendJson(res, 400, { ok: false, error: "缺少分组方案 plan" }); return; }
          var skillsForPlan = scanSkills(root, ZH);
          if (!skillsForPlan.length) { sendJson(res, 400, { ok: false, error: "技能库为空或未找到技能" }); return; }
          var applied = applyPlan(plan, skillsForPlan, body.mode);
          sendJson(res, applied.ok ? 200 : 400, applied);
          return;
        }
        if (action === "ai-cover") {
          var gid = String(body.id || "");
          var listed = listGroups(null);
          var g = null;
          for (var i = 0; i < listed.groups.length; i++) {
            if (listed.groups[i].id === gid) { g = listed.groups[i]; break; }
          }
          if (!g) { sendJson(res, 404, { ok: false, error: "分组不存在：" + gid }); return; }
          var sample = [];
          for (var j = 0; j < g.members.length && sample.length < 12; j++) {
            var d = g.members[j];
            sample.push(ZH[d] ? d + "（" + ZH[d] + "）" : d);
          }
          aiCover(ctx, runtime, g, sample).then(function (r) {
            sendJson(res, r && r.ok ? 200 : 500, r);
          }).catch(function (e) {
            ctx.logger.warn("dsh-skill-browser: ai-cover failed: " + (e && e.message));
            sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
          });
          return;
        }
        sendJson(res, 400, { ok: false, error: "unknown action: " + action });
      } catch (e) {
        ctx.logger.warn("dsh-skill-browser: groups action failed: " + (e && e.message));
        sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
      }
    });
  }

  var handler = function (req, res) {
      if (!isLoopback(req)) { res.writeHead(403); res.end(); return; }
      var url = req.url || "/";
      var path = url.slice(0, url.indexOf("?") >= 0 ? url.indexOf("?") : url.length);
      var query = url.indexOf("?") >= 0 ? url.slice(url.indexOf("?") + 1) : "";

      // ── v1.6.0 液态玻璃球静态资源（LerSent001/orb MIT）：/dsh-skill-browser/orb/<name>.html ──
      if (path.indexOf(PREFIX + "/orb/") === 0 && req.method === "GET") {
        var orbName = path.slice((PREFIX + "/orb/").length);
        if (!/^orb-[a-zA-Z]+\.html$/.test(orbName)) { sendJson(res, 404, { error: "not found" }); return; }
        var orbPath = join(dirname(fileURLToPath(import.meta.url)), "orb", orbName);
        try {
          var orbData = readFileSync(orbPath);
          res.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
          res.end(orbData);
        } catch (e) { sendJson(res, 404, { error: "orb not found" }); }
        return;
      }
      if (path === PREFIX + "/health") {
        sendJson(res, 200, { ok: true, plugin: "dsh-skill-browser", version: VERSION, gen: LIVE.gen, root: root, source: detected.source });
        return;
      }

      // ── 运行时配置（设置页：技能库位置 / 自动台账开关） ──
      if (path === PREFIX + "/config" && req.method === "POST") {
        var cfgChunks = [];
        req.on("data", function (c) { cfgChunks.push(c); });
        req.on("end", function () {
          try {
            var body = JSON.parse(Buffer.concat(cfgChunks).toString("utf8")) || {};
            var next = loadRuntimeConfig();
            if (typeof body.skillsDir === "string") {
              var trimmed = body.skillsDir.trim();
              if (trimmed) next.skillsDir = trimmed; else delete next.skillsDir;
            }
            if (typeof body.ledgerEnabled === "boolean") next.ledgerEnabled = body.ledgerEnabled;
            var saved = saveRuntimeConfig(next);
            var re2 = detectRoot(config, next);
            root = re2.root;
            detected = re2;
            runtime = next;
            setLedgerRoot(ledger, root);
            cache.payload = null; cacheLedger.payload = null;
            ctx.logger.info("dsh-skill-browser: config updated -> root=" + (root || "(not found)") + " (source: " + re2.source + ")");
            sendJson(res, 200, { ok: saved, root: root, source: re2.source, runtime: next });
          } catch (e) {
            sendJson(res, 200, { ok: false, error: String(e && e.message || e) });
          }
        });
        return;
      }

      if (path === PREFIX + "/config") {
        if (!ledgerFile && root) resolveLedger(false);
        sendJson(res, 200, {
          ok: true,
          root: root,
          source: detected.source,
          runtime: runtime,
          ledgerEnabled: runtime.ledgerEnabled !== false,
          ledgerPath: ledgerFile || (root ? ledgerDefaultPath(root) : null),
          ledgerExists: ledgerFile ? existsSync(ledgerFile) : false,
          autoLogPath: root ? autoLogFilePath(root) : null
        });
        return;
      }

      if (path === PREFIX + "/skills") {
        var force = /(^|&)refresh=1(&|$)/.test(query);
        try {
          sendJson(res, 200, getPayload(force));
        } catch (e) {
          ctx.logger.warn("dsh-skill-browser: scan failed " + (e && e.message));
          sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
        }
        return;
      }

      if (path === PREFIX + "/skill") {
        var m = /(^|&)dir=([^&]*)/.exec(query);
        var dir = m ? decodeURIComponent(m[2]) : "";
        var body = dir ? readSkillBody(root, dir) : null;
        if (body == null) {
          sendJson(res, 404, { ok: false, error: "skill not found: " + dir });
          return;
        }
        sendJson(res, 200, { ok: true, dir: dir, content: body });
        return;
      }

      // ── v1.7.2 单技能启用/停用 ──
      if (path === PREFIX + "/toggle" && req.method === "POST") {
        handleToggle(req, res);
        return;
      }

      // ── v1.7.0 分类批量 / v1.7.2 全局批量启用停用 ──
      if (path === PREFIX + "/toggle-batch" && req.method === "POST") {
        handleToggleBatch(req, res);
        return;
      }

      if (path === PREFIX + "/groups" && req.method === "POST") {
        handleGroupsPost(req, res);
        return;
      }
      if (path === PREFIX + "/groups") {
        try { handleGroupsList(res); }
        catch (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); }
        return;
      }

      // 调用台账统计：GET /ledger/stats?from=&to=&gran=day|week|month|year&sort=&top=
      // 服务端聚合，只回聚合结果（不把上千条原始流水塞给前端）
      if (path === PREFIX + "/ledger/stats") {
        try {
          var stats = getLedgerStats({
            from: qp(query, "from"),
            to: qp(query, "to"),
            gran: qp(query, "gran"),
            sort: qp(query, "sort"),
            top: qp(query, "top")
          });
          sendJson(res, 200, stats);
        } catch (e) {
          ctx.logger.warn("dsh-skill-browser: ledger stats failed " + (e && e.message));
          sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
        }
        return;
      }
      if (path === PREFIX + "/ledger") {
        try {
          sendJson(res, 200, getLedgerPayload(/(^|&)refresh=1(&|$)/.test(query)));
        } catch (e) {
          ctx.logger.warn("dsh-skill-browser: ledger read failed " + (e && e.message));
          sendJson(res, 500, { ok: false, error: String(e && e.message || e) });
        }
        return;
      }

      // 语义层手动上报：{ skill, note, kind }
      if (path === PREFIX + "/ledger/report" && req.method === "POST") {
        var rpChunks = [];
        req.on("data", function (c) { rpChunks.push(c); });
        req.on("end", function () {
          try {
            var body = JSON.parse(Buffer.concat(rpChunks).toString("utf8")) || {};
            var out = reportFailure(ledger, body);
            sendJson(res, 200, out);
          } catch (e) {
            sendJson(res, 200, { ok: false, error: String(e && e.message || e) });
          }
        });
        return;
      }

      if (path === PREFIX + "/ledger/flush" && req.method === "POST") {
        flushNow(ledger);
        sendJson(res, 200, { ok: true, pending: ledger.queue.length });
        return;
      }

      if (path === PREFIX + "/ledger-detail") {
        var m2 = /(^|&)skill=([^&]*)/.exec(query);
        var skill = m2 ? decodeURIComponent(m2[2]) : "";
        if (!skill) { sendJson(res, 400, { ok: false, error: "missing skill" }); return; }
        if (!ledgerFile && root) resolveLedger(false);
        var text2 = ledgerFile ? readLedgerAtPath(ledgerFile) : null;
        var detail = text2 == null ? "" : (parseLedgerDetail(text2, skill) || "");
        // v1.9.6 性能：详情页默认只回最近 200 条（含总数），避免单技能上千条记录一次性塞给前端
        var m3 = /(^|&)limit=([^&]*)/.exec(query);
        var lim = m3 ? parseInt(decodeURIComponent(m3[2]), 10) : 200;
        if (!(lim > 0)) lim = 200;
        var allEntries = readAutoLog(root, skill);
        var autoEntries = allEntries.length > lim ? allEntries.slice(allEntries.length - lim) : allEntries;
        sendJson(res, 200, {
          ok: true, skill: skill, detail: detail,
          autoEntries: autoEntries, autoTotal: allEntries.length, autoLimit: lim
        });
        return;
      }

      // 系统目录选择框：POST /pick-dir → 宿主弹 Windows FolderBrowserDialog
      if (path === PREFIX + "/pick-dir" && req.method === "POST") {
        pickDirViaPowerShell().then(function (p) {
          if (p) {
            ctx.logger.info("dsh-skill-browser: pick-dir -> " + p);
            sendJson(res, 200, { ok: true, path: p });
          } else {
            sendJson(res, 200, { ok: true, path: null }); // 用户取消或失败
          }
        });
        return;
      }

      if (path === PREFIX + "/diag") {
        // 客户端诊断日志：POST 诊断信息，写入文件供后续排查
        if (req.method === "POST") {
          var chunks = [];
          req.on("data", function (c) { chunks.push(c); });
          req.on("end", function () {
            try {
              var body = JSON.parse(Buffer.concat(chunks).toString("utf8"));
              mkdirSync(dirname(DIAG_FILE), { recursive: true });
              appendFileSync(DIAG_FILE, JSON.stringify({ ts: new Date().toISOString(), diag: body }) + "\n", "utf8");
              sendJson(res, 200, { ok: true });
            } catch (e) {
              sendJson(res, 200, { ok: true, error: String(e) });
            }
          });
        } else {
          // GET 返回所有诊断记录
          try {
            if (existsSync(DIAG_FILE)) {
              var text = readFileSync(DIAG_FILE, "utf8");
              sendJson(res, 200, { ok: true, lines: text.split("\n").filter(Boolean).slice(-20).map(function(l){ try { return JSON.parse(l); } catch(e) { return l; } }) });
            } else {
              sendJson(res, 200, { ok: true, lines: [] });
            }
          } catch (e) {
            sendJson(res, 200, { ok: true, lines: [], error: String(e) });
          }
        }
        return;
      }

      // ── v1.9.4 热加载：POST /reload ──────────────────────────
      // 必须先回包再重载：重载会 dispose 当前实例，回包前做会断连接。
      if (path === PREFIX + "/reload" && req.method === "POST") {
        sendJson(res, 200, { ok: true, version: VERSION, gen: LIVE.gen, reloading: true });
        setTimeout(function () {
          selfReload(ctx, config).then(function (r) {
            ctx.logger.info("dsh-skill-browser: hot-reloaded (host half) -> " + r.version + " gen " + r.gen);
          }).catch(function (e) {
            ctx.logger.warn("dsh-skill-browser: hot reload failed: " + (e && e.message ? e.message : e));
          });
        }, 120);
        return;
      }

      // ── v2.2.50 退出并重启（桌面端）──────────────────────────
      // GET /restart-info：能不能重启、为什么不能、exe 与 PID 事实
      if (path === PREFIX + "/restart-info") {
        sendJson(res, 200, { ok: true, info: desktopRestartInfo(), restartLog: restartLogPath() });
        return;
      }
      // POST /restart-app {port}：先拉起接手脚本再回包（脚本自己等 1.2s 才动手）
      if (path === PREFIX + "/restart-app" && req.method === "POST") {
        var rInfo = desktopRestartInfo();
        if (!rInfo.available) { sendJson(res, 200, { ok: false, error: rInfo.reason, info: rInfo }); return; }
        // v2.2.52：exe 与数据根错配（被另一套客户端的环境变量污染）直接拒绝，绝不硬拉起跑错根的实例
        if (rInfo.pairMismatch) { sendJson(res, 200, { ok: false, error: rInfo.pairMismatch, info: rInfo }); return; }
        readBody(req, function (body) {
          var port = 0;
          try { port = parseInt(body && body.port, 10) || 0; } catch (ePort) { port = 0; }
          // v2.3.2：可选的「先把注册表里的持久变量删掉再重启」——持久值不清，重启多少次都白搭。
          // 白名单只认 ENV_KEYS 里的名字，绝不接受任意注册表键名；HKLM（机器级）需管理员权限，删不掉就如实回报。
          var purged = [], purgeFailed = [], purgeWant = [];
          try {
            var arr = (body && body.purge) || [];
            for (var ai = 0; ai < arr.length; ai++) {
              var nm = String(arr[ai] || "");
              var known = false;
              for (var ki = 0; ki < ENV_KEYS.length; ki++) { if (ENV_KEYS[ki].name === nm) { known = true; break; } }
              if (known && purgeWant.indexOf(nm) < 0) purgeWant.push(nm);
            }
          } catch (ePurge) {}
          for (var pj = 0; pj < purgeWant.length; pj++) {
            var pn = purgeWant[pj];
            try {
              delete PERSIST_ENV_CACHE[pn];
              var srcNow = String(persistentEnvSource(pn));
              if (srcNow.indexOf("user") >= 0) {
                execFileSync("reg", ["delete", "HKCU\\Environment", "/v", pn, "/f"], { stdio: ["ignore", "pipe", "pipe"], windowsHide: true, timeout: 6000 });
                delete PERSIST_ENV_CACHE[pn];
                var srcAfter = String(persistentEnvSource(pn));
                if (srcAfter.indexOf("user") >= 0) throw new Error("删除后仍然存在（可能被组策略/别的进程立刻写回）");
                if (srcAfter.length) purgeFailed.push(pn + "：用户级已删，但机器级(HKLM)仍在，需管理员手动删除");
                else purged.push(pn);
              } else if (srcNow.length) {
                purgeFailed.push(pn + "：是机器级(HKLM)变量，需要管理员权限手动删除");
              }
            } catch (eDel) {
              purgeFailed.push(pn + "：" + (eDel && eDel.message ? eDel.message : String(eDel)));
            }
          }
          if (purged.length || purgeFailed.length) ctx.logger.info("dsh-skill-browser: env purge -> purged=[" + purged.join(",") + "] failed=[" + purgeFailed.join("; ") + "]");
          var started = null;
          try {
            started = spawnDesktopRestart(rInfo, port);
          } catch (eSpawn) {
            sendJson(res, 200, { ok: false, error: "拉起重启脚本失败：" + (eSpawn && eSpawn.message ? eSpawn.message : eSpawn), purged: purged, purgeFailed: purgeFailed });
            return;
          }
          ctx.logger.info("dsh-skill-browser: restart-app requested -> parent " + rInfo.parentPid);
          // 必须等 WMI 真正接管 stage2 再回包：前台脚本没接管成功就回包，内核随后被关时脚本会连坐消失
          pollStage2Launch(started.log, started.baseSize, 4000, function (launched, why) {
            if (!launched) ctx.logger.warn("dsh-skill-browser: restart-app launch not confirmed (" + why + "), see " + started.log);
            sendJson(res, 200, {
              ok: true, restarting: true, launched: launched,
              env: rInfo.env, launchWhy: why,
              parentPid: rInfo.parentPid, hostPid: rInfo.hostPid,
              appPath: rInfo.appPath, log: started.log,
              purged: purged, purgeFailed: purgeFailed,
              // v2.2.53：官方版专属提示（不拦重启，只告诉用户环境可能被另一套客户端污染）
              warn: rInfo.officialEnvMismatch || ""
            });
          });
        });
        return;
      }

      // ── v1.9.4 热加载探针：GET /rev（gen 变了 = 宿主半已换新）──
      if (path === PREFIX + "/rev") {
        sendJson(res, 200, { ok: true, version: VERSION, gen: LIVE.gen, clientRev: LIVE.clientRev || null, ts: Date.now() });
        return;
      }

      // ── v2.0.0 MCP 管理：列表 / 状态 / 工具清单 / 统计 / 启停 / 重连 / 导出 ──
      function readMcpBody(cb) {
        var chunks = [];
        req.on("data", function (c) { chunks.push(c); });
        req.on("end", function () {
          var obj = {};
          try { obj = JSON.parse(Buffer.concat(chunks).toString("utf8") || "{}"); } catch (e) { obj = {}; }
          cb(obj);
        });
      }
      if (path === PREFIX + "/mcp/local-scan") {
        try { sendJson(res, 200, scanLocalMcp(ctx)); }
        catch (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); }
        return;
      }
      if (path === PREFIX + "/mcp/ai-diagnose") {
        mcpAiDiagnose(ctx).then(function (r) { sendJson(res, r && r.ok ? 200 : 500, r); })
          .catch(function (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); });
        return;
      }
      if (path === PREFIX + "/mcp/ai-fix/apply" && req.method === "POST") {
        readBody(req, function (body) {
          mcpAiFixApply(ctx, (body && body.actions) || []).then(function (r) { sendJson(res, 200, r); })
            .catch(function (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); });
        });
        return;
      }
      if (path === PREFIX + "/mcp/servers") {
        var msq = /(?:^|&)sessionId=([^&]+)/.exec(query);
        var msid = msq ? decodeURIComponent(msq[1]) : "";
        try { sendJson(res, 200, collectMcp(ctx, /(^|&)(refresh=1|t=)/.test(query), msid)); }
        catch (e) {
          ctx.logger.warn("dsh-skill-browser: mcp list failed " + (e && e.message));
          sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
        }
        return;
      }
      // ── v2.2.16 按对话（per-session）逐项 MCP 开关 ──
      // 语义：只对指定对话遮住该 MCP 的 loader 工具，使其目录从句系统提示消失；
      //       MCP 进程不杀、其他对话不受影响、切换可逆。
      if (path === PREFIX + "/session-mcp" && req.method === "GET") {
        var mq = /sessionId=([^&]+)/.exec(query);
        var sidQ = mq ? decodeURIComponent(mq[1]) : "";
        try { sendJson(res, 200, getSessionMcpState(ctx, sidQ)); }
        catch (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); }
        return;
      }
      if (path === PREFIX + "/session-mcp/toggle" && req.method === "POST") {
        readMcpBody(function (body) {
          var r;
          try {
            r = setSessionMcpEnabled(ctx, String(body.sessionId || ""),
              String(body.serverId || ""), body.enabled === true);
          } catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
          sendJson(res, r.ok ? 200 : 500, r);
        });
        return;
      }
      if (path === PREFIX + "/session-mcp/servers" && req.method === "GET") {
        try { sendJson(res, 200, { ok: true, servers: listLoaderTools(ctx) }); }
        catch (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); }
        return;
      }
      if (path === PREFIX + "/mcp/stats") {
        try { sendJson(res, 200, getMcpStats({ since: qp(query, "since") })); }
        catch (e) {
          ctx.logger.warn("dsh-skill-browser: mcp stats failed " + (e && e.message));
          sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
        }
        return;
      }
      if (path === PREFIX + "/mcp/stats/clear" && req.method === "POST") {
        try { sendJson(res, 200, clearMcpStats()); }
        catch (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); }
        return;
      }
      if (path === PREFIX + "/mcp/export") {
        try { sendJson(res, 200, exportMcp(ctx, { mask: /(^|&)mask=1(&|$)/.test(query) })); }
        catch (e) {
          ctx.logger.warn("dsh-skill-browser: mcp export failed " + (e && e.message));
          sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
        }
        return;
      }
      if (path === PREFIX + "/mcp/residue") {
        try { sendJson(res, 200, detectMcpResidue(ctx)); }
        catch (e) {
          ctx.logger.warn("dsh-skill-browser: mcp residue detect failed " + (e && e.message));
          sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
        }
        return;
      }
      if (path === PREFIX + "/mcp/residue/clean" && req.method === "POST") {
        try {
          var cres = cleanMcpResidue(ctx);
          ctx.logger.info("dsh-skill-browser: mcp residue cleaned=" + cres.cleaned);
          sendJson(res, 200, cres);
        } catch (e) {
          ctx.logger.warn("dsh-skill-browser: mcp residue clean failed " + (e && e.message));
          sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
        }
        return;
      }
      if ((path === PREFIX + "/mcp/enable" || path === PREFIX + "/mcp/disable") && req.method === "POST") {
        var wantEnable = path.indexOf("/mcp/enable") >= 0;
        readMcpBody(function (body) {
          var r;
          try { r = setMcpEnabled(ctx, String(body.id || ""), wantEnable); }
          catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
          sendJson(res, r.ok ? 200 : 500, r);
        });
        return;
      }
      // v2.2.15: 批量启停 —— 一键全关 / 全开 / 按 id 列表局部开启。
      // body: { ids?: string[], all?: boolean, enable: boolean }
      //   all=true  → 对当前全部 MCP 生效（忽略 ids）
      //   ids=[..]  → 只对列出的 id 生效（局部开启）
      if ((path === PREFIX + "/mcp/enable-batch" || path === PREFIX + "/mcp/disable-batch") && req.method === "POST") {
        var wantEnableBatch = path.indexOf("/mcp/enable-batch") >= 0;
        readMcpBody(function (body) {
          var out;
          try {
            var data = collectMcp(ctx, true);
            var all = (data && data.servers) ? data.servers : [];
            var targets;
            if (body && body.all === true) {
              targets = all.map(function (s) { return s.id; });
            } else {
              var want = Array.isArray(body && body.ids) ? body.ids : [];
              targets = want.map(String);
            }
            var results = [], okCount = 0, failCount = 0;
            targets.forEach(function (id) {
              var one;
              try { one = setMcpEnabled(ctx, id, wantEnableBatch); }
              catch (e) { one = { ok: false, error: String((e && e.message) || e) }; }
              if (one && one.ok) okCount++; else failCount++;
              results.push({ id: id, ok: !!(one && one.ok), error: (one && one.error) || "" });
            });
            out = {
              ok: failCount === 0,
              enable: wantEnableBatch,
              total: targets.length,
              okCount: okCount,
              failCount: failCount,
              results: results
            };
            if (failCount > 0) {
              ctx.logger.warn("dsh-skill-browser: mcp batch " + (wantEnableBatch ? "enable" : "disable") +
                " partial fail " + failCount + "/" + targets.length);
            } else {
              ctx.logger.info("dsh-skill-browser: mcp batch " + (wantEnableBatch ? "enable" : "disable") +
                " ok " + okCount + " item(s)");
            }
          } catch (e) { out = { ok: false, error: String((e && e.message) || e) }; }
          sendJson(res, out.ok ? 200 : (out.failCount > 0 ? 207 : 500), out);
        });
        return;
      }
      if (path === PREFIX + "/mcp/uninstall" && req.method === "POST") {
        readMcpBody(function (body) {
          var r;
          try { r = uninstallMcp(ctx, String(body.id || "")); }
          catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
          sendJson(res, r.ok ? 200 : 500, r);
        });
        return;
      }
      // ── v2.0.6: MCP 市场 ──
      if (path === PREFIX + "/mcp/market") {
        (async function () {
          var r;
          try { r = await buildMarket(ctx, { refresh: /(^|&)refresh=1/.test(query) }); }
          catch (e) {
            ctx.logger.warn("dsh-skill-browser: mcp market failed " + (e && e.message));
            r = { ok: false, error: String((e && e.message) || e) };
          }
          if (!r || r.ok === false) sendJson(res, 500, r || { ok: false, error: "unknown error" });
          else sendJson(res, 200, r);
        })().catch(function (e) {
          ctx.logger.warn("dsh-skill-browser: mcp market async failed " + (e && e.message));
          sendJson(res, 500, { ok: false, error: String((e && e.message) || e) });
        });
        return;
      }
      if (path === PREFIX + "/mcp/market/install" && req.method === "POST") {
        readMcpBody(function (body) {
          var r;
          try { r = installMcp(ctx, body || {}); }
          catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
          sendJson(res, r && r.ok ? 200 : 500, r);
        });
        return;
      }
      if (path === PREFIX + "/mcp/market/uninstall" && req.method === "POST") {
        readMcpBody(function (body) {
          var r;
          try { r = uninstallMcp(ctx, String((body && body.id) || "")); }
          catch (e) { r = { ok: false, error: String((e && e.message) || e) }; }
          sendJson(res, r && r.ok ? 200 : 500, r);
        });
        return;
      }
      // v2.2.29 断开连接：只关当前连接，不改配置（区别于「停用」）
      if (path === PREFIX + "/mcp/disconnect" && req.method === "POST") {
        readMcpBody(function (body) {
          Promise.resolve(disconnectMcp(ctx, String(body.id || ""))).then(function (r) {
            sendJson(res, r && r.ok ? 200 : 500, r);
          }).catch(function (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); });
        });
        return;
      }
      if (path === PREFIX + "/mcp/reconnect" && req.method === "POST") {
        readMcpBody(function (body) {
          Promise.resolve(reconnectMcp(ctx, String(body.id || ""))).then(function (r) {
            sendJson(res, r && r.ok ? 200 : 500, r);
          }).catch(function (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); });
        });
        return;
      }

      if (path === PREFIX + "/author-stats" && req.method === "GET") {
        var _q = String(req.url || "").split("?")[1] || "";
        var _rng = (_q.indexOf("range=month") >= 0) ? "month" : "total";
        var _force = _q.indexOf("force=1") >= 0;
        getAuthorStats(_rng, _force).then(function (r) { sendJson(res, 200, r); })
          .catch(function (e) { sendJson(res, 200, { ok: false, stats: {}, error: String((e && e.message) || e) }); });
        return;
      }

      // ── v2.1.6: 插件自更新（所有带 UI 插件共用这一套后端）──────────────
      // GET  ?pkg=<name>          检查是否落后于 npm 最新版
      // POST ?pkg=<name>          真安装到 profile（仅 registry 安装；link/file 拒绝）
      // GET                       最近一次安装日志（页面刷新后还能看）
// v2.4.0: 近 14 日逐日下载量（客户端「下载趋势」页；?force=1 跳过 10 分钟缓存）
      if (path === PREFIX + "/author-trend" && req.method === "GET") {
        var _tq = String(req.url || "");
        getAuthorTrend(_tq.indexOf("force=1") >= 0).then(function (r) { sendJson(res, 200, r); })
          .catch(function (e) { sendJson(res, 200, { ok: false, days: [], totals: {}, pkgs: {}, error: String((e && e.message) || e) }); });
        return;
      }
      if (path === PREFIX + "/plugin-update" && req.method === "GET") {
        var _um = /(?:^|&)pkg=([^&]+)/.exec(query || "");
        var _upkg = _um ? decodeURIComponent(_um[1]) : "";
        if (!_upkg) { sendJson(res, 400, { ok: false, error: "missing pkg" }); return; }
        suMod.checkUpdate(_upkg).then(function (r) { sendJson(res, 200, r); })
          .catch(function (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); });
        return;
      }
      if (path === PREFIX + "/plugin-update-apply" && req.method === "POST") {
        var _am = /(?:^|&)pkg=([^&]+)/.exec(query || "");
        var _apkg = _am ? decodeURIComponent(_am[1]) : "";
        if (!_apkg) { sendJson(res, 400, { ok: false, error: "missing pkg" }); return; }
        suMod.applyUpdate(_apkg).then(function (r) {
          if (r && r.ok) ctx.logger.info("dsh-skill-browser: updated " + _apkg + " -> " + (r.latest || "?") + " via " + (r.packageManager || "?"));
          sendJson(res, 200, r);
        }).catch(function (e) { sendJson(res, 500, { ok: false, error: String((e && e.message) || e) }); });
        return;
      }
      if (path === PREFIX + "/plugin-update-log" && req.method === "GET") {
        sendJson(res, 200, { ok: true, log: suMod.lastLog() });
        return;
      }

      sendJson(res, 404, { ok: false, error: "unknown path" });
    };

    return {
      handler: handler,
      dispose: function () {
        try { if (offTools) offTools(); } catch (e) {}
        try { if (offMcp) offMcp(); } catch (e) {}
      }
    };
  }
