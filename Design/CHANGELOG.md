# 更新日志

当前版本：**0.1.0Released**（2026-12-11）

记录已完成的功能与变更，便于回滚与迭代。倒序排列，最新在上。

回滚基线：仓库当前只有根提交 `82d2a8d`（Python 服务端 + 九页面前端 + AOCI 索引）。2026-12-10 起 Python 端已整体移除，回滚该步可用 `git checkout 82d2a8d -- server data build`。此后的改为未提交状态，回滚时按条目恢复到对应文件/符号即可；`daotu.html` 一律由 `python build.py` 重新生成，禁止手改。

---

## 2026-12-11 · 版本 0.1.0Released：日志放大、击杀记录与 GitHub 发布

- 版本号记录为 `0.1.0Released`：`VERSION` 与日志顶部同步；作为首个公开版本发布到 GitHub（账户 `2oer`），仓库描述「轻度rougue回合制html游戏_道途」，并补充 `README.md`。
- 受击闪烁：时长由 0.25s 延长到 0.45s（伤害数字仍 1s 淡出），前端在 450ms 后移除闪烁类、1000ms 后移除数字。位置：`web/style.css` 的 `.unit.hit-*`、`web/app.js` 的 `playHits`。
- 击杀记录：`_on_death` 在日志中写入击杀者（「X 被 Y 击破」/「X 被 Y 击倒阵亡」），头目死亡时其余敌人溃散也会逐条记录。位置：`standalone/engine.js` 的 `_on_death`。
- 日志界面：击杀/阵亡行新增 `.kill-line` 高亮；日志标题栏新增「放大 ⤢」按钮，用弹窗展示全部日志（`.log-full`，最高 62vh），复用 `logLines` 渲染。位置：`web/index.html` 的日志区、`web/app.js` 的 `logLines`/`showLogModal`、`web/style.css`。
- 验证：`node --check` 全过；`dt_batch`/`dt_batch3`/`dt_medic`/`dt_run` 回归全 PASS；浏览器实测击杀行高亮、放大弹窗可滚动查看全部日志、受击闪烁 0.45s。
- 回滚：恢复 `_on_death` 原日志文案、移除 `log-zoom`/`logLines`/`showLogModal` 与 `.kill-line`/`.log-full` 样式、闪烁时长改回 0.25s，最后重新构建。

---

## 2026-12-11 · 版本 0.02alpha：技能坞收起与受击动画

- 版本号记录为 `0.02alpha`：`VERSION` 与日志顶部同步；把 0.01alpha 之后的阵师/蛊巫/天师/刀客调整、范围 UI、敌人强化、持续效果计时修复等改动一并纳入本次提交。
- 技能坞收起：战斗页技能坞顶部新增「收起技能坞 ▾ / 展开技能坞 ▴」按钮，收起时隐藏角色条与技能列表（`.dock.collapsed`），状态存于 `S.dockCollapsed`，切页/重绘保持。位置：`web/app.js` 的 `renderBattle`、`web/style.css` 的 `.dock-toggle`/`.dock.collapsed`。
- 底部留白：战斗页 `padding-bottom` 由固定值改为 240px；收起时降到 64px，使滚动到底后日志与结算内容不被固定技能坞遮挡。位置：`web/style.css` 的 `.page.battle` 与 `body.dock-collapsed`。
- 伤害记录：`engine` 新增 `hit_seq`/`hit_log`，每次 `deal_damage` 落账 `{id,targetId,amount,element}`，`state()` 以 `hits` 返回最近 30 条（含三才阵逐成员的均摊伤害）。位置：`standalone/engine.js` 的构造函数、`deal_damage`、`state`。
- 受击动画：前端 `playHits` 对比 `hits` 的新 `id`，命中时给单位挂 0.25s 闪烁——友方 `hit-friend` 闪红、敌方按技能属性 `hit-yang` 金 / `hit-yin` 蓝 / `hit-harmony` 棕；同时追加 `-N` 伤害数字，`dmg-fly` 上浮并 1s 淡出，数字按 `dmg-red`/`dmg-yang`/`dmg-yin`/`dmg-harmony` 着色。位置：`web/app.js` 的 `playHits`、`web/style.css` 的 `@keyframes hit-*`/`dmg-fly`。
- 验证：`node --check` 全过；`state.hits` 专项断言通过（友方受击 517、敌方受击 475，字段与 30 条上限合法）；`dt_batch`/`dt_batch3`/`dt_medic`/`dt_run` 全 PASS（种子 20261210 整局至第 11 波失败无异常）；浏览器实测收起到 37px 后滚到底净空 87px 无遮挡、展开还原；敌方受击 `hit-yang`/`hit-harmony` 闪烁 0.25s、数字 `rgb(184,134,11)` 金 / `rgb(138,106,69)` 棕且 1s 淡出，我方受击 `hit-friend` 粉红闪烁与 `rgb(192,57,43)` 红字；产物 246.1 KB。
- 回滚：删除 `engine` 的 `hit_log`/`hits` 与前端 `playHits`/`S.lastHitId`、技能坞按钮与 `S.dockCollapsed`，恢复 `.page.battle` 的 `padding-bottom` 原值并移除 `.dock.collapsed` 与受伤动画样式，最后重新构建。

---



- 阵师：阵基计入混沌分化的 4 座判定；八门齐开只消耗阵盘、不再撤去大阵（倍率按 60%＋每枚阵盘 10%）；设阵基阵盘改为 +2；回春阵恢复已损失生命 50%；迷魂阵追加我方全体 +10% 速度；混沌面板计数包含阵基。
- 三才阵：改为「汇总原始伤害 → 均摊 → 逐人减伤/空城计 → 护盾」；承伤预览显示均摊后的数值并在来源后标「(三才阵)」；顺带修正空城计只检查谋士标记的问题，改为逐成员检查「空城计·减伤」。
- 蛊巫：共生蛊改为 `extra.gongsheng` + 永久 buff，不再进入蛊虫列表或占用 8 只上限，但仍按一只蛊计入 +5% 灵力/+10% 最大生命。
- 天师：符阵改为按实际消耗的符箓点数叠层（如 3 层 + 耗 3 符 = 爆发一次余 1 层）。
- 刀客：磨刀刀芒 +30→+60，快刀 +15→+30；补全 8 个技能描述。武夫描述修正为与数值一致（崩拳/云手/通臂/崩山）。
- 范围 UI：群体/溅射选中后，范围内次要目标弱高亮、主目标强高亮，并用大矩形框住全部范围目标；点次要目标改选主目标、点主目标确认释放；技能坞与敌技范围文案由「总数」改为「半径」（群体1/群体2、溅射2）。
- 敌人：劫主速度 66→99、攻击 +50%、生命 −50%；召唤傀儡均分在劫主上下两侧且血量 +75%；小怪攻击成长系数 5.5%→8%/波。顺带修复玩家回合开始被调用两次导致阵盘双倍获取的问题。
- 持续效果计时：大阵、阵基、药雾、蛊虫、谋划在施放当回合不再扣持续时间，改为记录 `applied`、下一次自身结算时递减。
- 验证：`node --check` 全过；新增 26 条专项断言全过（混沌含阵基、八门仅耗盘、设阵基 +2、回春 50%、迷魂双向加速、三才分摊与空城计、共生蛊 0/8、符阵按点数、刀芒翻倍、劫主数值、小怪成长、傀儡 PPBPP 与血量、阵/药雾当回合不扣时）；旧有 24+12 条断言与种子 20261210 整局推演（第 11 波失败）保持通过；浏览器实测范围主/次高亮与矩形框、群体半径标注、三才阵「−84 ← 厉鬼乙(三才阵)」；产物 242.2 KB。
- 回滚：恢复 `catalog.js` 的阵师/刀客/武夫数值与描述、`professions.js` 的阵师与符阵逻辑、`engine.js` 的三才阵/共生蛊/召唤/重复回合开始、`damage.js` 的蛊加成、`runstate.js` 的劫主与小怪成长、`web/app.js` 与 `web/style.css` 的范围 UI，最后重新构建。

---

## 2026-12-11 · 医者机制重做与药雾状态显示

- 项目规则：`AGENTS.md` 新增「定位代码时先读 `机制实现记录.md` 或使用 AOCI，再改源码」。
- 是药三分毒：回合结束先取悬壶的 **30%** 转化为阴属性法伤均摊全体敌人，再用剩余 **70%** 走团队治疗；移除原先「先治疗后转伤」与容量 40% 上限。位置：`professions._medic_turn_end`。
- 药雾显示：`engine.actor_dict` 将 `extra.yaowu` 合成为「药雾」词条（层数 = stacks、剩余 = turns），前端 `buffChips` 对 `kind="yaowu"` 读取层数，血条下显示 `药雾 [层数]|[剩余]`。
- 济世重做：目标改为**生命百分比最低**的存活友方（化血按血海/生命上限比较），全员 100% 时不治疗；不再消耗全部悬壶，而是先补满目标缺口，溢出治疗 **100%** 转护盾且单次最多 50% 最大生命，未用完的悬壶保留。位置：`professions._jishi_water`。
- 文案：`catalog.js` 的济世、是药三分毒与医者职业机制说明同步更新。
- 验证：`node --check` 通过；12 条专项断言全过（30% 转伤后 70% 治疗并保留 200；药雾词条层数/剩余正确；济世按 40% 优先于 60% 的绝对高血量角色；全员满血保留 900 且不转盾；5000 悬壶场景补满 1000 生命、500 护盾、保留 3600；化血 50% 角色血海 1000→1500）；种子 20261210 整局推演至第 11 波无异常；浏览器实测医者血条下出现「药雾 [2]|[2]」并在下回合变为「[2]|[1]」；产物 237.1 KB。
- 回滚：恢复 `_medic_turn_end` 的原顺序与 40% 转换、`_jishi_water` 原「全部消耗 + 25% 溢出」实现、删除 `actor_dict` 的药雾词条与 `buffChips` 的 `yaowu` 分支，最后重新构建。

---

## 2026-12-11 · 职业数值调整与战斗交互改版

- 天师：五雷正法触发后改为逐道记录「五雷正法：天雷劈下对 A、B 造成了 169／127 点伤害（阳克调和 ×0.75）」，由 `engine.thunder_strike` 结算并输出全部命中目标、伤害与克制；`professions` 的五雷循环改为调用该方法。
- 武夫：太极拳改名「太极生两仪」，攻击/被攻击每次获得 4 拳罡；蓄势改为获得 10 拳罡、下一次行动伤害 +30% 且速度 −25%、时间系数 1.5；云手 +4 拳罡；崩拳 +6 拳罡；穿心消耗降为 2 拳罡；通臂拳消耗降为 4 拳罡。蓄势不再使用 `time_down`，改为 `extra.xushi` 标记：下一次行动结算时加伤，并在该行动的时间计算中降速。
- 拳开经脉：验证「拳罡消耗 −50%」对通臂拳、穿心、崩山、抱元守一全部生效（实测 2/1/4/10）。
- 医者：药雾每层每回合的悬壶获取由固定 150 改为医者 20% 最大生命（`professions._medic_turn_end`）。
- 阵师：混沌分化门槛 6 → 4 座；设阵基重复布置叠加 3 回合、上限 12 回合；天地为阵基取消大阵时长 +3，改为每回合阵盘获取 +100%（`on_turn_start` 翻倍）。
- 技能坞：新增特殊机制标识——`engine.special_ready` 输出 `specialReady`，前端在技能名下加浅绿色下划线（剑仙耗气/剑痕、叠浪、拳意、藏刀/磨刀、五雷/符阵、八门、布局等）。
- 释放流程：改为两段式确认。需选目标的技能先选中、点单位仅高亮（半透明描边），再次点同一单位或技能才释放；自身/全体技能两次点击技能确认；重复点技能不再取消，取消只能用红底 ✕。
- 战斗列表：移除敌我按血量自动排序，固定按原始槽位显示，避免范围技能目标位置变化。
- 验证：`node --check` 通过；24 条专项断言全过（五雷日志格式、太极 +4、各技能数值、蓄势时间/伤害/降速、拳开半耗、药雾 20%、混沌 4 座、阵基叠加上限 12、天地翻倍且大阵不加时、特殊标识）；种子 20261210 整局推演至第 11 波无异常；浏览器实测两段式选择（未选目标不释放、再次点击确认）、✕ 取消、浅绿下划线随剑气变化、备战/战斗敌我顺序一致；产物 236.3 KB。
- 回滚：还原 `catalog.js` 的六项技能/被动数值与描述、`engine` 的 `thunder_strike`/`xushi`/`special_ready`/混沌阈值、`professions` 的太极 +4/药雾/阵师三改、前端 `pickSkill`/`pickTarget`/下划线样式与排序移除，最后重新构建。

---

## 2026-12-11 · 版本 0.01alpha 首次提交

- 版本号记录为 `0.01alpha`：新增根目录 `VERSION` 文件，本日志顶部同步标注当前版本。
- 本次提交内容：纯 JS 单文件版本（`standalone/` + `web/` + `build.py` + `daotu.html`）、删除 Python 后端与旧快照数据、界面预览与战斗 UI 重做、阵师「设阵基」、机制核查与 7 项修复、技能坞动态消耗/医者预览、承伤提示等全部改动；同时纳入 AOCI 索引与基线的更新。
- 仓库整理：新增 `.gitignore`，排除运行时诊断目录 `EXTRA/` 与含临时 token 的 `.markdown-collab/`；`.markdown-collab/.mcp-server.json` 不再纳入版本管理（本地文件保留）。

---

## 2026-12-11 · 承伤提示去掉「预计」并将闪烁改为 1 秒

- 承伤提示文案改为「−N ← 敌人名（可多个）」，不再显示「预计」；数字红色、来源灰色。位置：`web/app.js` 的 `unitNode`。
- 闪烁频率由 2.8 秒改为 1 秒（`incoming-blink`，透明度 100% → 45% → 100%）。位置：`web/style.css` 的 `.incoming`。
- 验证：`node --check` 通过；构建产物中承伤模板已无「预计」、样式为 `animation: incoming-blink 1s ease-in-out infinite`；产物 232.6 KB。
- 回滚：文案恢复「预计 −N ← 来源」、动画改回 2.8 秒即可。

---

## 2026-12-11 · 承伤提示恢复来源并保留闪烁

- 回滚承伤提示的简化：恢复「预计 −N ← 敌人名（可多个）」的完整文案，来源仍为灰色、数字为红色；保留 2.8 秒低频闪烁 `incoming-blink`。位置：`web/app.js` 的 `unitNode`、`web/style.css` 的 `.incoming`。
- 验证：浏览器实测剑仙卡片显示「预计 −676 ← 厉鬼甲、厉鬼乙」，`animation: incoming-blink 2.8s infinite` 仍在运行（24 帧 opacity 连续变化），数字 `rgb(181,86,63)`、来源 `rgb(141,133,122)`；产物 232.6 KB。
- 回滚：再次改为仅显示 `−N` 或删除来源 `span` 即可，闪烁样式可独立保留。

---

## 2026-12-11 · 剑仙技能消耗按当前剑气实时显示

- 新增 `engine.cost_label`：按当前剑气为剑仙技能生成动态文案——御剑「得 剑气200／耗 剑气500」、飞仙与玄阴「耗 剑气100／剑气<100」、剑阵「耗 剑气N（≤500）／剑气不足」、天剑「耗 剑气150／剑气≤400」、剑开天门「耗 剑气N（全部）」；`make_pending` 把它作为 `costLabel` 输出。
- 技能坞消耗位按「耗 → costLabel → 得 → actionLabel → 无消耗」回退；以「得」开头的动态文案沿用绿色 `gain` 样式。两仪剑、飞剑仍按固定获得显示「得 剑气150／300」。位置：`standalone/engine.js`、`web/app.js`。
- 验证：接口断言在剑气 900／600／350 三档下，御剑、飞仙、玄阴、剑阵、天剑、剑开天门、两仪剑、飞剑的文案均随当前剑气变化；浏览器实测剑气 300→500 时御剑由「得 剑气200」翻为「耗 剑气500」、剑阵 300→500，第 2 波剑气 300→600 时天剑由「剑气≤400」翻为「耗 剑气150」、剑开天门「耗 剑气600」，页面无「无消耗」；产物 232.5 KB。
- 回滚：删除 `cost_label` 与 `costLabel` 输出、技能坞回退链恢复为「耗 → 得 → actionLabel → 无消耗」，最后重新构建。

---

## 2026-12-11 · 技能坞设蛊标签与医者预计数值

- 蛊巫：`engine.make_pending` 对 `special` 以 `attach_` 开头的技能输出 `actionLabel = "设蛊"`；技能坞的消耗位按「消耗 → 获得 → actionLabel → 无消耗」回退，四个附蛊技能不再显示「无消耗」。位置：`standalone/engine.js`、`web/app.js`。
- 医者：新增 `engine.preview_support`，为辅助技能计算预计数值——妙手／悬丝的直接治疗量、药囊的治疗量与预计获得悬壶（含济世 +50% 与容量截断）、仁心的均摊护盾量；技能坞在原本显示伤害的位置显示「治疗 N」「悬壶 +N」「护盾 N」，并分别用绿／棕／蓝区分。位置：`standalone/engine.js`、`web/app.js`、`web/style.css`。
- 验证：接口断言 `妙手 425／悬丝 298／药囊治疗 85＋悬壶 3543／仁心护盾 62`，与 `ceil(灵力×倍率)` 一致；蛊巫四个技能均带 `actionLabel=设蛊`。浏览器实测：蛊巫技能坞显示「设蛊」；真实对局医者显示「治疗 425」「治疗 85 ｜ 悬壶 +2119」「治疗 298」「护盾 31」，颜色分别为绿／棕／蓝；产物 231.5 KB。
- 回滚：删除 `actionLabel` 与技能坞回退分支、移除 `preview_support` 与技能坞 `sup` 渲染及三条颜色样式，最后重新构建。

---

## 2026-12-11 · 蛊虫计数、承伤提示与技能坞文案修正

- 蛊虫计数：`engine.res_view` 的「蛊虫」改为统计**全场非共生蛊**数量，共生蛊不再占用蛊虫位，且与 `attach_gu` 的 8 只上限口径一致；开局只有共生蛊时显示 `0 / 8`。位置：`standalone/engine.js` 的 `res_view`。
- 承伤提示：`incomingMap` 的展示改为只保留数字（如 `−676`），去掉“预计”与可见来源文字，来源移入 `title` 悬浮提示；`web/style.css` 的 `.incoming` 增加 2.8 秒低频闪烁动画 `incoming-blink`。
- 技能坞文案：`renderBattle` 用 `Object.keys` 判断实际消耗与获得，`gain` 为空对象时不再显示孤立的“得”，回落为“无消耗”；绿色 `gain` 样式也只在真正有获得时启用。位置：`web/app.js`。
- 验证：`node --check` 通过；接口断言确认蛊虫计数 `0 → 1 → 2`（共生蛊不计、附着敌人与自身都计入）；浏览器实测蛊虫面板 `0 / 8`、承伤提示仅 `−676` 且 `animation: incoming-blink 2.8s infinite`、蛊巫与剑仙技能坞均显示「无消耗」且无孤立“得”，布局仍正常；产物 229.9 KB。
- 回滚：`res_view` 恢复按自身蛊虫列表计数（含共生蛊）、`incomingMap` 恢复“预计 −N ← 来源”文案并删除闪烁样式、`costTxt` 恢复 `s.gain` 直判，最后重新构建。

---

## 2026-12-11 · 机制核查问题修复（7 项）与数值口径裁定

- 口径：确定「代码 + `standalone/catalog.js` 为唯一事实来源」，`Design/thought.md` 顶部加注说明 6.x 部分技能名与数值已被迭代取代，保留为历史设计；裁决结果写入 `Design/todo.md`。
- 修复 1｜蓄势：`special: "xushi"` 施放后获得「蓄势」状态（`time_down 0.2`，1 回合），只作用于此后施放的技能、不回溯本次行动，用后移除。位置：`standalone/engine.js` 的 `_resolve`、`_finish_player_turn`；详情文案 `buff_desc` 增加 `time_down`。
- 修复 2｜化血：波次结束按当前血海 1:1 折算队伍生命（上限最大生命、溢出丢弃），解决下一波开局血海只剩 1 的问题。位置：`standalone/runstate.js` 的 `_after_victory`。
- 修复 3｜孙子兵法：`sync_plots` 只统计被动为 `sunzi` 的谋士所布谋划，其他谋士不再附带「每谋划 +10% 易伤」。位置：`standalone/engine.js`。
- 修复 4｜空城计：改为持续 3 回合的标记；谋士回合结束为没有护盾的存活成员附加 1 回合 25% 减伤（`空城计·减伤`），不再无条件全队减伤。位置：`standalone/professions.js` 的 `_plot_skill`、`on_turn_end`、`_kongcheng_tick`。
- 修复 5｜未雨绸缪：技能描述与 `PLOT_DESC` 由 2 回合统一为 3 回合，与代码 `{weiyu: 3}` 一致。位置：`standalone/catalog.js`。
- 修复 6｜八门齐开预览：`make_pending` 的阵盘数量改读 `actor.resources`，技能坞不再恒显示 0。位置：`standalone/engine.js`。
- 修复 7｜蛊虫上限：`attach_gu` 在场上非共生蛊达到 8 只时拒绝附着并写日志。
- 文档：`Design/todo.md` 改为「数值口径裁决 + 待修复清单 + 后续候选」，本次 7 项全部勾选；`机制实现记录.md` 同步更新对应技能状态、蛊虫上限与修复记录章节。
- 验证：`node --check` 通过；专项断言全过（蓄势本次 7.0 / 下次 5.0、化血 1234→生命 1234、`guidao` 无易伤而 `sunzi` +10%/谋划、空城计只给无盾成员、未雨绸缪文案 3 回合、八门预览 5 盘 + 1 阵、蛊虫 9 次附着实际 8 只）；种子 20261210 整局自动推演至第 11 波无异常；产物 229.5 KB。
- 回滚：逐项还原上述函数与文案（`xushi` 状态与 `_finish_player_turn` 顺序、化血折算、`sync_plots` 过滤、空城计分支与 `_kongcheng_tick`、未雨绸缪回合数、八门 `actor.resources`、蛊虫上限校验），并重新构建 `daotu.html`。

---

## 2026-12-11 · 新增机制实现记录文档

- 文档：新建根目录 `机制实现记录.md`，按九个职业逐条核对全部主动技能与被动，记录设计要点、实现状态（已实现／部分实现／未实现／已移除）与 `文件#行` 级代码位置；无特殊机制的技能同样列出。
- 核查结论：发现「蓄势」时间系数 −0.2 未实现；化血在波次之间未把血海转回生命；孙子兵法易伤未按被动限定；空城计为简化实现；未雨绸缪文案写 2 回合但代码为 3 回合；八门齐开技能坞预览阵盘数恒为 0；蛊虫上限仅展示未限制数量；`thought.md` 6.x 仍保留旧技能名与旧数值。
- 验证：逐项对照 `standalone/catalog.js`、`engine.js`、`professions.js`、`damage.js`、`runstate.js` 的实际分支与行号；文档内所有行号取自当前工作区。
- 回滚：删除 `机制实现记录.md` 即可，未改动任何游戏代码。

---

## 2026-12-11 · 时间轴归位敌方区域与蛊虫/陷阱面板

- 布局：按方案 2，把 `#timeline` 从整页右列移入敌方行（`web/index.html` 新增 `.foes-row` 包裹 `#foes` 与 `#timeline`），日志与我方 2×2 恢复整页宽度；`web/style.css` 删除 `.battle-wrap/.battle-main`，时间轴改为行内 `flex: 0 0 76px`，仅挤压敌方血条。`web/app.js` 无需改动。
- 面板：`loadoutPanelHtml` 标题改为「蛊虫」「陷阱」，右侧改为对应资源的「当前 / 上限」（蛊虫 1/8、计谋 10/20），去掉职业名；条目文案不再复用技能描述，改由 `catalog.GU_DESC`（蛊虫实际结算效果与 5 回合持续时间）与 `catalog.PLOT_DESC`（三种陷阱的触发效果与消散规则）提供，`engine.gu_panel/plot_panel` 一并返回 `res`。
- 验证：`node --check` 通过；接口断言确认蛊虫/计谋资源与效果文案取自新字典；浏览器实测时间轴位于敌方行右侧（宽 76px），日志与我方 2×2 均为 448px 整宽、无横向溢出，面板显示「蛊虫 1 / 8」「陷阱 10 / 20」与效果说明；产物 227.2 KB。
- 回滚：`index.html` 恢复 `.battle-wrap` 两列结构、`style.css` 恢复 `.battle-main` 与整页右列、`app.js` 恢复面板职业名与技能描述、移除 `GU_DESC/PLOT_DESC`，最后重新构建。

---

## 2026-12-11 · 设阵基、状态聚合、职业面板与纵向时间轴

- 阵师：删除 `zhen_buzhen`（布阵）技能与 `buzhen` 分支；`zhen_zhenji` 改名「设阵基」，无消耗、获得 3 阵盘并立起阵基 3 回合。阵基在守时其余大阵不衰减，重复布置刷新持续时间；阵基消失后大阵恢复衰减。阵基不再是可叠 3 重的常驻增益，`zhenji_stacks` 及由它带来的阵盘产出与时长加成全部移除；每回合阵盘自生固定为 1（聚灵阵在守 +1）。代码：`standalone/catalog.js`、`standalone/professions.js`（`on_turn_start`、`_array_turns`、`_array_skill`、`_array_tick`）、`standalone/engine.js`（`zhen_state`）。
- 血条下状态：`web/app.js` 新增 `buffChips`，把增伤/气血/灵力/易伤/加速/减速按数值合并为词条；其余效果保留专名并附 `[层数]|[剩余]`（常驻显示 ∞）。旧实现误读 `v.name`（实际字段为 `source`），一并修正。所有单位的 `vulnerable` 统一按易伤求和。
- 职业面板：阵盘面板改为列出已激活大阵的名称、剩余回合与作用描述，并单独显示阵基剩余回合；蛊巫「携带蛊虫」、谋士「携带陷阱」使用同款面板，只列携带种类与效果，宿主身上的标识仍由血条下词条显示。数据来自 `engine.gu_panel/plot_panel` 与扩展后的 `zhen_state`。
- 时间轴：行动时间公式改为 `time_cost × 1000 / speed`（`engine.js` 的 `TIME_SCALE`、`turn_gap`），击杀/召唤/昏迷的补时同步换算；`timeline()` 输出取整。时间轴由顶部横排改为页面右侧纵向 sticky 列表，主战场变窄，敌方血条随之缩短。`web/index.html` 增加 `.battle-wrap/.battle-main`，`web/style.css` 重写 `.timeline/.tl-item`。
- 技能坞：选中技能时施法者行右侧出现红底「✕」取消按钮（`#dock-cancel`），点击清空选择；点击另一个技能仍可直接切换。施法者行去掉重复职业名（原来显示「剑仙 · 剑仙」）。
- 详细弹窗：每个单位名字后新增「详细」按钮，弹窗显示姓名/职业或模板、当前数值（生命、护盾、气血、灵力、速度、减伤、资源）、职业基础机制或敌方模板与性格、携带技能详细描述、全部状态及持续时间。数据由 `engine.detail_view` 提供，敌方技能描述由 `enemy_skill_desc` 生成。
- 附带修复：`pickSkill` 对 `self/ally_all/ally_group` 技能调用 `submitAction` 时未传技能 id，导致自施法技能点击无反应（旧「阵基」「蓄势」同样受影响）；`submitAction` 增加 `skillIdOverride`。
- 文案：九个职业的机制说明移入 `catalog.PROFESSIONS[*].mechanic`，经 `/api/catalog` 下发，前端删除重复的 `PROFESSION_MECHANICS`；新增 `TEMPLATE_DESC`、`PERSONALITY_DESC` 供敌方详情使用。
- 验证：`node --check` 通过；专项断言全过（布阵已移除、设阵基给 3 阵盘且无消耗、阵基 3 回合内大阵不衰减、阵基消散后恢复衰减、重布刷新、面板含描述、蛊巫/谋士面板、敌我详情、时间轴全整数且玩家先手）；种子 20261210 整局自动推演至第 11 波无异常；浏览器实测右侧纵向整数时间轴、详细弹窗内容、三块职业面板、红底取消按钮、阵盘 2→5 与「阵基」行；产物 226.1 KB。
- 回滚：恢复 `zhen_buzhen` 定义与 `buzhen` 分支、`zhen_zhenji` 旧描述与 `zhenji_stacks` 逻辑；前端恢复旧 `unitNode` 词条、删除 `buffChips`/`showUnitDetail`/`loadoutPanelHtml` 与面板注入；索引与时间轴恢复横排并撤回 `TIME_SCALE`，最后重新构建。

---

## 2026-12-10 · 战斗界面梳理、玩家先手与拍卖扩量

- 先手：`standalone/engine.js` 构造函数把敌方初始 `next_time` 设为 `0.001`（我方 `0.0`），开场前 4 次行动固定属于我方；后续仍按「时间 → 速度 → 槽位」排轴，不改变长线节奏。
- 资源显示：`engine.js` 新增 `res_view`，随 `actor_dict` 输出 `res = { name, value, cap, overflow, convert }`。上限改用 `professions.cap_of`（武夫 20／天师 10／刀客 100／谋士 20／蛊巫 8／阵师 8 或 12／剑气 1000／血海 10000），医者按 `hulu_cap`（全队最大生命 120%），修复此前统一按 1000 计算的百分比错误。剑心溢出剑气进 `overflow`；「是药三分毒」按回合末实际转化公式给出 `convert`；蛊巫按在身蛊虫数显示。
- 战斗 UI（`web/app.js`、`web/style.css`、`web/index.html`）：
  - 我方改为 2×2 网格，卡片缩排；大阵面板只列出阵师携带技能对应的大阵并整体缩小。
  - 队员头部去掉重复的职业名与内部被动 id，改为被动中文全名；备战页同步。
  - 资源条按「现有/上限」绘制，溢出段与即将转化的悬壶段用绿色，并附「溢 N」「N 将转伤」文字；上限刻度线在超出时显示。
  - 新增 `incomingMap`：汇总敌人攻击意图（含 `all`/`group`/`secondTargetId`），在我方卡片显示「预计 −N ← 来源」，数值按减伤与护盾折算。
  - 技能坞施法者一行显示当前资源（含溢出/转化）。
  - 战斗日志移到敌方与我方之间；`_resolve` 增加「施放技能/获得资源」日志，蛊虫附身、噬心蛊与养血蛊结算也写入日志。
- 敌人命名：`standalone/runstate.js` 新增 `disambiguate`，波次生成与头目部下的同名敌人追加甲/乙/丙…；`engine.summon_puppets` 的傀儡同样按序命名。
- 拍卖会：`runstate.open_auction` 由 4+4 扩为 8 灵丹 + 8 法器，价格与属性仍按种子随机；`renderAuction` 按「灵丹／法器」两组、各两列紧凑网格渲染。
- 验证：`node --check` 通过；专项断言全过（开局 4 次行动均为玩家、各职业资源上限、剑心溢出字段、医者转化量、40 个种子的敌人名唯一且出现甲乙后缀、阵师携带大阵清单、拍卖 8+8 且 id 唯一、日志含「施放」）；种子 20261210 整局自动推演至第 11 波失败，无异常，途经第 5/10 波拍卖会；浏览器实测战斗页 2×2、资源条、承伤提示、日志位置、阵盘过滤，拍卖页两组各 8 件两列，技能坞显示「剑气 300/1000」。产物 215.8 KB。
- 回滚：`engine.js` 构造函数 `next_time` 恢复 `0.0` 并删除 `res_view`/`res`、`_resolve` 日志、`attach_gu` 日志、傀儡后缀与 `zhen.allowed`；`runstate.js` 删除 `disambiguate` 调用与 `NAME_SUFFIX`、拍卖循环恢复 4 次；前端删除 `resBarHtml`/`incomingMap`、恢复旧 `unitNode`/`zhenPanelHtml`/`renderAuction`，`index.html` 把日志 `details` 移回 `.battle-cols` 之后，样式回退对应规则，最后重新构建。

---

## 2026-12-10 · 精简为纯 JS 并新增界面预览

- 精简：删除 `server/`（Python 后端全部模块与 `__pycache__`）、`data/snapshots.json`、`build/_current.html`。快照本就存 localStorage，删除后不影响游戏；`build.py` 只依赖 `web/` 与 `standalone/`，构建链路不变。
- 注释：`standalone/*.js` 文件头的「对应 server/xxx.py」双端说明改为单端职责描述，避免误导。
- 文档：`Design/code-design.md` 由 Python 架构文档改写为当前 JS 架构（目录、数据流、约定）；`Design/todo.md` 去掉双端同步项。
- 界面预览：标题页新增「界面预览（调试）」按钮。点击后用真实本地接口起一局示例数据（组队→配置→备战→战斗），底部出现十个页面的切换条（标题/组队/技能/备战/战斗/结算/路线/拍卖/快照/选档），路线与拍卖会使用示例商品；「退出」回到标题。样式集中在 `web/style.css` 的 `.ui-preview-bar`。
- 代码位置：`web/index.html`（预览按钮与切换条容器）、`web/app.js`（`openUiPreview`、`buildUiPreviewData`、`buildPreviewBar`、`showUiPage`、`renderPreviewSaves`）、`web/style.css`、`build.py` 不变。
- 验证：`node --check` 通过；四职业机制与济世/大阵专项断言保持通过；浏览器实测十页均可渲染、战斗页有双方单位与技能按钮、拍卖页有商品列表、退出后回到标题且无控制台报错；产物 208.4 KB。
- 回滚：`git checkout 82d2a8d -- server data build` 可恢复 Python 端；预览功能删除三处 `btn-preview`/`ui-preview-bar` 相关代码与样式即可，不影响游戏流程。

---

## 2026-12-10 · 技能详情、范围中文与济世重作

- UI：`web/app.js` 的 `scopeLabel` 增加 `single→单体`、`splash→溅射X`、`group/all→群体X/全体` 等映射，职业详情、技能配置和战斗按钮统一使用；职业详情新增「职业基础机制」说明区。`web/style.css` 增加机制说明样式。
- 大阵：同名大阵不可叠加、重布刷新持续时间的既有实现保持不变，新增双端专项验证；阵师基础机制说明已展示该规则。
- 济世：被动描述和逻辑由「悬壶获取 +25%」重作为「所有悬壶获取 +50%；回合末消耗全部悬壶，集中治疗当前有效生命最低的存活角色，溢出 25% 转为该角色护盾」。
  - 获取加成统一放在 `engine.gain_res`，技能与药雾都生效，移除 `_medic_skill` 内旧 25% 加成，避免漏算或重复乘算。
  - `_medic_turn_end` 仅对济世分支调用 `_jishi_water`；是药三分毒仍走原 `_water_fill`，没有改动常规医者算法。
  - 化血角色按血海作为有效生命，保留友方恢复 50%（2 悬壶恢复 1 血海），最高补至最大生命；溢出护盾给同一目标。
  - 同步修改 `standalone/catalog.js` / `server/catalog.py` 的济世描述与 `Design/mechanics-proposal.md`，并重建 `daotu.html`（202.7 KB）。
- 验证：双端专项一致：普通获取 100→150，妙手基础获取 465→698；400/1000 与 500/5000 两名队友中只治疗当前生命 400 的角色，补 600 后溢出 400 转 100 护盾，另一角色不变；满血时仍清空悬壶并转盾；化血目标 4000 悬壶恢复 1800 血海、溢出 400 转 100 护盾。重复聚灵阵保持 1 座、1 层全队 buff，持续时间由 1 刷新至 3。
- 回归：种子 13579 的医者（济世）/血御（化血）/阵师/谋士阵容连续 9 波双端逐字段一致；四职业基础机制专项保持通过；真实浏览器确认天剑为「单体」、两仪剑为「溅射1」及职业机制/济世说明可见；HTML 内联模块与源码 0 差异。
- 回滚：恢复旧 `scopeLabel` 与详情模板可回退 UI；移除 `gain_res` 的济世分支、恢复 `_medic_skill` 的 1.25 倍并让 `_medic_turn_end` 统一调用 `_water_fill` 可恢复旧医者，最后重新构建。

## 2026-12-10 · 符阵与剑过留痕数值调整

- 内容：按最新要求调整两个机制：
  - 天师「符阵」：五层爆发由全体 200% 阳属性法伤降为 **100%**。
  - 剑仙「剑过留痕」：由 30% 灵力无属性直接伤害、持续 3 回合，改为 **60% 灵力调和属性法伤、持续 2 回合**。
  - 剑痕在每次目标行动开始时按施加者当前灵力重新计算，走标准减伤、易伤、增伤与调和属性克制管线，不再保存固定伤害值。
- 代码位置：`standalone/engine.js` / `server/engine.py` 的 `begin_turn` 与 `_resolve`；`standalone/professions.js` / `server/professions.py` 的 `_fulu_spent`；同步更新 `Design/mechanics-proposal.md` 并重建 `daotu.html`。
- 验证：双端专项结果一致：900 灵力对调和木桩的剑痕伤害为 540×2，第三、第四次行动均为 0；符阵对两名调和木桩各造成 675（阳对调和 ×0.75），随后清零。种子 24680 的四职业完整对局逐字段一致，HTML 内联模块与源码 0 差异。
- 回滚：符阵倍率恢复 2.0；剑痕状态恢复固定值 30% 灵力、3 回合及无属性直接伤害后重新构建。

## 2026-12-10 · 四职业资源基础机制落地

- 内容：按用户给定规则替换原先的剑势/罡劲/刀势/雷印构思，并在 JS、Python 双端实现：
  1. 剑仙「剑过留痕」：施放前剑气 ≥500 且实际耗剑气时，命中敌人获得 DOT；每回合造成施加者 30% 灵力的无属性直接伤害，持续 3 个目标回合，重复施加刷新。高剑气御剑也纳入耗气判定。
  2. 刀客「藏刀」：连续三个自身回合未耗刀芒后获得；下次耗刀芒技能返还全部实际消耗（含大开大合追加部分），随后移除；中途耗芒重新计数。
  3. 武夫「拳意」：每次耗拳罡叠 1 层，每层 +20% 伤害，上限 3 层且层间加算；当前技能立即受益，回合结束仍未耗罡则清空；技能预览包含本次将新增的一层。
  4. 天师「符阵」：每次耗符行为叠 1 层（不按符箓点数），金光咒自动耗符也计入；第 5 层对全体敌人造成 200% 阳属性法伤后清零。
- 代码位置：
  - `standalone/engine.js` / `server/engine.py`：`begin_turn`（DOT）、`_pay_costs`（拳意与耗芒标记）、`_resolve`（剑过留痕与御剑耗气记录）、`preview_skill`（拳意预览）
  - `standalone/professions.js` / `server/professions.py`：`on_turn_start` / `on_turn_end`（藏刀计数、拳意清理、金光咒耗符）、`on_skill`（藏刀返还、符阵叠层）、`_fulu_spent`（符阵爆发）
  - `standalone/damage.js` / `server/damage.py`：`damage_of` 新增仅用于预览加成的 `out_extra` 参数，默认 0，不改变既有调用
  - `Design/mechanics-proposal.md`：第二部分改为上述实际机制与数值
  - `daotu.html`：`python build.py` 重建，199.2 KB
- 验证：
  - 四机制专项断言双端一致：剑气 499 不触发、500 触发；DOT 为 270×3，第四回合不再伤害；拳意层数 1/2/3/3，实际与预览伤害均为 972/1134/1296/1296，断档后清空；藏刀第三回合获得，普通耗芒与大开大合 30 点耗芒均全额返还；符阵第 5 层对两名调和木桩各造成 1350，随后清零，金光咒耗符后符阵为 1 层。
  - 种子 24680，剑仙/武夫/刀客/天师使用可循环耗资源的技能组，双端从第 1 波连续推进至第 2 波失败，整段状态、奖励与日志逐字段一致。
  - 既有五项机制回归通过；`cmp2.py` 检查 HTML 与 `standalone/`、`web/app.js` 内联模块 0 差异；JS/Python 语法检查通过。
- 回滚：成对还原上述 engine/professions 钩子，移除 `damage_of` 的 `out_extra` 及预览传参，再运行 `python build.py`；四项机制共享资源消耗标记，不能只删显示 buff 而保留结算钩子。

## 2026-12-10 · 内部名与新技能名对齐（id / special 重命名）

- 内容：让内部标识与新显示名一致，共 13 个技能 id、7 个 special：
  - `sword_gengjin→sword_feixian`、`sword_kanshui→sword_xuanyin`、`sword_xiaoqian→sword_jianzhen`、`sword_renjian→sword_jiankaitianmen`
  - `wu_tougu→wu_chuanxin`、`wu_baoyuan→wu_baoyuanshouyi`、`dao_liezhen→dao_xianzhen`
  - `tian_shenxiao→tian_zhangxinlei`、`tian_xuantan→tian_qifu`、`tian_doutian→tian_wuleihongding`、`tian_jiutian→tian_leichi`
  - `yi_zhen→yi_feizhen`、`yi_baicao→yi_changbaicao`
  - special：`gengjin→feixian`、`kanshui→xuanyin`、`xiaoqian→jianzhen`、`renjian→jiankaitianmen`、`jingmai→chuanxin`、`baoyuan→baoyuanshouyi`、`yi_zhen→yi_feizhen`
- 同步位置：`standalone/catalog.js`、`standalone/engine.js`（`damage_specials`、`rates_for`、`amp_for`、`_pay_costs`、`_preview_spent`）、`standalone/professions.js`、`server/catalog.py`、`server/engine.py`、`server/professions.py`
- 数据迁移：`data/snapshots.json` 中 48 处旧 id 已替换为新 id，校验 4 个快照的技能全部存在于新目录。
- 注意：浏览器 localStorage 里的旧快照仍可能含旧 id，读取会提示「技能不属于该角色」，清空存档即可。
- 回滚：按上表反向替换；同时把快照文件改回旧 id。

## 2026-12-10 · Python 全量对齐 HTML 逻辑

- 内容：以 `daotu.html` 内联 JS 为准，覆盖 `server/`：
  - 引擎：新增 `turn_order`、`_plot_marked` 回合边界、`state.zhen`/`waveLabel`、`has_array`、`add_array` 返回是否新建；`coeff_override` 改为 ≥6 座触发；移除逐人回春阵结算
  - 伤害：移花接木仅在转移目标生命更高时生效并记日志；空城计对无护盾成员减伤 25%
  - 敌方攻击：拆分为 `_enemy_attack` + `_enemy_attack_tail`，接入调虎离山 / 离间计 / 未雨绸缪 / 诡道也
  - 阵师：阵盘自生、阵基 3 重、大阵上限 8、布阵 +4（聚灵在守 +2）、八门齐开按阵盘+大阵结算、回春阵统一治疗
  - 谋士：谋划陷阱、空城计、移花接木、暗度陈仓、纸上谈兵、孙子兵法预判、谋划到期消散
  - 修复：JS 端八门齐开误读 `actor.res`（不存在）导致不消耗阵盘，改为 `actor.resources`
- 验证：同种子对局，`阵师/医者/谋士/剑仙` 8 波、`武夫/医者/蛊巫/天师` 10 波、`阵师/医者/谋士/剑仙` 3 波，两端逐条战斗日志一致；五项机制专项用例两端逐字段一致。
- 回滚：还原上述函数；`server/` 之前为旧版阵师/谋士实现，需从 `82d2a8d` 取回 `server/engine.py`、`server/professions.py`。

## 2026-12-10 · 基础机制构思（资源核心循环）

- 内容：在 `Design/mechanics-proposal.md` 增加第二部分，参照血御（生命即资源）与医者（团队水位），为其余职业设计基础机制：
  - 剑仙「剑势」：剑气 ≥700 进入剑势，耗气技能 +15% 且首次耗气追加剑鸣；剑势期间回气 −25%
  - 武夫「罡劲」：消耗拳罡后叠层，下次技能追加一段；空回合清空
  - 刀客「刀势」：首次获刀芒叠层，层数提升刀芒伤害，高层的消耗返还刀芒
  - 天师「雷印」：阳属性技能叠印，耗符后引爆追加法伤
  - 蛊巫/阵师/谋士：已有蛊虫/阵盘/谋划基础系统，只做小补强
- 状态：仅为构思，未实现；附对照表与实施顺序。

## 2026-12-10 · 机制扩展构思

- 内容：新增 `Design/mechanics-proposal.md`，为九个职业与系统层各提出 2–3 条新机制（破蓄力奖励、属性连携、磨刀满层溅射、符箓雷劫、阵基三重共鸣等），标注策略价值、实现挂点与 P0/P1/P2 优先级。
- 状态：仅为构思，未实现，不影响当前对局逻辑。

---

## 2026-12-10 · 补充天师 / 血御技能描述

- 内容：为天师 8 个技能、血御 7 个技能补齐描述，人数按 `scope_n` 换算（group n=1 → 3 名，n=2 → 5 名），溅射标注相邻 75%。
- 涉及文件：
  - `standalone/catalog.js`：`tian_*`、`xue_*` 各项的 `desc` 字段
  - `server/catalog.py`：由 JS 重新生成，描述逐项一致
  - `daotu.html`：`python build.py` 重新生成（195.0 KB）
- 验证：Python 侧与 JS 数据逐条比对，`desc` 差异 0；产物与源码模块零差异。
- 回滚：删除上述 15 个技能的 `desc` 字段后重新生成两端。

## 2026-12-10 · 五项职业技能机制

- 内容：
  1. 武夫·叠浪：上一次行动消耗拳罡 → 本次叠浪追加 1 次行动（额外行动内禁用叠浪）。
  2. 刀客·磨刀：每次叠 1 层（上限 2），下一次消耗刀芒的技能 +35%/层，消耗后清零。
  3. 刀客·快刀：下一回合监视，该回合未消耗刀芒则 +25% 速度 1 回合。
  4. 刀客·陷阵：按已损失生命线性增伤，封顶 +50%。
  5. 谋士·布局：基础 8 计谋 + 每个带攻击意图敌人 +2。
- 附带修复：布局的 8 点基础计谋在 JS 端被 professions 与 engine 重复发放（实际 +16），改为只由 engine 的 `skill.gain` 发放。
- 涉及文件（JS 为权威，Python 同步）：
  - `standalone/engine.js`：`_die_extra`、`begin_turn` 的 `prev_spent_quangan`、`submit` 额外行动分支、`amp_for` 的磨刀/陷阵、`_pay_costs` 的消耗标记、`_resolve` 的清零与触发
  - `standalone/professions.js`：快刀 pending/active 生命周期、磨刀叠层、布局按敌数
  - `server/engine.py` / `server/professions.py`：同逻辑移植
  - 删除两端已不用的 `_has_attack_intent`
- 验证：`mech_js.cjs` 与 `mech_py.py` 同一组用例，两端结果逐字段一致（叠浪 extra/1、磨刀 1080→1459→1836、快刀 true/false、陷阵 304→456、布局 14）。
- 回滚：还原上述函数改动；注意 `engine.submit` 的叠浪分支与 `professions` 的快刀分支需成对移除，避免残留状态字段。

## 2026-12-10 · catalog 命名、数值与双端同步

- 内容：技能显示名调整（飞仙、玄阴、剑阵、剑开天门、崩山、穿心、抱元守一、陷阵、掌心雷、起符、五雷轰顶、雷池、飞针、尝百草、蛊: 前缀、长生息等），部分倍率与消耗调整；阵师技能表改为含布阵并重排。
- 关键约定：只改显示名，`id` 与 `special` 保持原值，存档与内部判定不受影响。
- 涉及文件：
  - `standalone/catalog.js`（权威）
  - `server/catalog.py`：按 JS 重新生成
  - `server/api.py`：删除「阵师目录重复追加布阵」（布阵已入职业技能表）
  - `daotu.html`：重新生成
- 验证：Python catalog 与 JS 数据逐项比对一致；同种子对战日志一致。

## 2026-12-10 · 前端战斗界面重做 + 阵师/谋士机制

- 内容：行动条、双方阵型、生命/护盾叠层、状态词条、阵盘面板、技能坞与日志高亮；阵师阵盘自生、阵基 3 重、八门齐开按阵盘+大阵结算、混沌 6 座触发、回春阵统一结算；谋士谋划改为可触发陷阱并支持预判返还。
- 涉及文件：`web/style.css`、`web/app.js`、`web/index.html`、`standalone/professions.js`、`standalone/engine.js`、`standalone/catalog.js`、`standalone/api.js`。
- 说明：该批机制只在 JS 端实现，Python 侧仍为旧版（见 `Design/todo.md`）。

## 2026-12-10 · 离线单文件产物

- 内容：把 Python 后端完整移植为 `standalone/*.js`，`build.py` 将样式、页面与本地后端内联为 `daotu.html`，手机浏览器直接打开即玩。
- 验证：5 组种子/阵容与最终头目三阶段与 Python 原版日志一致；浏览器实测无控制台报错。
- 回滚：删除 `standalone/`、`build.py`、`daotu.html` 即可回到纯服务端形态；`web/`、`server/` 不受影响。

## 2026-12-10 · 清理已实现的建议注释

- 内容：删除 `standalone/catalog.js` 中已实现的 4 条改动建议注释（叠浪、磨刀、快刀、陷阵）。
- 保留：`//修改了命名,需要更新并统一内部名id类和special类` 未删除，因为 id/special 重命名尚未执行，仅作为后续可选事项。
