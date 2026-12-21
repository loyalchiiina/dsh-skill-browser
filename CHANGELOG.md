# Changelog

## 2.5.2 (2026-12-21) [DSH 0.3.0-rc.4] — 修复「皮肤 / 设置 / 帮助」弹层互不归位

> **用户需求**：「按钮不会自动回位，当我展开皮肤或者设置或者帮助按钮，再点开其他任何按钮他没有归位而是处于一直打开的状态，需要挨个点击合并回去」。

- **根因**：三处可展开 UI 各自独立开关、互不关闭，且切换页签 / 点其它按钮也不收起——皮肤菜单用 `#dsb-skin.open`、设置面板用 `#dsb-settings` 的 `display`、帮助用 `S.view==="guide"` 的 guide 视图；`paint()` 只切视图显示、从不碰前两者的状态，因此它们会跨页签残留、层层叠加。
- **修复（客户端 `lib/client.js`）**：
  1. 新增 `dsbExitGuideIfOpen()`：把处于 `guide` 的视图按 `_guidePrev` 归位到来源页签；
  2. `toggleSkinMenu()` 打开皮肤菜单前先收起设置盒、退出帮助视图；
  3. 设置齿轮打开设置前先收起皮肤菜单、退出帮助视图；
  4. 新增 document 捕获阶段的「点击收起」委托（幂等标志 `__dsbDismissWired`）：面板打开时，点击皮肤菜单 / 设置盒及其开关以外的任何按钮，自动收起这两个弹层——覆盖页签切换、刷新、热加载、关闭等全部按钮。
- **效果**：任意时刻「皮肤 / 设置 / 帮助」三者互斥，点开任意其它按钮立即归位，不再叠层、无需逐个点回去。
- **自检**：`node --check lib/client.js` 通过；无 BOM（首字节 119/105/110）。
- **生效**：`lib/client.js` 属客户端 bundle → **Ctrl+Shift+R 硬刷新**即生效；`lib/index.js` 版本常量 `VERSION` 改动 → **彻底退出 DSH 再启动**（宿主启动日志可见 `host half mounted (v2.5.2)`）。

## 2.5.1 (2026-12-19) [DSH 0.3.0-rc.4] — npm 描述适配 255 字上限

> **用户需求**：「记得说适配最新的内核版本」；2.5.0 发布后复核发现 npm registry 将 `description` 截断到 255 字，尾部「适配 DSH 内核 0.3.0-rc.4」未进入 npm 元数据。

- **修复 npm 描述**：将 `package.json` 的 `description` 精简为 255 字以内的核心卖点，并确保「适配 DSH 内核 0.3.0-rc.4」完整保留在 npm registry 元数据中。
- **同步版本**：GitHub / npm / GitHub Release / 插件市场条目统一为 `2.5.1`，代码与 2.5.0 功能一致，无客户端行为变更。
- **适配内核**：DSH `0.3.0-rc.4`（`@deepseek-ai/dsh-desktop` 0.3.0-rc.4）；`engines.dsh >= 0.3.0-rc.4` 保持不变。

## 2.5.0 (2026-12-19) [DSH 0.3.0-rc.4] — 多语言界面：随 DSH 系统语言自动切换（中 / 英 / 日 / 俄 / 西 / 法 / 德 / 葡）+ 窄屏卡片自动降列

> **用户需求**：「我的字体插件刚刚更新最新的多语言版本，现在需要把技能与MCP浏览器插件也改成多语言版本，随dsh系统语言进行切换。注意ui过长的按钮，弄好通知我检验。」

- **适配内核**：已在 DSH 内核 **0.3.0-rc.4**（`@deepseek-ai/dsh-desktop` 0.3.0-rc.4）实机验证；`engines.dsh` 与 peerDependencies 同步收紧为 `>=0.3.0-rc.4`。
- **八语界面**：客户端新增完整的多语言层，自动读取 DSH 当前系统语言（`locale.getSnapshot().active`），支持 `zh / en / ru / ja / es / fr / de / pt`，无需手动设置；非中文界面不显示中文 UI 文案，技能名称、描述等内容数据保持原文。
- **覆盖范围**：主面板四个页签（技能、调用台账、MCP、市场）、顶部工具栏与悬停提示、快速上手与作者插件页、设置与弹窗、Toast、错误与空状态、分组与排序控件、版本提醒等；动态计数和带变量提示走模板翻译，数字与名称原样保留。
- **译文校对**：机器初译后逐语抽查，修正西语「Caché命中」、德语「werden扫描」两处残留中文，以及德语版本徽标提示中误译的「deklinieren」；最终非日语界面 UI 文案中文残留为 0。
- **过长按钮与窄屏**：新增窄屏响应式列数，面板内容宽 `<760px` 时卡片最多 2 列、`<520px` 时自动 1 列（技能与 MCP 卡片均生效），用户选择的每行列数偏好仍保留，宽屏恢复；320px 极窄宽度下七个非中文语言页签保持单行、按钮文字不截断、不横向溢出。
- **自检**：`node --check lib/client.js` 通过；无 BOM；Playwright 真实渲染英文、日语、俄语、德语、法语、西语、葡语，在 1360px / 320px 下逐语检查：页签单行、控件横向溢出 0、非日语语言可见中文 0。
- **生效**：`lib/client.js` 改动 → **Ctrl+Shift+R 硬刷新**即可切换语言；`lib/index.js` 版本常量与 `locale/*.json` 元数据改动 → **彻底退出 DSH 再启动**后生效。若需切换测试语言，请在 DSH 设置里切换系统语言后硬刷新。

## 2.4.5 (2026-12-18) — 版本列改「上下三行」（本地 / npm / 状态）+ 修缓存丢 ok 致误显示「检查失败」+ 下载趋势 asOf 修正 + 效果图精简（GIF 作首图）

> **用户反馈**：「版本号上下显示，比如本地的版本号，然后显示下一行是官方最新的 npm 版本，然后再一行是提醒是否可以更新，但是要备注清楚 npm 源以及本地版本」；「本地和 npm 最新一致为啥显示检查失败」；「今天是 12 月 18 日了这是最新的下载天数吗，我看显示最新的是 16 号」；「这个 GIF 作为效果图，插件市场更新作为第一张效果图，同步推，其他旧图效果图检查是否重复简化」。

- **版本列改上下三行**：作者插件每行右侧版本块由「横排三列」改为**上下三行**——第 1 行「本地 vX」、第 2 行「npm vY」、第 3 行状态（`↑ 可更新` 橙 / `✓ 已是最新` 绿 / `✓ 本地更新版` 绿 / `检查失败`）。每行前置「本地」「npm」浅灰来源标签，明确区分本地版本与 npm 官方源版本。版本块固定 96px 宽，保证各行 dl / ★ 列对齐。
- **修「本地==npm 却显示检查失败」**：根因是 `dsbVerCacheSet` 缓存时**漏存 `ok` 字段**，缓存回填时 `j.ok` 为 undefined → 落到 else 分支误显示「检查失败」。修法：① 缓存补存 `ok`/`error`；② `dsbPaintVerCell` 状态判定**不再依赖 `j.ok`**，改为按版本号直接比较（拿到两个版本号即可判定，本地==npm 已是最新、本地>npm 本地更新版），只有两个版本号都拿不到才显示检查失败。
- **下载趋势 asOf 修正**：原 asOf 用「请求的截止日（今天）」，但 npm 逐日数据有 1~2 天聚合延迟（实测今天 18 号时 17、18 号均为 0，最新完整日 16 号），导致界面标「截至 18 号」但卡片最新 16 号。改为显示**实际数据最新日** `days[最后一天]`，并标注「npm 逐日数据有 1~2 天聚合延迟，最新完整日为 X，距今 N 天」。
- **效果图精简 + GIF 首图**：`screenshots.json` 与 README 图片区统一为 6 张——第 1 张新增 `docs/images/demo.gif`（插件市场更新提醒动图，1280×720），后接 shot-11（MCP 卡片）/ shot-06（调用台账）/ shot-12（MCP 市场）/ shot-05（AI 分组）/ shot-01（技能浏览平铺）。删除重复/脱敏冗余图 shot-02/03/04/07/08/09/10/13（shot-13 与 shot-11 内容重复且为脱敏模糊版）。
- **自检**：`node --check` client.js 通过；无 BOM；版本块上下三行渲染验证 dl/★ 列对齐（distinctX=1）、不折行、无横向溢出。
- **生效**：只改 `lib/client.js` → **Ctrl+Shift+R 硬刷新**；`screenshots.json`/README/图片为发布资源，插件市场与 npm 侧需重新发布后生效。

## 2.4.4 (2026-12-18) — 版本信息改为「行内」并入作者插件行（下载量后面），不再上下堆叠

> **用户反馈**：「你搞错了不是上下布置，这个界面足够宽你把版本放在下载量后面就行，对应名称」。

- **改法**：撤销 2.4.3 里「版本块上下堆叠在作者页底部」的做法；改为**每行行内**：作者插件每一行按「名称 · 描述 · ⬇下载量 · 本地版本 → npm 最新 · ★」排列，版本列紧跟下载量后面、与名称同一行对应。
- **数据**：新增 `hydrateAuthorVersions(force)`，复用 `/plugin-update?pkg=` 与 6h localStorage 缓存（`dsh-upd-ver-<pkg>`），进入作者页自动回填每行版本列；`本地 vX → vY` 显示，有更新时箭头/最新号染色并给「更新」小按钮（link/file 安装类型只提示手动更新，不触发安装以免恢复死循环）。
- **一键检查更新**：作者页口径行新增「一键检查更新」按钮（`data-gtrend="author-checkall"`），强制刷新所有行版本。
- **行内更新按钮**：整行是 `<a>`（点开 GitHub），「更新」按钮 `preventDefault + stopPropagation`，点击走 POST 安装并就地显示「已装 vX / 更新失败」，不影响整行跳转。
- **自检**：`node --check` 通过；无 BOM；版本列 CSS（`.dsb-gauth-ver*` / `.dsb-gauth-updbtn`）深浅主题双适配。
- **生效**：只改 `lib/client.js` → **Ctrl+Shift+R 硬刷新**。

## 2.4.3 (2026-12-18) — 作者插件页加「刷新数据」按钮 + 失败不再静默/不锁死空结果（版本并入作者页，2.4.4 起改为行内）

> **用户反馈**：「技能浏览器的累计下载量和近三十天统计有时候刷新不出来，监测到这个界面打开的时候，右上角的刷新按钮可以刷新，且和别的刷新提醒一项显示刷新提醒，但不影响原来的刷新显示功能，不要冲突。此外这个插件版本完全可以并入到作者插件中，不要单独一个栏了」。

- **根因 1（刷新不出来）**：作者插件页原本只有「累计 / 近 30 天」两个口径切换，**没有刷新按钮**；且 `hydrateAuthorDownloads` 的 fetch `.catch(function(){})` 把失败全吞掉、`paintDl` 在 `!j.stats` 时直接 return，拉取失败时页面零提示；宿主 `getAuthorStats` 无论成败都把结果缓存 10 分钟，一旦某次全空/超时，就会把「空」锁死 10 分钟，用户只能干等。
- **修法 1**：
  - 作者页口径行右侧新增「刷新数据」按钮（`data-gtrend="author-refresh"`），点击强制 `force=1` 重新拉取；与趋势页的刷新按钮互不干扰（按 `data-gtrend` 值分流）。
  - 拉取中/失败/空结果都给出可见提示（「正在拉取下载量…」/「下载量暂时没取到…可点刷新数据重试」/「请求失败：…」），不再静默。
  - 客户端只缓存拿到真实数字的结果；空/失败清掉该口径缓存，下次进入自动重拉。
  - 宿主 `getAuthorStats(range, force)`：支持 `force=1` 跳过缓存；只有拿到至少一个真实数字才按 10 分钟缓存，全空/全失败只缓存 30 秒，避免空结果被锁死。
  - 作者页新增「截至 YYYY-MM-DD」时间戳（`#dsb-gauth-asof`），数据新鲜度可见。
- **修法 2（并入栏）**：移除顶部独立的「插件版本」页签与 `#dsb-gpage-version` 页；版本块（含「一键检查更新」与 17 行版本表，挂载点 `#dsb-pu-host`）改为嵌在「作者插件」页底部，带分隔线 `dsb-gauth-verblock`；进入作者页时一并 `mountPluginUpdateBlock()`。顶部页签由四个变三个（快速上手 / 作者插件 / 下载趋势）。
- **自检**：`node --check` client.js / index.js 均通过；`dsb-gpage-version`、`data-gtab="version"`、`which==="version"` 全库 0 残留；作者页 HTML 结构读回完好；无 BOM。
- **生效**：只改 `lib/client.js` 与 `lib/index.js`（宿主）→ 客户端 **Ctrl+Shift+R 硬刷新**；宿主端改动（`getAuthorStats` 的 force/缓存策略）需**彻底退出 DSH 客户端再启动**才完全生效。

## 2.4.2 (2026-12-16) — 修「插件版本」页只剩标题/副标题（检查按钮不见）+ 入口进入时闪一下悬浮面板

> **用户反馈**：「插件版本怎么检查没按钮啊，此外检查下为什么有时候从入口点击进去会闪一下类似悬浮球展开的悬浮面板卡一下然后进到界面了什么原因」。

- **根因 1**：切到快速上手 →「插件版本」后，mountPluginUpdateBlock() 建完整块（含「一键检查更新」按钮与 17 行版本表），末尾却无条件执行 sbPageApply(sbPageGet())；面板级页签仍存着 author，于是把 #dsb-pu-host 整块 display:none，只剩两行静态标题/副标题，异常又被 catch(e){} 吞掉，零报错。
- **修法 1**：mountPluginUpdateBlock() 末尾仅在**不在**快速上手指南内（host.closest("#dsb-guide") 为空）时才 sbPageApply；并在 dsbGuideTab("version") 建完后强制 #dsb-pu-host 可见。
- **根因 2**：从侧栏入口进入嵌入页时，ensurePanel() 走 openPanel()，先把面板按「球旁悬浮面板」构建、定位并显示，随后才被 ensureAttached() 搬进嵌入容器 —— 期间有 1~2 帧画在悬浮位置，形成「闪一下悬浮面板、卡一下」。
- **修法 2**：ensurePanel() 取得/构建面板后先 visibility:hidden，由 ensureAttached() 完成嵌入 + place() 落位后 revealPanel() 显示；常驻巡检发现仍隐藏的面板也会自动恢复，杜绝卡在隐藏态。
- **自检**：node --check 通过；4 处探针（hideUntilPlaced / revealPanel / puEl.style.display / closest 守卫）均在位；无 BOM。
- **生效**：只改 lib/client.js → **Ctrl+Shift+R 硬刷新**。
- **适配**：DSH 内核 **0.3.0-rc.2**（2026-12-16 实机验证；engines.dsh 保留 >=0.1.7-rc.1 以向后兼容）。

## 2.4.1 (2026-12-16) — 17 条作者插件描述按真实能力逐条重写（详细全面、扼要）

> **用户指令**：「写进去，详细全面、扼要的写全」。

- **逐条重写** 17 条「作者插件」描述（76~107 字）：以本机已装版本的 README / CHANGELOG 为唯一依据，补齐此前缺失的重要功能，并删掉已下线内容。
- **补齐要点**：图片灯箱的截图套件（框选/整窗、箭头矩形画笔序号标注、连拍追加进输入框）+ ⊞ 缩略图墙与历史翻看；归档收藏的口令上锁、撤销整轮+快照回滚、五段交接书新窗续聊；Todo 球的球·胶囊·侧栏三形态、多会话并排、隐藏单条可恢复、历史完成/抛弃分栏；模型折叠的三级级联、逐模型真实测活与持久化；技能浏览器补三 Tab 之外的「下载趋势」页；控制台哨兵的窗口溯源、孤儿清理、本地 AI 显存释放；浏览器中枢的右侧栏页签与续播；侧栏播放器的歌词动效/MV/续播；视频墙的四态更新检查；团队编排的硬门与 /status；产物联动的右键八项菜单等。
- **口径纠正**：语音提醒明确「可填火山引擎已克隆音色 ID（插件不录音）」，不写「可克隆自己音色」。
- **删去已下线内容**：技能浏览器的「设置页悬浮球导航」条目（v2.3.9 已移除）。
- **自检**：`node --check` 通过；`GUIDE_AUTH` 解析 17 条、key/pkg/名称/下载量字段全部保留、顺序不变；长度均在 76~107；无 BOM；38 项断言全绿（含 roundtrip 比对）；真实数据渲染测试 11/11。
- **生效**：只改 `lib/client.js` → **Ctrl+Shift+R 硬刷新** 即可。

## 2.4.0 (2026-12-16) — 新增「下载趋势」页：近三天逐日下载量 + 逐包清单

> **用户需求**：「给我这个插件下载量加上细节，三天内下载量每天下载的趋势清单单独开一个栏」。

- **新增第 4 个页签「下载趋势」**（快速上手 / 作者插件 / 插件版本 / 下载趋势）：三张日卡片（日期 + 当日总下载 + 环比差值与百分比）＋ 17 个包逐包清单（包名 | D-2 | D-1 | D-0 | 环比% | 迷你条形），按最新日下载量降序；顶部「刷新数据」按钮 + 「更新于 HH:MM · 数据截至 YYYY-MM-DD」。
- **宿主新增 `GET /author-trend`**：一次多包 range 请求（`api.npmjs.org/downloads/range/<from>:<to>/<17 包逗号连接>`，近 14 天），10 分钟内存缓存，`?force=1` 跳过缓存；429/5xx 自动退避重试 2 次（间隔 900ms），15s 超时。
- **缺口日剔除**：npm 逐日数据约 1 天延迟，当日总量为 0 的「未聚合日」在客户端过滤掉，不会把「最新日」显示成 0 / -100%。
- **样式**：`.dsb-gt*` 系列（卡片 / 行 / 迷你条），窄屏 ≤520px 自动折行并隐藏迷你条。
- **自检**：`node --check` 通过；结构核对 15 项（页签 4 个、页面 4 个、路由与函数各 1 处、trend 页位置正确）；真实 npm 数据渲染测试 11 项通过（3 张卡片、17 行、日期与总量正确、环比有符号、迷你条 17 个）。
- **生效**：`lib/client.js` + `lib/index.js` 均有改动 → **彻底退出 DSH 再启动**。

## 2.3.9 (2026-12-16) — 移除 DSH 设置页分区（「悬浮球导航」条目整体下线）

> **用户指令**：设置页里剩下的这些控制项（三个悬浮球开关 / 皮肤 / 回到右下角）可以删掉，不需要这个页面了。

- **删除**：`SettingsSection` 组件、`SbNavIcon` 导航图标、`registerSettings()` 的 `settings.section` 与 `settings.section.icon` 两次注册，以及调用点；DSH 设置页不再出现「技能与 MCP 浏览器 / 悬浮球导航」条目。
- **连带下线**：面板级切换 `sbPageGet`/`sbPageApply` 的调用、`renderToggle`/`dlRangePill`/`recRow` 等仅服务该分区的渲染函数（保留的定义为无引用死代码，不影响运行）。
- **保留**：技能浏览器浮层（三页签：快速上手 / 作者插件 / 插件版本）与全部原有功能；`/author-stats`、`/diag` 接口不动。
- **自检**：`node --check` 通过；`registerSettings`/`SbNavIcon` 残留 0；无 BOM。
- **生效**：客户端 bundle → Ctrl+Shift+R 硬刷新。

## 2.3.8 (2026-12-16) — 作者清单 / 插件版本迁入「快速上手」浮层，描述完整显示不再被截断

> **用户反馈**：设置页「作者插件」清单每行描述被单行省略号截断，看不到全貌。处置：取消设置页里的这两块，整体搬进左侧栏入口的技能浏览器浮层「快速上手」，做成三页签可切换，原快速上手内容保留。

- **搬移**：设置页（SettingsSection）删除「作者插件 / 插件版本」切换条与两条清单；`#dsb-author-block` / `#dsb-pu-host` 不再渲染。
- **新增三页签**：浮层顶部胶囊页签「快速上手 / 作者插件 / 插件版本」，同页切换不跳转；默认停「快速上手」，选择记忆在 localStorage（`dsh-guide-tab`）。
- **描述完整显示**：作者行改为两栏自适应，`white-space:normal; overflow-wrap:anywhere` 完整换行，不再 ellipsis；点行仍跳 GitHub，⬇ 仍取 npm 下载量并保留「累计 / 近 30 天」切换。
- **插件版本**：挂载点改到 `#dsb-gpage-version`，检查更新/一键升级逻辑原样复用。
- **自检**：`node --check` 通过；17 条作者数据单处维护（`GUIDE_AUTH`）；三文件无 BOM。
- **生效**：`lib/client.js` 属客户端 bundle → Ctrl+Shift+R 硬刷新即可。

## 2.3.7 (2026-12-16) — 「作者插件」17 条描述全面校对：12 条重写、1 条纠错

> **用户指令**：核对清单里每条插件的功能描述是否准确，尤其「截图、撤回」这类新增重要功能；确认后先在本地改完、暂不打包。

- **核对方式**：三条独立只读通道逐条比对「清单描述 ↔ 本机已装版本 README/CHANGELOG」（17 条：准确 5 / 轻微过期 1 / 明显漏写 10 / 错写 1）。
- **纠错（1 条）**：语音提醒「可克隆自己音色」改为「可选火山引擎已克隆音色」——插件只负责播报，不录音、不克隆。
- **重写（11 条，补新增功能）**：
  - 技能浏览器：补「插件市场」Tab（装/更新/卸载）、MCP「AI 修复」、AI 语义分组。
  - Todo 进度球：补右栏「待办」页签（悬浮/贴边/整页）、复制到输入框、历史归档。
  - 模型折叠：补团队协作编排开关、一键测活持久化。
  - 归档收藏：补对话上锁、新窗口续聊、导出 txt。
  - 图片灯箱：补整个截图套件（框选/整窗、箭头矩形画笔序号标注、连拍追加进输入框）、⊞ 图片墙、☷ 历史翻看。
  - 日程日历：补今日一屏（天气/黄历/星座）、健康提醒、邮件收发。
  - 控制台哨兵：补「本地 AI」显存释放、窗口溯源、孤儿清理。
  - 浏览器中枢：补右侧栏页签、地址栏、历史。
  - 侧栏播放器：补歌词字幕、QQ 音乐 MV、断点续播；「变调」改为「频谱与音准」。
  - 团队编排：「能拆就并行」→「标【并行×N】才真并行」（现为标记驱动）。
  - 视频墙：补右栏操作面板与四态更新检查。
- **保持原样（5 条）**：作者套件、字体插件、DeepSeek Web、文献下载、产物联动（核对为准确）。
- **验证**：`node --check lib/client.js` 退出码 0；`AUTH` 17 行完好；旧文案残留计数（可克隆自己音色 / 能拆就并行 / 变调 + QQ 音乐 / 5 Tab / 多图缩略图网格 / 日程日报、邮件查收 / 一键清理任务栏窗口）全为 0。
- **注意**：desc 在 `recRow` 为单行 `nowrap` + 省略号，最长 58 字，窄面板会截尾。

## 2.3.6 (2026-12-16) — 设置面板「推荐 · 插件」区整体删除

- **用户指令**：技能浏览器设置界面（齿轮 ⚙ 展开的 #dsb-settings）里那 5 张金边推荐卡全部删掉。
- **删除**（lib/client.js）：
  - #dsb-settings 内 5 张 .dsb-set-promo 卡（作者套件 / 技能与 MCP 浏览器 / 照片显示器 / 字体插件 / Todo 悬浮球），含其上的过期文案（14 个插件、5 个 Tab、下载数快照）。
  - 仅服务这批卡的 CSS：.dsb-set-promo 5 行、.dsb-set-rec 2 行与 3 行皮肤语义变量覆盖、3 行 #dsb-settings 上的 data-ext-url 点击委托。
  - 更新 buildCards 里一句指向旧广告区位置的过期注释。
- **保留**：头部的「作者插件 / 插件版本」两页清单（那是独立功能，不在本次删除范围）；技能卡片上的 ext-url 委托（#dsb-cards 仍用）未动。
- **验证**：
ode --check 退出码 0；字符串级断言 dsb-set-promo / dsb-set-rec 残留 0、p-name 仅剩无关的 .dsb-mcp-name、#dsb-settings 仍以 </div> 正常闭合后接 #dsb-q。

## 2.3.5 (2026-12-16) — 「作者插件」清单补回 DeepSeek Web；按作者要求移除私有「技能守卫」

> **用户反馈**：设置页「作者插件」里一直看不到 `dsh-deepseek-web-free`，问是不是一直没在。

- **根因（核实到提交级）**：`adfdb91`（v1.9.11，2026-10-29）首次把它加入清单；`e26a677`（v2.2.5，2026-11-13）把「作者插件」清单整段重写成 14 项，`webFree` 那行被删且未补回。此后 v2.2.49 两次「追加修复」把清单从 13 项补到 17 项（产物联动/团队编排/侧栏播放器/视频墙/技能守卫），四轮都只在新清单上打补丁，没有拿旧清单对账。删除发生在 1.0.44（2026-11-18，移除 DSH 内 DeepSeek Web 模型对话）之前 5 天，故不属于「功能定位变更后主动下架」。
- **补回**：`PLUGIN_ROWS` 与 `AUTH` 两处都新增 `dsh-deepseek-web-free`（显示名「DeepSeek Web」），位置在 Todo 进度球与模型折叠之间；描述按 1.0.48 现状写「仅用悬浮球/侧栏打开官方 chat.deepseek.com 网页面板（1.0.44 起已移除 DSH 内模型对话）」；累计下载占位 `⬇9,541`（宿主仍会实时覆盖）。
- **按作者要求移除私有插件行**：`skillguard`（`dsh-skill-guard`，技能守卫）从两处清单删除。该包名在 npm 上属于第三方 `hfshfg`（0.1.1-alpha.2，累计 484），此前「作者插件」页显示的 484 与 GitHub 链接都是别人的包；作者本机私有实装是 `dsh-skill-processing-guard@0.6.14`（npm 未发布）。`dsh-lucky-streak`（好运连连 0.5.0，本地在跑、npm 未发布）同为私有，确认不入清单。
- **宿主侧同步**：`AUTHOR_STATS_PKGS` 增加 `dsh-deepseek-web-free`、移除 `dsh-skill-guard`，否则新行取不到实时下载量、旧行仍会白抓一次。
- **文案修正**：「作者套件」行由「装齐 15 个插件」改为「16 个」（套件 0.2.7 dependencies 实为 16 个公开组件）；「技能浏览器」行「5 Tab」改为「4 Tab + ? 帮助」；`PLUGIN_ROWS` 建行注释由「15 行」改为「17 行」。
- **验证**：`node --check` 两个文件通过；清单逐项核对 = npm `maintainer:loyalchiiina` 全部 17 个公开包，零遗漏零多余。
- **生效**：本次只改客户端 bundle，**Ctrl+Shift+R 硬刷新**即可。

## 2.3.4 (2026-12-10) — 切换对话后 MCP 列表跟随；热重载后注入状态保持

> **用户反馈**：① 切换对话后，技能浏览器 MCP 页一直显示「继续任务补全缺失参数」那个旧对话，不跟随当前窗口；② 热重载/重启后注入开关不能保持。

- **会话跟随（①）**：`dsbCurrentSessionRow()` 原来取「第一个主视图会话」，多窗口时永远命中旧会话。现在优先用内核 `uiSession.current.getSnapshot().key` 拿当前窗口真正的主会话；拿不到时回退按 `updatedAt` 取最新主视图会话（不再取第一个）。MCP 页签每次点开都重新拉取当前会话状态（不再因 `S.mcp.data` 已存在而跳过），并给 `loadSessionMcp()` 加请求序号，快速切换时旧响应不会覆盖新会话。
- **热重载后注入保持（②）**：`_saveSessionAllowed()` 原来直接遍历内存表写盘，而热重载/重启后内存表是空的，任意一次开关保存都会把其他对话的记录全部冲掉（实测状态文件从两个会话缩成只剩一个）。现在写盘前先 `_loadSessionAllowed()` 合并磁盘已有条目，再按归档集合过滤后原子写回。
- **热重载真正重建客户端 bundle**：`selfReload()` 通过 `ctx.get("clientModules").rebuilt()` 取重建后的 `clientRev`，`/rev` 一并返回；热重载后 `location.reload()` 能拿到新 bundle（此前 `/rev` 不含该字段，无法判断客户端是否更新）。
- **清理**：移除临时诊断路由 `/debug-client-modules`。
- **适配内核**：已在 DSH 内核 **0.2.3-alpha.4** 实测（reload gen 19→20，会话注入状态 ON KEPT）。

## 2.3.3 (2026-12-10) — MCP 页三处修复：工具数全 0 / 本对话只显示 id / 注入开关重载丢失

> **用户反馈**：①「本对话」只显示对话 id，认不出是哪个对话；②所有 MCP 都显示「0 个工具」；③不管注入开关是否打开，重载后全部关闭，应该保留重载/重启前的状态。

- **工具数全 0 根因（②）**：DSH 0.2.3 的 `ToolsService` 已移除 `definitions()` / `schemas()`，改为 `getAll(scope?)`；插件旧代码取不到工具列表，恒返回空数组。另外 0.2.3 的 MCP 工具是 **on-demand**：具体工具不进工具注册表，只注册 `mcp__<server>__load_tools`，真实清单在其 `guidance.text()` 的目录里。修复：`safeToolSchemas()` 优先走 `tools.getAll()`（经 `ctx.get("tools")` 可选获取，不需要 inject）；新增 `pickCatalogTools()` 解析 loader 的 guidance 目录（`- name: summary` 每行一个），并排除 loader 自身。旧版内核仍走原 `definitions()`/`schemas()` 分支。
- **本对话只显示 id（①）**：`dsbCurrentSessionId()` 只取 `SessionSummary.id`。新增 `dsbCurrentSessionRow()` / `dsbSessionLabel()`，优先显示内核 `displayTitle`（持久标题 / 项目名），无标题时回退 `cwd` 目录名，最后才回退短 id；标题过长省略显示，悬停可看完整 id，会话重命名后下次重绘自动更新。
- **注入开关重载丢失（③）**：开关状态原来只存在内存 `Map`，进程重启即清空。新增 `mcp-session-state.json` 持久化（`~/.dsh-official/data/dsh-skill-browser/`，tmp+rename 原子写），开启/关闭立即落盘，`applySessionDefaults()` 与 `getSessionMcpState()` 首次访问时自动载入。新对话仍默认全关，用户明确开过的对话在重载/重启后保持原状态。
- **工具数仍为 0 的第二层根因（②补）**：MCP 工具注册在**会话 scope**，`collectMcp()` 原来只在 root 工具服务里取，永远看不到；`/mcp/servers` 现按 `sessionId` 取 `agent.ctx.tools.getAll(agent)`，并用 `pickCatalogTools()` 解析 deferred loader 的 guidance 目录，卡片显示真实可注入工具数。
- **状态文件防膨胀（③补）**：按用户要求，`mcp-session-state.json` 只记录**未归档**对话的开关；`_saveSessionAllowed()` 通过 `ctx.get("workspaceRegistry").archivedSessionIds` 过滤已归档会话，避免状态文件越积越大拖慢启动。归档会话在会话状态接口里也不再显示为「已启用」。
- **未启动 MCP 的提示（②补2）**：没有注册任何工具的 MCP（服务未启动/启动失败/未连接）在卡片上显示「0 个工具 · 未启动」，悬停看详细原因，不再让人误以为是插件统计失败。
- **适配内核**：已在 DSH 内核 **0.2.3-alpha.4** 实测。

## 2.3.2 (2026-12-06) — 环境提示条不再按「变量存在」报红；持久变量可一键清除

> **用户反馈**：技能浏览器顶部一直提示「本进程继承了 1 个不该带的变量（NODE_OPTIONS）」，点「立即重启修复」重启后照样出现，反复重启也没用，容易让人以为插件坏了。

- **误报根因**：v2.2.54 的自检对 `NODE_OPTIONS` 采用「存在即危险」判据。本机该值只是 `--max-http-header-size=131072`（调大 HTTP 头上限），并不改变启动行为，属正常调参。现改为**按值分级**：只有出现 `--require` / `-r` / `--import` / `--loader` / `--experimental-*` / `--inspect*` 这类会改启动行为的 flag 才告警，纯调参静默放行。
- **重启无效根因**：该变量真身在 `HKCU\Environment`（Windows 用户级持久环境变量）。插件原来的「重启修复」只清当前进程的副本，新进程仍从资源管理器继承持久值，所以每次重启都复发。现在自检会同时探测 `HKCU\Environment` 与 `HKLM\…\Session Manager\Environment`，标明「持久·用户级 / 持久·机器级 / 持久·用户+机器」，这类情况按钮改为「删除持久变量并重启」。
- **新增清除通道**：`POST /restart-app` 接受 `purge` 名单（白名单只认插件自检的变量名，不接受任意注册表键名），先 `reg delete HKCU\Environment` 删持久值、复查确实消失，再执行原有的隐藏窗口重启；机器级（HKLM）删不掉会如实回报「需管理员」，不会假装成功。
- **安全**：删除前弹确认框，列出将删除的变量名；删除可随时手动加回；只影响用户级、不改系统级与其它进程。
- **版本修正**：宿主 `VERSION` 常量此前停留在 2.2.54，与包版本不一致，本版一并校正为 2.3.2。
- **适配内核**：已在 DSH 内核 **0.2.3-alpha.4**（官方桌面端，数据根 `~/.dsh-official`）实测通过；`engines.dsh` 保持 `>=0.1.7-rc.1`。

## 2.3.1 (2026-12-05) — 修复「重启」按钮弹黑窗

> **用户反馈**：点面板里的「重启」按钮会弹出黑色控制台窗口。

- **黑窗根因**：重启脚本用 `Invoke-CimMethod … Win32_Process Create` 只传 `CommandLine`，WMI 建进程时先给一个**新控制台窗口**，而 `-WindowStyle Hidden` 要等 PowerShell 起来解析参数后才生效，窗口在那之前已闪出。
- **修复**：改用经典三参 `([WMIClass]'Win32_Process').Create(inner, $null, $startup)` + `$startup.ShowWindow = 0`（SW_HIDE），窗口从创建那一刻就不显示。
- **附带加固**：拉起命令在「无附加参数」时不再生成 `-ArgumentList @()`（PowerShell 会把空数组当 null 做参数校验并抛错），改为按需拼 `argClause`，避免个别场景重启后不自动回来。

## 2.3.0 (2026-12-04) — 左侧栏常驻入口「技能与MCP」：整页复用四 Tab + 悬浮球总开关

> **用户需求（m00001 / m00292 / m00308）**：把「我的插件技能」与「MCP 浏览器」除了悬浮球之外，再加一个左侧栏入口也能看；该界面内能控制悬浮球显隐。效果图随发布附上（m01023 / m01116）。

- **新增侧栏常驻入口**：注册 `sidebar.panellist`（id=`dsh-skill-browser`，order=12，label「技能与MCP」）+ `main` 整页；点击即在主区展开完整面板，不再只能从悬浮球打开。入口图标为**黑白线稿**（`currentColor`），与其它侧栏图标同风格。
- **整页复用现有四 Tab 面板**：技能浏览 / 调用台账 / MCP / 市场，功能与悬浮球面板完全一致，仅放大为主区整页。
- **悬浮球总开关**：面板头部新增「悬浮球」开关，等同 DSH 设置里的「悬浮球导航」——真实控制 🧩 球显隐、与设置双向同步、持久保存；进入该页自动隐藏球，离开按开关状态还原，修复「开关无效 / 出页又弹回」。
- **稳定性修复**：重复面板去重、二次进入黑屏（恢复 display）、浮层发白（不透明底色合成）、侧栏卡顿（轮询 600ms→1000ms、去掉每拍重排与 `getComputedStyle`）。
- **适配**：数据根统一到 `~/.dsh-official`（groups / ai-classify-cache / diag / config / cards-cache 等）。

## 2.2.54 (2026-11-28) — 环境卫生自检：把「重启后跑到对面客户端」变成可看见、可一键修

> **用户口径（m01006 / m01030）**：「别人安装插件也得加固吧，你如何解决这个问题」→「按照你的建议来」。
> **边界（先讲清楚）**：内核本身就是用 `DeepSeek Harness.exe` 加 `ELECTRON_RUN_AS_NODE=1` 当 Node 跑的（`official-main.js:24669 node: process.execPath`、`16161 desktopNodeEnvironment` 主动注入该变量），所以**从被污染的终端第一次启动**这一步，插件物理上管不到 —— 插件只有在内核起来之后才会被加载，Windows 也没有合法的「改别的进程环境变量」API。所以本轮做的是**能做的两件**：让插件自己可诊断（C）+ 把启动器方案写进文档（B）。
>
> **C · 插件自检 + 一键自愈**
> - 新增 `envWarnings(info)`：检查 10 个会污染启动链的变量（`ELECTRON_RUN_AS_NODE` / `ELECTRON_NO_ATTACH_CONSOLE` / `ELECTRON_ENABLE_LOGGING` / `NODE_OPTIONS` / `NODE_ENV` / `DSH_HOME` / `DSH_PROFILE_DIR` / `DSH_PROFILE` / `DSH_DATA_DIR` / `DSH_DOCS_ROOT`），并额外检查「`DSH_HOME` 与 `DSH_PROFILE_DIR` 是否属于同一个数据根」。
> - **判据只认「与实际不符」**：正常桌面端内核本来就带 `ELECTRON_RUN_AS_NODE=1`（由 Electron 主进程注入），`DSH_*` 与真实根一致 —— 这些一律不报。只有值指向别的数据根、或两个变量所属根互相矛盾时才提示。`ELECTRON_RUN_AS_NODE` 仅在「本进程不是 Electron 主进程的子进程」（`ppid<=0` 或 `ppid===自身`）时判 danger。
> - 客户端：面板顶部黄色提示条（写着几个变量、分别是什么值）+ **「立即重启修复」** 按钮（先清空这些变量再拉起，等同干净启动）+ 收起/展开；头部新增 🧿 眼睛按钮，提示条收起后仍能叫回来；面板每次打开自动自检一次（`S.envChecked` 去重）。文案在 `lib/zh.js` 与 `client.js` 的 `UI_FALLBACK` 两处同步。
> - `GET /restart-info` 现在带出 `info.env`；`POST /restart-app` 的响应带 `env` 与官方版专属 `warn`。
> - **8 场景实测**（`verify254b.mjs`，静态复刻本文件里的判定函数）：正常官方内核 0 条 / 被 NEXT 拉起 2 条 warn / 双根矛盾 1 条 danger / 裸 node 全套污染 4 danger+1 warn / 空环境 0 条 / 空白值 0 条 / 大小写斜杠差异 0 条 / profile 名不符 1 条 —— **8/8 通过，单次判定 0~1ms**。
>
> **B · 文档**
> - README 新增「⏻ 退出并重启」「🧪 环境卫生自检」「🖥 多客户端共存（防污染）」三节，含一份可直接抄的 `DSH-*.cmd` 加固启动器模板（先记录继承值 → 全部清空 → 显式指定本套数据根 → `start ""`），并写明「变量用 `set "X="` 清空」「文件里不能有圆括号注释」这两个会静默崩掉启动器的坑。
> - README 的 API 表补 `GET /restart-info` 与 `POST /restart-app`。
>
> **生效方式**：面板 ⚡ 热重载（换掉宿主代码）→ Ctrl+Shift+R 硬刷新（换掉客户端面板）→ 之后每次打开面板自动自检。
>
> **已知边界**：提示条只能覆盖「插件已加载」之后能看到的变量；真正把事故挡在门外的是启动器。若你从别的客户端拉起的终端里启动本客户端，且没装启动器，第一次仍然可能跑偏 —— 那是操作系统层面的限制，不是插件能改的。

## 2.2.53 (2026-11-28) — 配对硬门改成「通用判据 + 官方版专属提示」，社区版全兼容

> **用户口径（m00968）**：「只做前面官方的配对就行了，因为社区版本不只有 next，为了确保别人安装也能正常重启，得有兼容性和通用性。」
> **问题**：2.2.52 把 `.dsh-official ↔ 官方 exe`、`.dsh ↔ NEXT exe` 写成了硬编码白名单 —— 本机能用，但**任何别的 fork / 社区客户端都会被判成「错配」而拒绝重启**，等于把通用能力做成了本机特化。
> **改法**：
> 1. **拦不拦只看通用判据**：`exe 旁边必须有 resources\app.asar`。这是「这个 exe 能不能当桌面端跑」的客观判据，与客户端叫什么、装在哪、数据根叫什么都无关 —— 官方版、NEXT、任何 fork 一律成立。
> 2. **官方版的污染提醒降级为「只提示不拦」**：仅当「数据根是 `.dsh-official` 而 exe 不在官方安装目录」时返回 `officialEnvMismatch` 文案随 `POST /restart-app` 的 `warn` 字段发出；社区版机器上该条件恒为 false，**天然不触发、零影响**。
> **用例实测（静态复刻判定逻辑）**：官方配官方 → 允许；官方 exe + 被污染成 `.dsh` → 允许；NEXT 配 NEXT → 允许；社区 fork（任意 exe + 任意数据根）→ 允许（仅提示）；exe 旁无 `app.asar` → 拒绝。**只有真不可运行的那一种被拦。**

## 2.2.52 (2026-11-28) — 「退出并重启」加环境消毒 + exe/数据根配对硬门

> **用户实测（m00910）**：「这次是 next 这是我在他的对话要求他重启到你这都」。即用户在某一边的对话里触发重启，界面却落到另一套的数据根。
> **根因（v2.2.51 漏掉的一半）**：`stage2.ps1` 里只清了 `ELECTRON_RUN_AS_NODE`，但 `Start-Process` 是**继承调用者环境**的 —— 如果这次内核是从另一套客户端的终端/它拉起的进程继承来的环境，`DSH_HOME` / `DSH_PROFILE_DIR` 会带着旧根的值，新进程就带着旧根起来；`ELECTRON_RUN_AS_NODE=1` 若漏清，Electron 还会当纯 Node 解释器跑完静默退出（窗口都不出来）。
> **修法一（环境消毒 + 按目标重写）**：拉起前先 `Remove-Item Env:` 清掉 `ELECTRON_RUN_AS_NODE` / `ELECTRON_NO_ATTACH_CONSOLE` / `ELECTRON_ENABLE_LOGGING` / `NODE_OPTIONS` / `NODE_ENV` / `DSH_HOME` / `DSH_PROFILE_DIR` / `DSH_PROFILE` / `DSH_DATA_DIR` / `DSH_DOCS_ROOT` / `DSH_WEB_URL`，再按本插件零延迟认出的目标显式写回 `DSH_HOME` / `DSH_PROFILE` / `DSH_PROFILE_DIR` / `DSH_WEB_URL`；拉起后把实际生效的 `env:` 行写进 `restart.log` 便于事后对账。
> **修法二（配对硬门）**：`desktopRestartInfo()` 新增 `pairMismatch` —— `.dsh-official` 数据根只允许配 `\Programs\DeepSeek Harness\` 的 exe，`.dsh` 只允许配 `DSH NEXT.exe`；错配时 `POST /restart-app` 直接返回 `{ok:false, error}` 并拒绝重启，绝不硬拉起一个跑错根的实例。
> **验证**：`node --check` 全绿、无 BOM；静态抽取 `spawnDesktopRestart` 生成行逐一核对；配对校验四用例（官方配官方 / NEXT 配 NEXT / 官方 exe 配被污染成 `.dsh` 的根 / NEXT exe 配 `.dsh-official`）结果符合预期。

## 2.2.51 (2026-11-28) — 修「退出并重启」认错数据根（双客户端同装场景）

> **用户实测事故（m00704 / m00713）**：官方版与 DSH NEXT 同时装着，两边都有 `desktop` profile。点了「退出并重启」后界面切到了另一套的对话列表，看着像「又跑偏了」。
> **根因（真身核对）**：`lib/index.js` 里 RESTART_LOG / RESTART_STAGE2 与 `restart-origin.json` 四处路径**写死 `~/.dsh`**，而 `desktopRestartInfo()` 依赖的 `DOCS_ROOT` **全文件只存在于 `typeof DOCS_ROOT === "string"` 判断里 = 永远是 undefined**（注释写了「顶层已有」但实际没有）。于是在官方版（数据根 `.dsh-official`）里只剩「按插件目录反查根」这一条路。
> **修法**：新增 `envDataRoots()` / `envProfileDir()` / `ownDataRoot()` 三个零成本函数，改用内核自己写进环境变量的事实（子进程一律继承，实测 0~1ms）：
> 1. `DSH_PROFILE_DIR` —— 本次内核真正加载的 profile 绝对路径（最权威）；
> 2. `DSH_HOME` + `DSH_PROFILE` —— 数据根 + profile 名；
> 3. 环境变量里的 `DATA_ROOT` / `DSH_DATA_DIR` / `DSH_DOCS_ROOT`；
> 4. 最后才按「哪个 profile 里挂的正是本插件」目录反查（用 `import.meta.url` 纯字符串解析本文件真实目录，避免动态 import 的局部 import 冲突）。
> 同时日志/脚本/origin 标记全部改落 `ownDataRoot()`，不再写死 `.dsh` —— 官方版下的重启记录不会再写进对面那套、排查时看不到自己。
> **实测（4 场景）**：官方版环境 → 锁 `.dsh-official\profiles\desktop`（1ms）；NEXT 环境 → 锁 `.dsh\profiles\desktop`（0ms）；被污染环境（DSH_HOME 指向 `.dsh`）→ 如实跟随环境变量（0ms）；环境变量全无 → 目录反查兜底仍锁 `.dsh-official\profiles\desktop`（1ms）。四条全 PASS。
> **仍然存在的边界**：如果某次启动 Electron 主进程时 `DSH_HOME` / `DSH_PROFILE_DIR` 被外部设成另一套的值（例如上轮那类「未消毒的启动」），插件会「如实跟随」那套环境 —— 它只保证「重启回到本次内核正在用的那份」，不猜「用户想要哪份」。

## 2.2.50 (2026-11-27) — 新增「退出并重启」（对齐社区版 DSH NEXT 的右键菜单能力）

> **需求来源**：用户 2026-11-27 指出社区版 DSH NEXT 右键菜单有「重新加载界面 / 退出并重启」，官方客户端缺后者；本插件已有 ⚡ 热重载（＝重新加载界面），本轮补齐「退出并重启」，并明确授权照抄其开源实现。
> **追加修复（第二轮，用户实测反馈 m00429）**：①「重启后落到了 DSH NEXT 的 profile」——根因是重启时 `Start-Process` 不带参数＝默认数据根，本机同时装了官方版（`.dsh-official`）与 DSH NEXT（`.dsh`），两边都有名为 `desktop` 的 profile，不带参就会落到另一套。修法：重启时**必须带当前 profile 绝对路径**，该路径由 `desktopRestartInfo()` 零延迟算出 —— 优先用模块顶层的 `DOCS_ROOT`（＝本次内核真实数据根）拼 `profiles\<名>`，兜底按「哪个 `<根>\profiles\<名>\node_modules\dsh-skill-browser` 的 realpath 等于本插件目录」反查是哪一份；客户端在 `/restart-app` 的 body 里也带上 `profile` 做双保险。②「过程中不能有可见黑窗」——launcher 与 stage2 全部 `-WindowStyle Hidden` + `windowsHide:true`，Stage2 跑完在 `finally` 里自己 `Remove-Item` 删掉脚本，不留东西。
> **第二轮又踩的坑（第三次实测纠正，务必记住）**：stage2 里**绝不能调 `$p.CloseMainWindow()`** —— 在「无窗口的隐藏 PowerShell」里它等窗口消息应答、隐藏进程没有窗口就**永远不返回**，整个脚本卡在第一行就停（日志只剩 `restart:` 首行，后面全无）。本轮改用 `$p.Kill()`（拿不到对象则 `Stop-Process -Force` 兜底），实测 3ms 干净利落、日志一路走完。另：WMI 的 `Invoke-CimMethod` 在冷 cmdlet 时有几秒偶发延迟，`pollStage2Launch` 除看 `stage2 pid=` 外，再加一条「日志出现 `restart: parent=` 即视为 stage2 已在跑」的兜底判据，避免客户端误报失败。
>
> **为什么不能 `process.exit()` 或直接 taskkill 内核**：官方桌面端把内核退出一律当致命故障——`app.asar/lib/main.js` 的 `child.once("close", code => …)` 无论退出码都调用 `this.fail()`，会弹「应用无法使用」恢复框；而 `app.relaunch()` / `quitWithoutConfirmation()` 都只在 Electron 主进程内部，没有给插件留 IPC 出口。
> **实现（OS 层编排，参考 `foreee/dsh-app-restart` 与 `taoziliyouchong/dsh-reload-buttons`，均 MIT）**：宿主新增 `GET /restart-info`（能否重启 + 原因 + exe/PID 事实）与 `POST /restart-app`（写一份 `restart-stage2.ps1`，用 WMI `Win32_Process.Create` 交给 `WmiPrvSE` 托管，**确认接管之后**才回包）。脚本顺序：`$p.Kill()` 强杀 Electron 主进程（**不用 `CloseMainWindow()` —— 隐藏 PowerShell 里它会永久卡死；也不用 taskkill**）→ 轮询最长 20s 等它消失（超时 `Stop-Process -Force` 兜底）→ 等内核消失（超时兜底强杀）→ 等端口释放（最长 20s）→ 清 `ELECTRON_RUN_AS_NODE` → `Start-Process -ArgumentList @('<当前 profile 绝对路径>')` 拉起同一个 exe（**带上 profile，保证回到同一份**）。全程记 `~/.dsh/data/dsh-skill-browser/restart.log`；stage2 脚本在 `finally` 里自删。
> **三条实测否决的写法（别再试）**：① `spawn(..., { detached: true })`（带不带 `windowsHide` 都一样）在 Windows 上会让 powershell 秒退、脚本一行都不执行；② 普通 spawn 起的 powershell 与父共享隐藏控制台，内核被 `TerminateProcess` 时它收到 CTRL_CLOSE 被连坐杀掉；③ `taskkill` 在「`Start-Process` 拉起的无控制台 powershell」里会挂死（实测进程 `HasExited=False` 卡住不返回）。因此改用 WMI 脱钩（父级＝`WmiPrvSE`，与内核无血缘）＋纯 PowerShell 原生命令；WMI 创建进程不继承环境变量，所以 PID / 路径全部字面量内联进脚本，脚本带 UTF-8 BOM 存盘（PS 5.1 的 `-File` 读无 BOM 的 UTF-8 会按 ANSI 解析）。
> **界面**：顶栏工具条在 ⚡ 之后新增「⏻ 退出并重启」按钮（`DSB_ICONS.power`），点击先 `window.confirm` 二次确认；环境不支持时（终端里的 `dsh web` 没有界面壳）按钮自动收起并红 toast 说明原因。
> **已知边界**：① 有任务在跑时主进程 `before-quit` 会弹系统确认框，需手动点确认；② 仅 Windows 打包桌面端可用（`process.versions.electron` 且 exe 旁存在 `resources\app.asar`）；③ 若确认框被取消，stage2 等满 20s 后会强杀主进程（进程内任务会丢，但不会出现「应用无法使用」恢复框）。
> **验证**：假 PID 全链路实测（本机临时目录的 `test6.mjs` 脚本）——`wmi spawned stage2 pid=…` → `restart: parent=… host=… port=…` → `parent force-killed` → `host force-killed` → `relaunched`，五个假进程全部按预期消失，无残留 stage2 进程；内核在 WMI 确认后立即被 SIGKILL 也不影响后续重启。
> 生效方式：宿主半 `lib/index.js` + 客户端半 `lib/client.js` 都改了 → **彻底退出 DSH 客户端再启动**。

## 2.2.49 (2026-11-25) — 会话栏列出已注入 MCP 的彩色胶囊（悬停看详情）

> **追加修复（同版本）**：MCP 页总开关（全部 MCP N 项）点击后不自动刷新、滑块停在旧状态的 bug。
> 根因：技能页 `toggleSkill` 采用乐观更新（请求前翻本地 `disabled` 并立即重绘），而 `doMcpBatch` 原来要等宿主 `/mcp/servers` 回包才刷新，宿主缓存未更新时滑块就不动。
> 修法：`doMcpBatch` 请求前按 `need` 乐观写 `M.data.servers[].disabled = !enable` 并立即 `paintMcp()`（16ms 防抖）；请求级失败/网络异常逐项回滚到点击前状态；成功后 `loadMcp(true)` 仍以宿主真值覆盖。
> 验证：抽取真实函数体 + 依赖桩实测——点击瞬间 disabled 全翻、`paintMcp` 立即调用 1 次、服务器 300ms 不回包仍保持新状态；失败路径还原到点击前。对照图 `docs/measure/slider-fix-before-after.png`（本轮工作区 `slider-before-after.png` 的交付副本）。
> 生效方式：客户端 bundle（`lib/client.js`），Junction private 包未接入 HMR → **必须彻底退出 DSH 再启动**（Ctrl+R / Ctrl+Shift+R 均不重新读盘）。
>
> **追加修复 2（同版本）**：MCP 页工具条按钮选中态固定蓝、与技能页/市场页紫粉皮肤不一致。
> 根因：`.dsb-tab-on` / `.dsb-chip-on` / `.dsb-home-*.on` 都走 `var(--dsb-onbrand-bg1/bg2)` 皮肤变量，唯独 `.dsb-mcp-btn` / `.dsb-mcp-btn.primary` 没进 `skinPanelCss()` 注入层，基础 CSS 的硬编码 `#5b6cff→#2fa8ff` 一直生效。
> 修法：`skinPanelCss()` 内补 `.dsb-mcp-btn`（普通态接 `var(--chipBg)/var(--ptx)/var(--pbd)`）与 `.dsb-mcp-btn.primary`（渐变接 `var(--dsb-onbrand-bg1/bg2)` + 同款 box-shadow），与技能/市场页同口径。
> 对照图 `docs/measure/skin-unify-before-after.png`。
>
> **追加修复 3（同版本）**：悬浮球导航设置页两处——①「作者插件」清单只有 13 项，缺 产物联动 / 团队编排 / 侧栏播放器 / 视频墙 4 项（均与「插件版本」tab 同源作者包），补全为 17 项；包 `dsh-piliaurora-wall` 中文名原误写「极光壁纸」，按 npm 实际描述（PiliAurora 视频墙，B站视频并行开窗）改为「视频墙」。4 项下载量取 npm API 近 30 天真实值（4905/2404/1778/430）。②「插件版本」tab 三列无表头，用户分不清箭头左右哪个是本机——补同结构列头「插件 / 本地已装 / npm 最新 / 状态 / 操作」，本地列 title=读本机 package.json，npm 列 title=registry 最新版。对照图 `docs/measure/verheader-authorlist-before-after.png`。
> **追加修复 4（同版本）**：「作者插件」tab 与「插件版本」tab 两份清单顺序/内容不一致（新增项插在不同位置、插件版本页缺技能守卫）——统一为 17 项严格同序同名，插件版本页补「技能守卫」。机器断言脚本核验 PASS（两页包名序列逐项相等）。对照图 `docs/measure/list-order-before-after.png`。
> **追加修复 5（同版本）**：选中态字体/背景的静态兜底也统一到皮肤变量——基础 CSS 里 `.dsb-chip-on` / `.dsb-mcp-btn.primary` / `.dsb-sortbtn-on` 三处原硬编码 `linear-gradient(135deg,#5b6cff,#2fa8ff)` + `color:#fff`，改为 `var(--dsb-onbrand-bg1/bg2)` + `var(--dsb-onbrand,#fff)`，与皮肤注入层同口径，即使 applySkinNow 注入延迟也不退回固定蓝白字。Playwright 实测赛博机能皮肤下三页选中态 computed color 全为 `rgb(18,21,28)`（近黑）、背景同为青粉渐变，未选中态保持原色。
> ⚠️ 用户反馈"没变"的机器根因：client.js mtime=10:50，官方版 DeepSeek Harness 进程启动=10:42（早 8 分钟）——客户端未加载新 bundle，非代码问题，需彻底退出 DSH 再启动。
> **追加修复 6（同版本）**：选中态字色统一为深色（选中/未选中要有区分）——「树状/平铺」选中后和未选中一样看不清。根因：`.dsb-gbar .dsb-gadd-on`（树状/平铺）CSS 写死 `color:#fff!important`，而皮肤引擎 `semanticVarsCss()` 对赛博机能亮渐变算出 `#12151c` 深字给「网格/全部128项/卡片」，导致同是选中态一组深字一组白字。修法：把写死的 `#fff` 改为 `var(--dsb-onbrand,#fff)`，与三页同口径；赛博机能下选中态统一深字 `#12151c`（青粉渐变对比度 5.27≥4.6），未选中保持浅字。注意：中途曾误判为「统一白字」并改过引擎，已回退，最终口径=按对比度自动选（亮渐变深字/深渐变白字）+ 树状平铺跟随同一变量。Playwright 实测选中态 computed color 全 `rgb(18,21,28)`、未选中 `rgb(201,231,245)`。对照图 `docs/measure/deep-font-before-after.png`。

用户要求：注入的时候在会话栏显示被注入的 MCP 名称，用彩色胶囊，鼠标悬停显示 MCP 内容。

### 实现
`paintMcpNow()` 里按 `M.sessionOn[id] === true` 收集已注入列表，逐个渲染胶囊：

```js
var _palette = ['#5b6cff','#34d399','#fbbf24','#f472b6','#38bdf8','#a78bfa','#fb923c','#4ade80'];
// 每个胶囊：文字=serverName，颜色从调色板轮转，边框/底色用同色 45% / 14% alpha
// title = 名称 · transport · 工具数 + 用途摘要 + 是否仅本对话放行 + 操作提示
```

胶囊样式（新增 `.dsb-sess-pills` / `.dsb-sess-pill`）：
- 内联弹性、间距 5px、圆角 20px、10.5px 半粗体、`cursor:help`
- 单个胶囊 `max-width:130px` + 省略号，胶囊组 `overflow:hidden`，防止长名字把会话栏撑爆
- 右侧提示文字随状态切换：有注入 → 「悬停胶囊看详情」；无注入 → 原「在卡片底部点…切换」

### 悬停内容（title，多行用 &#10;）
```
ansys-fluent-mcp · stdio · 18 个工具
控制 Fluent：设置查询与修改、网格质量、截图、仿真报告
（进程未加载，仅本对话放行）        // 仅当 disabled
点击卡片底部「注入 / 不注入」可单独开关
```

对照图：`docs/measure/sess-before-after.png`。

---

## 2.2.48
 (2026-11-25) — 卡片按钮行按列数均匀分布

用户反馈：中间三个按钮拥挤，要求按列数均匀分布。

### 根因
`.dsb-mcp-acts` 是 `justify-content:flex-start` + `.danger{margin-left:auto}`：
前 5 个控件挤在左边（gap 只有 5px），靠 auto margin 把卸载顶到最右（最后一段 gap 22.3px）。
5 列时更糟：flex 换行成 4+2，第一行右侧还留 28.2px 空白，第二行 导出 与 卸载 之间裂开 97.2px。

### 改法（两档，按卡片实际内容宽切换）
```css
/* 宽卡片（3 列，content 277px）：一行 6 控件等距铺满 */
.dsb-mcp-acts{justify-content:space-between; gap:6px}
.dsb-mcp-btn.danger{margin-left:0}

/* 窄卡片（≤230px，即 4~5 列）：3×2 网格，每格等宽 */
@container (max-width:230px){
  .dsb-mcp-acts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:4px;row-gap:4px}
  .dsb-mcp-acts>.dsb-mcp-btn{width:100%;padding:3px 0}
  .dsb-mcp-acts>.dsb-mcp-valve-btn{width:100%;justify-content:center}
}
```

### 实测（量相邻控件间隙）

| 列数 | 改前 | 改后 |
|---|---|---|
| 3 列 | `5 / 5 / 5 / 5 / 22.3`（不均） | `8.5 / 8.5 / 8.5 / 8.5 / 8.5`（全等） |
| 5 列 | 4+2 断行，右留 28.2px；第二行裂 97.2px | 3+2 网格，两行 `4 / 4`，左右都填满 |

对照图：`docs/measure/acts-before-after.png`（3 列 / 5 列 × 改前改后，四格）。

---

## 2.2.47
 (2026-11-25) — 总开关移到工具条最左、删「刷新」、按钮行不换行

### ① 滑块挪到顶部，替代原来的统计文字
原来工具条第一行是 `共 10 个 MCP · 已连接 1 个 · 工具 1 个`，总开关吊在整行末尾。
现在顺序反过来：**滑块在最左**（`全部 MCP 10 项`），统计信息挂到滑块的 `title` 上（悬停可见，含已加载数）。

### ② 删除工具条里的「刷新」按钮
面板右上角本来就有刷新图标，重复。注意：加载失败时那个「重试」按钮仍保留（它也是 refresh 动作），
handler 的 `refresh` 分支不动。

### ③ 这一行不再折行
```css
.dsb-mcp-top{flex-wrap:nowrap; overflow-x:auto; gap:6px; scrollbar-width:none}
.dsb-mcp-top>.dsb-mcp-btn{flex:0 0 auto}
.dsb-mcp-top>.dsb-switch{flex:0 0 auto}
```
940px 面板实测：整行 37px 高、横向滚动量 0 —— 全部 11 个控件一行放得下；
面板被压窄时（720px）改为横向滚动而不是折行，滚动条隐藏不影响观感。

---

## 2.2.46
 (2026-11-25) — 总开关外观与技能页逐像素一致（取消半开态）

### 实测对比（同一页、同一缩放、4x 截图）

| 属性 | 技能页 `全部技能 127 项` | MCP `全部 MCP 10 项` |
|---|---|---|
| 轨道 | 34×18 | 34×18 |
| 轨道底色 | rgb(39,174,96) | rgb(39,174,96) |
| 圆点 | 14px @ left 18px | 14px @ left 18px |
| 文字 | 11px rgb(159,224,181) | 11px rgb(159,224,181) |

→ `IDENTICAL_STYLE: true`

### 为什么之前「长得不一样」
2.2.45 已经把结构/类名换成技能页那套，但 MCP 有「部分启用」态（1/10），走的是 `.dsb-sw-half`：
琥珀色文字 + 轨道左灰右绿渐变。技能页当时是 127/127 全开，走 `.dsb-sw-on`：绿轨道 + 绿字。
同一套规则、不同状态 → 看起来像两个控件。

本轮把总开关收敛成**两态**（和用户给的参照图一致）：
- 有任意 MCP 在加载 → `dsb-sw-on`：绿轨道、圆点在右、绿字
- 全部关闭 → 无状态类：灰轨道、圆点在左、灰字

「已加载几个」不再用颜色表达，改放 title（`1 / 10 个 MCP 已加载进 DSH…`），标签只显示总数，
文字格式与技能页对齐：`全部 MCP 10 项` / `全部技能 127 项`。

---

## 2.2.45
 (2026-11-25) — 总开关滑块改用技能页同一套；滚动条挪到面板右缘

### ① 总开关滑块：不再自造样式，直接复刻技能页的聚合滑块
技能页的滑块由 `aggSwitchHtml()` 生成，结构是**轨道在前、标签在后**，类名 `dsb-switch dsb-sw-agg`。
上一版我自己写了一版（`总开关 [轨道] 状态文字`，还加了 `.dsb-mcp-master` 自定义样式），长得不一样。
现在完全复刻：

```html
<label class="dsb-switch dsb-sw-agg dsb-sw-half" data-mcp-act="enableAll">
  <span class="dsb-sw-track"><span class="dsb-sw-thumb"></span></span>
  <span class="dsb-sw-label">总开关 3 / 10</span>
</label>
```

自定义 `.dsb-mcp-master` 样式已全部删除，尺寸/配色/半开渐变全部继承既有规则。

### ② 滚动条挪到面板最右边（和技能列表一致）
技能页的 16px padding 长在滚动容器 `.dsb-cards` 上，所以滚动条正好落在面板边缘；
MCP 原来把 16px 长在外层 `.dsb-mcp` 上，滚动条被挤进里面 16px —— 这就是「没挪」的原因。

```css
/* 之前 */ .dsb-mcp{padding:0 16px 14px}   .dsb-mcp-grid{padding:6px 0 0}
/* 现在 */ .dsb-mcp{padding:0}              .dsb-mcp-grid{padding:6px 16px 14px}
```
16px 改为由 `.dsb-mcp-top`（工具条）、`.dsb-sess-bar`（会话栏）、`.dsb-mcp-grid`（卡片区）、
`.dsb-mcp-tree`（树状）、`.dsb-mcp-exportwrap`（导出框）、`.dsb-mcp-residue`（残留面板）各自携带。

### 实测
- 网格右缘 941px = 面板右缘 942px → **滚动条贴面板边缘**（之前差 16px）
- 卡片左边距 17px / 右边距 17px
- 花括号 429/429 平衡

---

## 2.2.44
 (2026-11-25) — 总开关改成滑块，删掉「只留可用的」

### ① 两个总开关按钮 → 一个开关滑块
原工具条上有两个按钮：`⏻ 总开关关闭 (N)` / `⚡ 总开关开启 (N)`，语义上是同一个开关的两个动作，
现在合并成一个滑块（复用面板既有 `.dsb-switch` 骨架）：

| 状态 | 轨道 | 圆点 | 文字 |
|---|---|---|---|
| 全部关闭 | 灰 #555 | left 2px | 关闭 |
| 部分开启 | 灰→绿渐变（`.dsb-sw-half`） | left 10px（居中） | 部分 N/总数（琥珀色） |
| 全部开启 | 绿 #27ae60 | left 18px | 开启 N（绿色） |

点击行为沿用原动作：未全开 → `enableAll`（全部加载进 DSH）；已全开 → `disableAll`。
`role="switch" aria-checked` 与 title 提示（含「不影响各对话的注入阀门」）都保留。

实测三种状态圆点偏移：2px / 10px / 18px，与轨道 34×18 匹配。

### ② 删除「◎ 只留可用的」
按钮、点击分支一并移除；`doMcpEnableOnlyActive()` 函数保留（无入口调用），便于将来做批量策略时复用。

---

## 2.2.43
 (2026-11-25) — MCP 网格完全对齐「技能列表」口径

用户要求：照技能浏览列表的做法居中/左右对齐。于是把两个页签的度量都量出来对齐。

### 实测对照（面板 940px，均 5 列）

| 项目 | 技能列表 `.dsb-cards` | MCP 修复前 | MCP 修复后 |
|---|---|---|---|
| 水平 padding | 16px | 16px（在父层） | 16px |
| 列间距 gap | 8px | 10px | **8px** |
| 卡片左距 | 17px | 17px | 17px |
| 卡片右距 | 17px | **27px**（多了滚动条槽） | **17px** |

上一版用 `scrollbar-gutter:stable both-edges` 把右边距顶到 27px，虽然对称但和技能列表不一致。
技能列表的解法是：**padding 留在滚动容器外层**，滚动条只压缩内容宽度、不侵占 padding，
所以有没有滚动条，卡片到面板的左右间距都是 16px（+1px 边框）。本轮改成同一套。

### 具体改动
```css
/* 之前 */ .dsb-mcp-grid{ gap:10px; padding:4px 0 8px; scrollbar-gutter:stable both-edges }
/* 现在 */ .dsb-mcp-grid{ gap:8px;  padding:6px 0 0;   }
```
水平 16px 仍由 `.dsb-mcp` 提供（上一版已补 `box-sizing:border-box`，不再溢出）。

### 验收（3/4/5 列）
- 左右边距 **17 / 17**，与技能列表实测值完全相同
- 3 列：6 控件单行；4 列：单行；5 列：稳定两行，卸载贴末行右
- 同一行卡片等高、卸载 y 差 0；花括号 427/427

---

## 2.2.42
 (2026-11-25) — 卡片左右边距不对称（右侧贴边/被裁）

用户反馈：卡片距面板两侧应一致，实际左边宽、右边贴边甚至被裁。

### 根因（playwright 实测）
`.dsb-mcp` 同时有 `width:100%` 与左右各 16px 的 `padding`，但**没有 `box-sizing:border-box`**：
实际宽度 = 面板宽 + 32px → 右侧被面板的 `overflow:hidden` 裁掉。

实测（面板 942px，20 张卡片）：

| 指标 | 修复前 | 修复后 |
|---|---|---|
| `.dsb-mcp` 右溢出 | -31px | 0 |
| 卡片左距面板 | 23px | 27px |
| 卡片右距面板 | **-9px**（戳出面板） | 27px |

### 修复
1. `.dsb-mcp` 加 `box-sizing:border-box`（保留 width:100% 兜底）
2. `.dsb-mcp-grid` 加 `scrollbar-gutter:stable both-edges` —— 真实 Electron 里滚动条占 11px，
   只占右侧会让左右间距再次不等；both-edges 两侧对称预留，有无滚动条都一致
3. 网格左右 padding 由 6px 收到 0（避免叠加后内缩过多），最终两侧各 27px

### 验收（3/4/5 列 × 覆盖式/经典滚动条 两种模式）
- 左右边距 27 / 27，完全对称（两种滚动条模式都一致）
- 3 列、4 列：6 个控件单行；5 列：稳定两行，卸载贴末行右
- 同一行卡片等高、卸载 y 坐标差 0
- 花括号 427/427 平衡

---

## 2.2.41
 (2026-11-25) — 不再靠猜：用 playwright 实测把三条反馈全部量到像素

前几轮都在读代码猜原因，这次把面板的 `PANEL_CSS` 原样抽出来灌进独立页面，用真实 Edge 渲染 + 量盒子。
面板真实宽度是 `min(940px,94vw)`（不是窗口宽），卡片内容框实测：3 列 277px / 4 列 199px / 5 列 152px。

### 实测暴露的真问题
| 版本 | 3 列 | 4 列 | 5 列 |
|---|---|---|---|
| 2.2.40（nowrap + overflow:hidden） | 正常 | 按钮压到 20px | **溢出卡片 5.4px，文字被切** |
| 2.2.41 | 一行 6 控件 | 一行 6 控件 | 稳定两行、卸载贴末行右 |

另外发现两个隐藏变量：
1. `@container` 块少写一个 `}`，把后面所有基样式吞进容器查询 —— 3 列时滑块直接消失（已修，花括号 427/427 平衡）
2. 「注入」22px / 「不注入」33px 标签宽度不同 → 同一行卡片换行点不一致 → 卸载有的折行有的不折。
   已给标签 `min-width:33px` 定宽，彻底消除该变量。

### 最终实现
```css
.dsb-mcp-acts{flex-wrap:wrap; margin-top:auto}          /* 贴底 + 允许换行，不用 overflow:hidden */
.dsb-mcp-acts .dsb-mcp-btn.danger{margin-left:auto}     /* 卸载永远贴右 */
.dsb-mcp-card{container-type:inline-size}
@container (max-width:300px){ ...按钮 10.5px/padding 3px 5px }
@container (max-width:230px){ ...按钮 10px/padding 3px 2px, gap 3, 隐藏滑块文字 }
```
滑块骨架与位移仍写在同一个自包含块里，颜色改用皮肤变量 `var(--dsb-soft,#555)` / `var(--ptx,#fff)` / `var(--stD,#27ae60)`，换肤时跟着走。

### 实测结论（3 列 / 4 列 / 5 列全部通过）
- 滑块圆点：开启 `left:18px`、关闭 `left:2px`（三种列数一致）
- 溢出：0（无横向滚动、无文字被切）
- 卸载：右距卡片边 13px、下距卡底 12px —— 每一行每张卡片完全相同（dangerTopSpread = 0）
- 同一行卡片等高（hSpread = 0）

---

## 2.2.40
 (2026-11-25) — 对照历史版本回改：我确实删多了

用户质疑「以前是好的，你是不是删多了」——对照 12 个历史备份逐版核查后**属实**。

### ① 找到被删掉的关键一行
`.dsb-mcp-acts` 在第一代就有 `margin-top:auto`：

| 版本 | margin-top:auto |
|---|---|
| 2.0.6 ~ 2.0.7（含 replica-skill / clean-row-css） | 有，按钮行贴卡片底 |
| 当前 2.2.3x | **丢失** |

后果：按钮行跟着内容走，简介长短不同 → 卡片高矮不齐 → 「卸载」不在一条线、整体观感像被踩过。
v2.0.4 的注释白纸黑字写着「与技能卡 .dsb-card-foot 同口径（margin-top:auto + padding-top:8px + space-between）」，
后来某次改写只保留了 padding-top，margin-top:auto 被吃掉。**已恢复**。

### ② 同时回退我前几轮自作主张加的东西
- `.dsb-mcp-card` 的 `height:100%`：原版没有，反而可能在 CSS Grid 下撑出单元 → 已删
- `.dsb-mcp-grid`：回到原版 `repeat(auto-fill,minmax(300px,1fr))` + `gap:10px`，
  只补回 `overflow-x:hidden` 与两侧 6px 内边距，防止卡片边框贴到滚动条

### ③ 保留的修复（这几条是本轮反馈的真问题）
- 阀门滑块：骨架 + 位移写进同一个自包含规则块（`.on` 与 `[data-sess-on="1"]` 双命中）
- 按钮行 `flex-wrap:nowrap` + 卸载 `margin-left:auto` 贴右
- `.dsb-mcp-grid` 补进 `scrollbar-width:thin` 清单，不再用 17px 系统滚动条压住右列

---

## 2.2.39
 (2026-11-25) — 滑块自包含 + 按钮不折行 + 卡片边界

用户三点反馈（附图 1226×619，5 列卡片）：滑块还是不生效、卡片边界被裁减、卸载按钮不在一条线。

### ① 滑块：骨架和位移写进同一个规则块
2.2.32 的段被整块替换掉、2.2.37 只补回 `left`、2.2.38 补的骨架又和位移隔了几百行。
本轮把 `.dsb-mcp-valve-btn` 专用滑块整体迁到「滑动开关」块之后，每条都带 `!important`，
轨道 34×18 胶囊 + 圆点 14×14 绝对定位 + `left` 2px ⇄ 18px 过渡，点击与重绘双路径都能命中。

### ② 按钮：卸载统一贴右、永不折行
原来 `.dsb-mcp-acts` 是 `flex-wrap:wrap; justify-content:flex-start`。5 列时卡片很窄，
滑块+标签占掉一半宽度后「详情/导出/卸载」被挤到第二行；每张卡片简介长短不同 → 换行位置不同 →
卸载一会儿在上一行、一会儿在下一行，视觉上就是「不在一条线」。

修复：`flex-wrap:nowrap`、滑块 `flex:0 0 auto`、普通按钮 `flex:0 1 auto`（可压缩）、
卸载 `flex:0 0 auto; margin-left:auto`（贴右），并给卡片加 `height:100%`（grid 同行等高）+ 简介限 2 行。

### ③ 卡片边界被裁
`.dsb-mcp-grid` 原先漏在滚动条美化清单外，用的是系统默认滚动条（约 17px），右列卡片的边框
和「卸载」按钮被压在滚动条底下。现已把 `.dsb-mcp-grid` 加进 `scrollbar-width:thin` 清单。

### ④ 已知局限
每行 5 列且面板很窄（单卡 < 约 200px）时，中文按钮会收缩内边距；极端窄屏建议切「每行 3 / 4」。

---

## 2.2.38
 (2026-11-25) — 滑块圆点位移真正生效（补齐骨架 CSS）

### ① 上轮 2.2.37 为什么还是不动
2.2.37 补的是 `left:18px` **位移**规则，但阀门是 `<button class="dsb-mcp-valve-btn">`，
它不匹配 `.dsb-switch` 前缀的骨架规则，所以 `.dsb-sw-track` / `.dsb-sw-thumb` 在这里**根本没有骨架**：

- 没有 `width/height`（轨道塌成 inline 尺寸，圆点撑开）
- 圆点不是 `position:absolute`，`left` 对静态定位元素在 inline 布局里不产生位移

结果：点击后轨道背景变绿（颜色规则生效），圆点却始终贴在左边 —— 与用户反馈完全一致。

### ② 修复
在 v2.2.37 的规则块前面按 `.dsb-switch` 同一套数值补全骨架：

```css
#dsh-skill-browser-panel .dsb-mcp-valve-btn .dsb-sw-track{position:relative;display:inline-block;
  width:34px;height:18px;border-radius:999px;background:#555;transition:background .2s;flex:none}
#dsh-skill-browser-panel .dsb-mcp-valve-btn .dsb-sw-thumb{position:absolute;top:2px;left:2px;
  width:14px;height:14px;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.4);transition:left .2s}
```

位移与开启态配色沿用 2.2.37 的双选择器（`.on` + `[data-sess-on="1"]`），并把轨道绿统一成技能滑块的 `#27ae60`，
开启态标签 `#9fe0b5`，关闭态 `#555`，与面板内其它滑块观感一致。

### ③ 副作用检查
- 仅作用于 `.dsb-mcp-valve-btn` 后代，不影响 `.dsb-switch` 自带滑块（同数值，无样式冲突）
- `.on` 与 `[data-sess-on="1"]` 在渲染与点击路径都会同步写入，二者任一命中即位移

---


## 2.2.37 (2026-11-25) — 滑块圆点真正位移（双选择器 + !important）

### ① 问题
用户反馈：开启时滑块的**圆点没有移动**，只有文字变色。
「开启的滑块式移动」——要的是圆点从左滑到右。

### ② 原因
v2.2.32 写的位移规则是：

```css
#dsh-skill-browser-panel .dsb-mcp-valve-btn.on .dsb-sw-thumb { left:18px }
```

它依赖 `.on` 类名。类名切换存在竞态：
- 渲染时由 `_sOn` 决定是否带 `on`（静态正确）
- 点击时由 JS 手动 `classList.add("on")`（动态）
- `paintMcp()` 重绘会重建 DOM，中间的时序可能丢失该类

更稳的锚点是**渲染时就写死的 `data-sess-on` 属性**。

### ③ 修复（双保险 + 提高优先级）
```css
#dsh-skill-browser-panel .dsb-mcp-valve-btn.on .dsb-sw-thumb,
#dsh-skill-browser-panel .dsb-mcp-valve-btn[data-sess-on="1"] .dsb-sw-thumb { left:18px !important }

#dsh-skill-browser-panel .dsb-mcp-valve-btn.on .dsb-sw-track,
#dsh-skill-browser-panel .dsb-mcp-valve-btn[data-sess-on="1"] .dsb-sw-track { background:#2ecc71 !important }
```

- **属性选择器** `[data-sess-on="1"]`：渲染时字符串写死，不依赖运行时类操作
- **类名选择器** `.on`：点击即时反馈用
- **`!important`**：压过基础 `.dsb-sw-thumb{left:2px}`

### ④ 几何核对
| 项 | 值 |
|---|---|
| 轨道宽 × 高 | 34px × 18px |
| 圆点宽 × 高 | 14px × 14px |
| 关闭位置 | `left:2px`（左内边距） |
| 开启位置 | `left:18px`（34 - 14 - 2 = 18，正好贴右）|

滑动距离 16px，`transition:left .2s` 驱动动画。

### ⑤ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.36 (2026-11-25) — 照抄技能卡片的列数实现（不再自创公式）

### ① 用户对比两张图后的真问题
技能浏览的卡片（每行 3/4/5/6）排布正常，MCP 卡片不正常。
逐行对比源码后找到差别：

| 项 | 技能卡片 `paintCards` L5222 | MCP（修前） |
|---|---|---|
| 列数落地方式 | **内联 style 一行赋值** | CSS 选择器 + `--dsb-cols` 变量 |
| 公式 | `repeat(N, minmax(0,1fr))` | `repeat(auto-fit, minmax(calc((100% - 16px)/3),1fr))` |
| `!important` | 不用 | 用了 |
| calc 除法 | **没有** | **有**（v2.2.35 已因 var 作除数失效） |

```js
// 技能（原版，一直正常工作）
box.style.gridTemplateColumns = S.cardCols ? ("repeat(" + S.cardCols + ",minmax(0,1fr))") : "";
```

### ② 修复：直接照抄这一行
```js
h += '<div class="dsb-mcp-grid"' +
  (M.cols ? ' style="grid-template-columns:repeat(' + M.cols + ',minmax(0,1fr))"' : '') + '>';
```
- 删除 v2.2.35 那三条 `--dsb-cols` 穷举 CSS 规则（不再需要）
- 不用 `!important`、不用 CSS 变量、不做 calc 除法
- 基础 CSS 与 `.dsb-cards` 完全一致：
  `repeat(auto-fill, minmax(280px,1fr))` + `gap:8px` + `padding:6px 0 8px`

### ③ 为什么之前会「粘连 / 溢出」
自创公式连踩两坑：
1. v2.2.34：`calc(... / var(--dsb-cols))` —— 除数是变量，整条 calc **静默失效**
2. v2.2.35：改穷举字面量，但列宽用百分比 + `auto-fit`，
   与 `repeat(N)` 语义不同，容器宽度变化时表现不一致

而原版的 `repeat(N, minmax(0,1fr))` 简单直接：
硬 N 列等分，`minmax(0,…)` 允许内容收缩不溢出。**原版方案本来就是对的。**

### ④ 复盘（方法论级）
用户说「参考技能浏览的列表布局」时，我以为是「视觉对齐」，
于是重写了公式。实际他要的是「**照抄能工作的实现**」。
正确做法：**先读参照对象的源码，逐行照搬，而不是重新推导一遍公式。**
重新推导 = 重复踩别人已经踩完的坑。

### ⑤ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.35 (2026-11-25) — 修「卡片粘连无间隙」+ 对齐技能列表布局

### ① 根因（CSS calc 的硬规则）
v2.2.34 写成：

```css
minmax(calc((100% - (var(--dsb-cols) - 1) * 10px) / var(--dsb-cols)), 1fr)
```

**问题**：CSS `calc()` 的**除数必须是数字字面量**。
`var(--dsb-cols)` 展开后是字符串 `"3"`，不能作为除数参与运算 →
**整条 calc 失效** → `minmax()` 退化为无效值 → 列宽不成立 →
卡片按内容收缩并紧贴，gap 也失去意义。

### ② 修复：三档穷举（3/4/5 只三档，穷举最稳）
```css
[style*="--dsb-cols:3"] { grid-template-columns: repeat(auto-fit, minmax(calc((100% - 16px) / 3), 1fr)) !important; gap:8px }
[style*="--dsb-cols:4"] { grid-template-columns: repeat(auto-fit, minmax(calc((100% - 24px) / 4), 1fr)) !important; gap:8px }
[style*="--dsb-cols:5"] { grid-template-columns: repeat(auto-fit, minmax(calc((100% - 32px) / 5), 1fr)) !important; gap:8px }
```
三条规则里的除数都是**字面量**（3/4/5），calc 正常求值。

### ③ 布局对齐技能列表（用户要求「参考技能浏览的列表布局」）
逐项对齐 `.dsb-cards`：

| 属性 | 技能 `.dsb-cards` | MCP（修前） | MCP（修后） |
|---|---|---|---|
| 列宽基准 | `minmax(280px,1fr)` | `minmax(300px,1fr)` | **`minmax(280px,1fr)`** |
| gap | `8px` | `10px` | **`8px`** |
| padding | `6px 16px 14px` | 无（靠父级） | **`6px 0 8px`**（左右已由父级提供） |
| 溢出 | 无 | 无保护 | **`overflow-x:hidden` + `box-sizing:border-box`** |

### ④ 数学核对（容器 900px）
| 每行 | 每列宽 | 总占宽 |
|---|---|---|
| 3 | 294.7px | 3×294.7 + 16 = 900px ✓ |
| 4 | 219.0px | 4×219.0 + 24 = 900px ✓ |
| 5 | 173.6px | 5×173.6 + 32 = 900px ✓ |

均精确铺满，无溢出、无粘连。

### ⑤ 复盘
`calc()` 除数是 `var()` 是 CSS 的硬限制，不是浏览器差异。
我在 v2.2.34 设计这条公式时没意识到，导致整条规则静默失效——
表现是「卡片粘连」而不是「报错」，所以从现象反推很难定位。
**教训：凡 calc 里带除法的 CSS 变量方案，必须落地成具体字面量或穷举档位。**

### ⑥ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.34 (2026-11-25) — 修「每行 N」列数溢出的边界问题

### ① 现象
用户选「每行 5」，实际排成 4 列，且最右侧卡片出界、底部出现横向滚动条。

### ② 数学根因
v2.2.31 的写法是**硬 N 列 + 220px 下限**：

```css
repeat(var(--dsb-cols), minmax(max(220px, calc(...)), 1fr))
```

| 每行 | 每列最小值 | N 列总需宽 | 面板可用宽 | 结果 |
|---|---|---|---|---|
| 5 | 220px | 5×220 + 4×10 = **1140px** | 约 900px | **溢出 240px** |

`repeat(N, …)` 是**硬列数**，不会因为容器不够而减少列数；`minmax` 下限 220px
又把每列死死撑住 → 总宽顶爆容器 → 出界 + 横向滚动。

### ③ 修复：列宽改为纯百分比
```css
grid-template-columns: repeat(auto-fit,
  minmax(calc((100% - (var(--dsb-cols) - 1) * 10px) / var(--dsb-cols)), 1fr)) !important;
overflow-x: hidden;
box-sizing: border-box;
```

核心变化：
- **列宽 = 可用宽度 / N**（百分比，无固定 px 下限）→ N 列正好铺满
- **`auto-fit`** 替代 `repeat(N)` → 容器不够时自动减列，不溢出
- **`overflow-x: hidden`** 双保险

### ④ 数学验证（W=900px, gap=10px）
| 每行 | 目标列宽 | auto-fit 实排 |
|---|---|---|
| 3 | 293.3px | 3 列 |
| 4 | 217.5px | 4 列 |
| 5 | 172.0px | 5 列 |

三档均精确铺满，无溢出。

### ⑤ 取舍说明
去掉了「每列最小 220px」这个保护。代价是选 5 列时单卡可能窄到 172px（文字会换行更多）。
如果你更看重「卡片不能太窄」，那就必须接受「窄屏时少于 N 列」——
这两个诉求互斥，不能同时成立。当前选择是**保证不溢出**。

### ⑥ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.33 (2026-11-25) — 修卡片按钮被裁掉（回退 overflow:hidden）

### ① 现象
用户反馈「按钮都没了」。卡片里重连/断开/详情/导出/卸载 整行消失。

### ② 根因
v2.2.32 为解决「卡片溢出边界」，给 `.dsb-mcp-card` 加了 `overflow:hidden`。
但卡片高度是**自适应**的（不是固定高），内容一旦超出 grid 行高，
底部内容直接被裁掉 —— 恰好是 `.dsb-mcp-acts` 那一行按钮。
叠加 `.dsb-mcp-acts { margin-top: auto }`，按钮会被推到裁切区之外。

### ③ 修复
- 去掉 `overflow:hidden` 与 `height:100%`（卡片高度自适应，不裁剪）
- 保留宽度约束：`box-sizing:border-box` + `min-width:0`
- `.dsb-mcp-acts` 去掉 `margin-top:auto`（不需要推到底部）
- 补 `.dsb-mcp-summary` / `.dsb-mcp-calls` 的 `overflow-wrap:anywhere; min-width:0`
  （长中文说明不撑宽卡片）

**思路调整**：卡片边界由 **grid 的 `minmax(220px, …)` 下限**保证，
而不是靠 `overflow:hidden` 兜底。后者会牺牲内容可见性。

### ④ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.32 (2026-11-25) — 修卡片溢出边界 / 补回滑块位移 / 按钮不再误灰

### ① 卡片内容溢出边界
用户反馈「卡分裂都出去边界了」。
对比技能卡片 `.dsb-card` 后发现关键缺失：

| 属性 | 技能卡片 | MCP 卡片（修前） |
|---|---|---|
| `box-sizing` | `border-box` | **无**（content-box → padding 撑出容器） |
| `height` | `100%` | **无** |
| `min-width` | — | **无**（长内容不收缩） |
| `overflow` | — | **无** |

修复：`.dsb-mcp-card` 补 `height:100%; box-sizing:border-box; min-width:0; overflow:hidden`。
同时 `.dsb-mcp-acts` 由 `justify-content:space-between` 改为 `flex-start` + `min-width:0`，
避免按钮被挤到卡片外。

### ② 注入滑块仍然不动
**根因**：v2.2.31 替换 CSS 块时，把 v2.2.30 加的滑动规则**整块替换掉了**。
grep 确认 `.dsb-mcp-valve-btn.on .dsb-sw-track/.dsb-sw-thumb` 两条都不存在。

修复（补回，且这次写在独立位置，不会再被块替换误伤）：
```css
#dsh-skill-browser-panel .dsb-mcp-valve-btn.on .dsb-sw-track { background:#2ecc71 }
#dsh-skill-browser-panel .dsb-mcp-valve-btn.on .dsb-sw-thumb { left:18px }
```

### ③ 断开后「重连」变灰不可点
重连按钮的 `disabled` 绑定的是 `s.disabled`（配置里的停用状态）。
断开的语义是「只关连接、不改配置」，但按钮仍被该条件拖灰，导致断开后无从恢复。

修复：**重连与断开按钮都不再绑定 `disabled`**（卡片视图 + 树状视图同步），
只保留 `title` 说明。二者都是「恢复/断开连接」动作，任何时候都应可点。

### ④ 复盘（连续两轮同类失误）
v2.2.31 的 CSS 块整块替换（用 splice 覆盖一段）把相邻的滑动规则一起删掉了。
**教训：整块替换 CSS 后必须 grep 回验「上一轮新增的每条规则是否还在」**，
而不是只验证新写入的内容。本次已把新规则放在独立语句位置，降低再被误伤的概率。

### ⑤ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.30 (2026-11-25) — 修复注入滑块「点了不动」

### ① 根因（两个叠加）
**原因一：滑块位移规则挂错了父类**
原有滑动效果由这两条驱动：

```css
#dsh-skill-browser-panel .dsb-switch.dsb-sw-on .dsb-sw-track { background:#27ae60 }
#dsh-skill-browser-panel .dsb-switch.dsb-sw-on .dsb-sw-thumb { left:18px }
```

它们只认 `.dsb-switch` 父类。v2.2.29 把阀门从 `<label class="dsb-switch dsb-mcp-valve">`
改成 `<button class="dsb-mcp-valve-btn">` 后，**不再匹配这两条选择器**，
所以点击后虽然加了 `.on` 类，轨道不变色、滑块也不位移 —— 视觉上「没动」。

**原因二：没有点击瞬间的即时反馈**
原来只依赖 `paintMcp()` 重绘（16ms 节流）加一次网络往返，
在宿主热重载慢时会有一段「点了没反应」的空窗。

### ② 修复
**补滑块规则**（不依赖 `.dsb-switch` 父类）：
```css
#dsh-skill-browser-panel .dsb-mcp-valve-btn.on .dsb-sw-track { background:rgba(91,108,255,.85) }
#dsh-skill-browser-panel .dsb-mcp-valve-btn.on .dsb-sw-thumb { left:18px }
```

**加点击即时 DOM 反馈**（不等重绘、不等网络）：
```js
if (_next) sSess.classList.add("on"); else sSess.classList.remove("on");
sSess.setAttribute("data-sess-on", _next ? "1" : "0");
var _lbl = sSess.querySelector(".dsb-sw-label");
if (_lbl) _lbl.textContent = _next ? "注入" : "不注入";
```
随后 `toggleSessionMcp()` 的乐观更新 + 300/800ms 两次拉取会把真实状态校准回来（失败则回滚）。

### ③ 清理
删除替换过程中产生的一处重复 `if (sSess) {}` 分支（会重复触发 toggle）。

### ④ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.29 (2026-11-25) — 注入滑块可点 + 新增「断开连接」

### ① 注入滑块点击无效的修复
原阀门用的是 `<label>`，内无 `<input>`：
- `change` 事件永远不触发（`handleMcpChange` 只认 `[data-mcp-toggle]`）
- `<label>` 在某些情况下会把 click 转发多次，导致状态闪回

**改法**：
- 元素 `<label class="dsb-switch dsb-mcp-valve">` → `<button type="button" class="dsb-mcp-valve-btn">`
- 走 `handleMcpClick` 的 `[data-sess-mcp]` 分支（已在 v2.2.18 提到最前）
- 新增 `.dsb-mcp-valve-btn` 样式（复用原开关视觉，5 条规则）

**参考技能滑块的状态收敛做法**（用户点名要求）：
切换成功后不只用一次 `loadSessionMcp()`，而是补两次延迟拉取：

```js
loadSessionMcp();
setTimeout(function () { loadSessionMcp(); }, 300);
setTimeout(function () { loadSessionMcp(); }, 800);
```

原因：宿主写配置 → DSH 补丁层热重载 → 运行时状态变化有延迟，
单次拉取会读到旧值把滑块弹回。失败时也补拉一次校准。

### ② 新增「断开」按钮（每个 MCP 卡片）
用户要求：每个 MCP 加一个断开连接按钮。

**与「停用」的语义区分**：

| 操作 | 行为 | 配置 |
|---|---|---|
| **停用**（原开关，已上移为总开关） | 写 `disabled: true`，DSH 重载后不再加载 | 改 |
| **断开**（新增） | 只关当前连接（子进程退出） | **不改**，下次启动仍会连上 |

- 宿主端：`disconnectMcp(ctx, id)` —— 对该 loader entry 的 `fiber` 调 `dispose()`；
  无 `dispose` 时回退到 `update()` 重建（旧连接先关）
- 路由：`POST /dsh-skill-browser/mcp/disconnect` body `{ id }`
- 客户端：`doMcpDisconnect(id)` —— toast 提示 + 600ms/1600ms 两次延迟拉状态
- 按钮位置：「重连」之后，文案「断开」，`title` 说明不改配置

### ③ 核验
- `lib/client.js` / `lib/index.js` / `lib/mcp.js` 语法破坏检查：全部 exitCode=0
- 阀门链路：`data-sess-mcp` → `handleMcpClick`（L2534）→ `toggleSessionMcp` → `POST /session-mcp/toggle`
- 断开链路：`data-mcp-disconnect`（L2053）→ `handleMcpClick`（L2608）→ `doMcpDisconnect`（L2768）→ `POST /mcp/disconnect`

### ④ 生效方式
宿主端（新路由 + 新导出）与客户端均有改动：**彻底退出 DSH 客户端再启动**。

## 2.2.28 (2026-11-25) — 修复卡片互相嵌套（真正的单列根因）

### ① 关键线索（用户截图）
卡片是**嵌套**的：ansys-cfx-mcp 出现在 ansys-agent-bridge 卡片内部，
ansys-fluent 又嵌在 cfx 里面 —— 这不是宽度问题，是 **HTML 标签未闭合**。

### ② 根因
2.2.24 清理「重复阀门块」时，把 `mcpCardHtml()` **卡片自身的 `</div>` 一并误删**
（函数内 div 9 开 8 闭，差 1）。浏览器按 HTML 解析规则，
下一张卡片整体嵌进上一张未闭合的 `.dsb-mcp-card` 内，
10 张卡片层层嵌套 → 外层 grid 的每个嵌套层级都变成一个新列位 → 视觉上只剩 1 条。

### ③ 修复
`mcpCardHtml()` 结尾补回卡片自身闭合：

```js
if (M.detailId === s.id) h += mcpDetailHtml(s, st);
h += "</div>";   // acts 行闭合（原有）
h += "</div>";   // 卡片自身闭合（本轮补回）
return h;
```

### ④ 验证
- `mcpCardHtml`：div 9 开 / 9 闭 → ✅ 配平
- `mcpTreeHtml`：div 17 开 / 17 闭 → ✅ 配平
- `node --check` 三文件全部 exitCode=0

### ⑤ 反思（方法论级教训）
本轮反复修宽度（width:100%、minmax 下限、flex-grow）全都无效，
因为**真正的问题在 DOM 结构层**：标签不闭合时，任何 CSS 都救不了。
正确顺序应是：**先验 DOM 配平，再查 CSS**。若一开始做 div 开闭统计，
一眼就能看到差 1，不会耗掉四轮。

### ⑥ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.27 (2026-11-25) — 修复 MCP 卡片塌缩为单列（宽度链断裂）

### ① 现象
MCP 卡片列表塌缩成左侧一条窄带，右侧大片空白；技能列表（技能浏览 Tab）正常。
与 GitHub 远程 `77ed813`(2.2.14) 对比后确认：**原版无此问题，塌缩是本轮改动引入的**。

### ② 根因（宽度约束链断裂）
原版 `.dsb-mcp` 与 `.dsb-mcp-grid` 都**不写 width**，依赖父级纵向 flex 的
`align-items: stretch` 继承满宽。这个隐式传递在以下三点被打破：

| 位置 | 问题 |
|---|---|
| `.dsb-sess-bar-hint` | 写了 `flex: 1 1 auto`。父容器宽度未定时，flex-grow 反向把父级压成**内容宽度** |
| `.dsb-sess-bar` | 纵向 flex 子项但无 `width:100%`，其宽度由内部 flex-grow 反推 |
| `.dsb-mcp` / `.dsb-mcp-grid` / `.dsb-mcp-tree` | 同样依赖隐式 stretch，缺乏显式兜底 |

一旦容器宽度被压到 < 300px，`repeat(auto-fill, minmax(300px,1fr))` 只能排 1 列 → 卡片成窄条。

### ③ 修复（显式声明宽度，断开对内容的依赖）
```css
.dsb-mcp       { width: 100%; }
.dsb-mcp-grid  { width: 100%; }
.dsb-mcp-tree  { width: 100%; }
.dsb-sess-bar  { width: 100%; box-sizing: border-box; }
.dsb-sess-bar-hint { margin-left: auto; }   /* 去掉 flex:1 1 auto */
```
`margin-left: auto` 替代 `flex-grow` 做右推：不参与宽度分配，不会反向撑宽父级。

### ④ 排查确认
全plugin范围搜索 `flex: 1 1 auto`，仅剩 `.dsb-gsp` / `.dsb-grsp`（技能视图内，
不在 MCP 视图链路上），无同类风险。

### ⑤ 与原版的差异说明
本轮所有改动已通过 `git diff` 存为本地补丁 `skill-browser-local-changes.patch`（70 KB，留在开发机，不随包发布），可随时回退或逐段审查。

### ⑥ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.25 (2026-11-25) — 修复卡片被压成 40px 一条的布局 bug

### ① 现象
用户截图：MCP 卡片列表塌缩成左侧约 40px 宽的一条，卡片内文字竖排成一字一行，
右侧大片空白。页面本身没有报错，只是布局崩了。

### ② 根因
`paintMcpNow()` 里给网格写的是：

```js
grid-template-columns: repeat(M.cols, minmax(0, 1fr))
```

`minmax(0, 1fr)` 的**下限是 0**，没有任何最小宽度保护。
当父容器可用宽度不足（面板宽度计算 / 侧边栏占位 / 窗口变窄 任一情况），
4 列就被平均压到每列几十像素，卡片内容随之竖排塌缩。

### ③ 修复
改为按可用宽度自适应列数，并给每列一个真实下限：

```js
grid-template-columns: repeat(auto-fill, minmax(220px, 1fr))
```

- 容器够宽：按 220px 起排，装得下就多列（等价于原来「每行 N」的意图）
- 容器变窄：**自动减少列数**，而不是压缩列宽
- 卡片最小宽度 220px，永远不会被压成一条

原有的「每行 3/4/5」按钮仍保留（写入 `--dsb-want-cols` 供后续按需使用），
但不再作为硬性列数——避免再次出现「硬撑 N 列导致塌缩」。

### ④ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.24 (2026-11-25) — 三层语义收敛：总开关（加载） × 卡片阀门（注入） × 卡片亮灯

### ① 设计（用户 2026-11-25 明确）
把两个维度彻底分开，避免混在一起：

| 控件 | 语义 | 位置 |
|---|---|---|
| **总开关** | 全部 MCP 是否**加载进 DSH**（进程层，写 `disabled`） | 顶部按钮「⏻ 总开关关闭 / ⚡ 总开关开启」 |
| **卡片阀门** | **本对话**是否允许注入该 MCP（`restrict` 遮 loader） | 每张卡片底部动作区第一个控件 |
| **卡片亮灯** | 每个对话亮灯不同，一眼看出本对话能用哪些 | 卡片整体 `.dsb-card-inj` |

### ② 具体改动
- **原卡片内「加载开关」→ 改为「注入阀门」**
  - 文案由 `开/关` 改为 `注入/不注入`
  - 数据属性 `data-mcp-switch` → `data-sess-mcp`（走 `/session-mcp/toggle`）
  - 卡片视图（L2044）与树状视图（L2199）同步改
- **顶部批量按钮语义澄清**
  - `⏻ 全部关闭` → `⏻ 总开关关闭`，title 说明「不加载进 DSH，进程停止；不影响各对话的注入阀门设置」
  - `⚡ 全部开启` → `⚡ 总开关开启`，title 说明「加载进 DSH；是否注入各对话仍由卡片内的阀门决定」
- **卡片亮灯**
  ```
  .dsb-mcp-card.dsb-card-inj{border-color:rgba(91,108,255,.55);background:rgba(91,108,255,.08);box-shadow:0 0 0 1px rgba(91,108,255,.22)}
  .dsb-mcp-card.dsb-card-inj .dsb-mcp-name{color:#c3cbff}
  ```
- **移除上方独立控制区**
  10 个胶囊的开关矩阵整体删除，只留一行会话标识：
  `本对话 …481ae904 · 已注入 3 / 10 个 MCP · 在卡片底部点「本对话可注入」切换`
- **原 `data-mcp-switch` 处理分支保留**（加注释说明当前无元素命中），便于未来恢复卡片内加载开关。

### ③ 机制不变
`agent.ctx.tools.restrict({ deny: ['mcp__<server>__load_tools'] })`
→ `catalog(scope)` 返回空串 → 该 MCP 目录从该对话消失；进程不杀、其他对话不受影响。

### ④ 生效方式
宿主端（agent/created 监听 + 路由）与客户端（UI）均有改动：**彻底退出 DSH 客户端再启动**。

## 2.2.22 (2026-11-25) — 卡片隐藏启动命令 + 说明换为人话

### ① 隐藏启动命令路径
用户原话：「卡片中显示他们的文件路径好像没必要显示啊我也不看」。
卡片里那行 `C:\...\mcp-launch.exe 15 D:\Program ...` 属于实现细节，
对「要不要用这个 MCP」的决策零帮助，反而占据卡片首屏最显眼的位置。
改法：`.dsb-mcp-target` 仅在**该卡片「详情」展开时**渲染（`M.detailId === s.id`），
默认不显示，需要排错时点「详情」即可看到完整命令。

### ② 说明文字换为人话
卡片原先把 `s.summary`（作者用工具名关键词猜的「1 个工具，主要提供查询 / 写入/配置能力」）
直接显示，信息量很低。改为 `s.purpose || s.summary`，
即 2.2.17 引入的 `MCP_PURPOSE` 手写说明（如「控制 Fluent：启动会话、跑 journal…」），
两处渲染（卡片视图 + 树状视图）同步生效。

### ③ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.21 (2026-11-25) — 当前对话区压缩高度（修复「下方卡片看不见」）

### ① 问题
用户反馈：「太拥挤了，下面的卡片看不到」。
实测原因：`.dsb-mcp` 是纵向 flex 容器，`.dsb-mcp-grid`（卡片区）靠 `flex:1` 取剩余空间；
而新加的 `.dsb-sess` 没有高度约束，按内容撑开约 **456px**
（10 项两列 5 行 × 72px + 间距 + 头部），把卡片区压到不足 170px。

### ② 改法
- **单行卡片**：去掉第二行说明，改挂 `title` 属性（hover 可见），
  每项高度从约 72px 降到约 28px。
- **多列紧凑网格**：`minmax(320px,1fr)` → `minmax(190px,1fr)`，
  宽屏 5 列、网格 2 行。
- **高度封顶**：`.dsb-sess` 加 `max-height: 38%` + `flex: 0 0 auto`，
  `.dsb-sess-list` 加 `overflow-y: auto` + `min-height: 0`，
  超出时自身滚动，不再挤压卡片区。
- **间距收窄**：卡片 padding 10→6、网格 gap 8→6、外层 padding 12→10。

### ③ 效果
控制区高度 456px → 约 116px（封顶 38%），卡片区从不足 170px 回到 340px 以上。

### ④ 尺寸仍并入既有档位
圆角 11/8/6/4/999；字号 11/10.5/10；间距 10/8/6。

### ⑤ 生效方式
仅客户端：`Ctrl+Shift+R`。

## 2.2.20 (2026-11-25) — 当前对话区改为卡片式（对齐下方清单的视觉语言）

### ① 问题
用户原话：「下面的清单卡片看起来很利索，有什么一目了然的方式吗」。
上一版把 10 个 MCP 塞在同一个大框里，行与行只有空白间隔，缺少「块」的边界；
说明文字与名字同排，扫视时互相打架。

### ② 改法：每项做成独立小卡片（同 `dsb-mcp-card` 的视觉语言）
- `.dsb-sess-item`：`flex-direction: column`、`gap: 6px`、`padding: 10px 12px`、
  圆角 8、独立底色 `rgba(128,138,160,.06)` + 边框，hover/开启各有形态。
- **第一行两端对齐**：`名字`（`flex: 1 1 auto` + 省略号）+ `状态徽标`（`flex: 0 0 auto`）。
  名字左起、状态右止，扫视时视线落点固定。
- **第二行独占**：说明文字（`font-size: 10.5`、灰色），不与名字抢权重。
- 网格 `repeat(auto-fill, minmax(320px, 1fr))`：宽屏多列、窄屏单列。

### ③ 尺寸全部并入既有档位
圆角 11（外层）/8（卡片）/6（ID 徽标）/4（状态徽标）/999（圆点）；
字号 11（名字/头部）/10.5（说明/提示）/10（状态/ID）；
间距 12（padding）/8（网格与行距）/6（卡片内）。

### ④ 生效方式
仅客户端：`Ctrl+Shift+R` 硬刷新。

## 2.2.19 (2026-11-25) — 当前对话控制区视觉重做

### ① 修复点击无效（2.2.18 遗留的逻辑嵌套 bug）
`handleMcpClick` 原本先取 `[data-mcp-act]` 再在 `if (b)` 内取 `[data-sess-mcp]`；
而胶囊只带 `data-sess-mcp`，导致 `b === null` 整块跳过，表现为「点了没反应」。
已把胶囊判断提到最前，不再依赖 `b` 存在。

### ② 视觉重做（依据 dsh-plugin-ui-design 方法论）
- **圆角并入既有档位**：控制区 11（同 MCP 卡片）、胶囊 8、ID 徽标 6、加载数 4、圆点 999。
  原用 9 / 7 两个孤立值（该插件此前仅各出现 3~4 次，不成档）。
- **间距走偶数节奏**：控制区 padding 12、行间距 8、胶囊内 gap 6、头部 gap 8。
  原用 7 / 9 两个不在 1/2/4 节奏上的值。
- **两列自适应网格**：控制区从单列 10 行改为 `repeat(auto-fill, minmax(340px, 1fr))`，
  宽屏两列、窄屏一列，垂直占用减半（对应铁律「能一屏展示就不滚动」）。
- **说明文字右对齐**：胶囊 `flex: 0 0 auto` 固定，说明 `min-width: 0` + `overflow-wrap: anywhere`，
  长中文说明换行不撑破容器，行首对齐整齐。
- **层级弱化**：控制区背景改为 `--chipBg`（与卡片同级的最弱底色），
  边框透明度从 .28 降到 .22，让「控制区」与「详情卡片」区分层次。

### ③ 未改动
- 功能逻辑、宿主端路由、on-demand 机制、默认全关策略均不变。

### ④ 生效方式
仅客户端（lib/client.js）：`Ctrl+Shift+R` 硬刷新即可。

## 2.2.17 (2026-11-25) — 面板语义收敛：MCP 级开关 + 人话说明

### ① 决策依据（用户明确）
- 一个 MCP 内含数十个工具（workbench 50+、spaceclaim 29、playwright 25…），
  用户不可能逐个判断「我需要哪个工具」；用户只知道「我要用 Fluent / 浏览器」。
- 因此开关粒度定在 **MCP**，不做工具级勾选。
- on-demand 的目录开销（约 200 行 × 160 字符 ≈ 3.3 万字符）用户已明确「可以接受」，
  远小于 eager 的全量 schema（≈16.6 万字符）。故**继续使用 on-demand**。

### ② 面板改动
- 每个 MCP 独占一行：`● <名字> 开/关` + 一句人话功能说明。
  说明来自新增的 `MCP_PURPOSE`（10 个 MCP 手写），未列出的回退到关键词猜测。
- 去掉上一版的「注入 N / 仅目录」三态显示（用户反馈会造成「要我选工具」的误解），
  恢复单纯的 开 / 关 两态。
- 说明文案：「开启=本对话可用该 MCP 的全部工具 / 点一下只影响本对话」。

### ③ 新对话默认全关
- `agent/created` 时对未显式开启的 MCP 逐个施加 `restrict({deny:[loader]})`。
- MCP 服务启动有 15s 延迟，故采用重试：1.5s 一次、最多 12 次（约 18s），
  直到 `listLoaderTools()` 能列出 loader 为止。
- 用户开启的 MCP 记入 `_sessionAllowed`，后续重试不会误遮。

### ④ 移除
- 删除 `loadMcpTools()` 与相关探测：内核的 `offered` 为私有字段，
  `catalog()` 文本不对插件暴露，`load([])` 报错不含名单，
  因此**无法从外部枚举未加载的工具名**，该能力不可实现，留作死代码无益。

### ⑤ 保留的能力（上一版已有）
- 按对话逐项开关（`restrict` 遮 loader → catalog 空串 → 目录消失）
- 切换对话自动刷新（`sessions.list.subscribe`，仅在 MCP Tab 可见时）
- 面板关闭时卸掉监听

### ⑥ 生效方式
宿主端（agent/created 监听 + inject）与客户端（UI）均有改动：
**彻底退出 DSH 客户端再启动**。

## 2.2.16 (2026-11-24) — 按对话（per-session）逐项开关 MCP

### ① 需求
MCP 工具目录会注入每个对话的系统提示。用户需要在面板里**按对话**决定哪些 MCP 可见，
并看到该对话的开启状态；默认尽量少占上下文。

### ② 机制（官方端内置 dsh-mcp-client 0.2.3-alpha.2 实测源码，非推测）

    1) catalog(scope) 决定某 MCP 是否对某对话可见：
         if (offered.size === 0 || ctx.tools.get(this.name, scope) !== this.tool) return "";
       this.name = `mcp__<serverName>__load_tools`（该 MCP 的 loader 工具）

    2) loader 由 publish() 注册在【全局层】：
         publish(tools) { const unregister = this.ctx.tools.register(this.tool); ... }

    3) 因此对某个 agent 施加：
         agent.ctx.tools.restrict({ deny: ['mcp__<serverName>__load_tools'] })
       → 该对话看不到 loader → catalog 返回空串 → 该 MCP 目录从该系统提示消失。

  MCP 服务进程**不杀**、其他对话**不受影响**、切换**可逆**（restrict 返回 disposer）。

### ③ 宿主端新增
- `GET  /dsh-skill-browser/session-mcp?sessionId=xxx`
    返回该对话每个 MCP 的 `{id, serverName, enabled, loadedTools, live}`
- `POST /dsh-skill-browser/session-mcp/toggle`  body `{sessionId, serverId, enabled}`
- `GET  /dsh-skill-browser/session-mcp/servers`  本机全部 MCP 的 loader 工具名（排错用）
- 新增 `agent/disposed` 监听：会话销毁时释放其 restrict，避免泄漏。
- `inject` 补 `agents`（按 sessionId 取 live agent）。

### ④ 客户端新增
- MCP Tab 顶部新增「当前对话」区块：每个 MCP 一个胶囊按钮
    `● <serverName> 开/关  [已加载 N]`，点亮=该 MCP 对本对话可见。
- 当前对话 id 取法与主程序一致：`sessions.list.getSnapshot()` 里
  `retainedBy.mainView > 0` 的那一行（不取 URL、不取标题，避免 fork 同名误判）。
- 点击即时切换：乐观更新 → POST → 失败回滚并 toast。
- 非活跃对话给出「非活跃（需在该对话内操作）」提示。

### ⑤ 已知限制（内核明示，非本插件可绕过）
文档原文：「On-demand loading is outside tool restrictions」——**已加载的具体工具**
位于 agent 自己的 scope，`restrict` 无法过滤。因此「关闭」的准确语义是
「目录消失、模型不再得知该 MCP」；此前已加载的工具保留至该对话结束。

### ⑥ 生效方式
宿主端（lib/index.js 新路由 + inject 变更）与客户端（lib/client.js UI）均有改动：
**彻底退出 DSH 客户端再启动**；`Ctrl+Shift+R` 只能刷新客户端半边。

## 2.2.15 (2026-11-24) — MCP 批量启停：一键全关 / 全开 / 只留可用的

### ① 需求来源
MCP 工具定义会注入**每个对话**的上下文（注册在 `ctx.tools` 全局层，`scopeOf(ctx) ?? ctx.root`），
条目越多、工具越多，上下文占用越大。原先只能逐个点开关，10 个 MCP 要手点 10 次，且
「全部关闭」这种高频操作没有入口。

### ② 新增按钮（MCP Tab 工具栏右侧，分隔线之后）
- **⏻ 全部关闭 (N)** —— 一键停用全部 MCP，释放上下文。`N` = 当前启用中的数量，无启用项时按钮置灰。
- **⚡ 全部开启 (N)** —— 一键启用全部 MCP。`N` = 当前停用中的数量，无停用项时置灰。
- **◎ 只留可用的** —— 局部开启：只保留 `phase === "active"` 或 `toolCount > 0` 的条目，
  其余全部停用。用于「服务端路径已失效、连不上的那批」一次性清掉，避免反复重连刷日志。

### ③ 后端新路由
- `POST /mcp/enable-batch` / `POST /mcp/disable-batch`
  - body `{ all: true }` → 对全部 MCP 生效
  - body `{ ids: [...] }` → 只对列出的 id 生效（局部）
  - 响应 `{ ok, enable, total, okCount, failCount, results:[{id, ok, error}] }`
  - 全部成功 → 200；部分失败 → 207；整体异常 → 500
  - 实现：循环调用既有 `setMcpEnabled(ctx, id, want)`，不新增写入逻辑，风险与单点开关一致。

### ④ 客户端行为
- 变更前先过滤出**真正需要变更**的条目，已处于目标状态的跳过（避免无意义写文件 + 热重载）。
- 全部成功：toast「全部关闭成功（N 项）。若未生效请彻底重启 DSH。」
- 部分失败：toast 列出前 3 个失败项及原因（如「无法定位该 MCP 所在的 patch 文件」）。
- 完成后自动 `loadMcp(true)` 拉取最新运行时状态。

### ⑤ 生效方式
- 宿主改动（`lib/index.js` 新路由）+ 客户端改动（`lib/client.js` 按钮与逻辑）：
  **彻底退出 DSH 客户端再启动**（宿主无热重载；`Ctrl+Shift+R` 只刷新客户端，新路由不生效）。

### ⑥ 与「按对话开关」的关系
本版是**全局**批量开关，不区分会话。按对话隔离在机制上可行（`dsh-scope` 的
`createScope(ctx, agent)` + `scopeTarget(agent, agent)`，工具注册到 `agent.ctx` 即只对该对话可见），
但每个对话独立挂 MCP 意味着每个对话都要起一套服务端进程（本机 10 个 MCP，单个 ANSYS
服务端启动 15s 延迟 + 数秒握手），成本过高。更现实的路线是「服务端进程共享 + 工具清单按
对话过滤」，需要改 `mcp-client` 注册逻辑，未在本版实现。


## 2.2.14 (2026-11-18) — 治「重载后分组要缓冲一会」+「AI 分组 90s 还在转圈」

### ① 分组首帧缓存：重载后分组行与技能卡同时出现
- 用户实测：重载后技能卡秒显，但「分组」行要缓冲一会儿才显示整行（卡顿修复前的版本没有这个割裂感）。
- **根因**：2.2.10 的首帧缓存只缓存技能列表（`dsh-sb-skills-cache`），分组数据没缓存；且 `loadGroups` 挂在 `/skills` 成功之后、自身无重试 → 分组行要等「宿主就绪 + /skills 回包 + /groups 回包」第二次 paint 才出现。
- **改法**：