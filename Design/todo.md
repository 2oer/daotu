# 道途 · 待办清单

更新：2026-12-11

当前没有未完成的功能开发项；下列问题来自 `机制实现记录.md` 的核查，已全部修复并验证。

## 一、数值与文案矛盾裁决（先解决）

| 争议 | 裁决 | 依据 |
|---|---|---|
| 未雨绸缪持续 2 还是 3 回合 | **3 回合** | `thought.md` 6.9 与 `professions.js` 的 `{weiyu: 3}` 一致；文案按 3 修正 |
| 布局获得 2 还是 8 计谋 | **基础 8 + 每个攻击意图敌人 2** | 最新实现与 CHANGELOG 记录一致 |
| 医者济世 +25% 还是 +50% | **+50%，回合末单救并溢出转盾** | 用户已确认的重做结果 |
| 阵师布阵 / 阵基旧机制 | **布阵删除，设阵基 3 回合** | 用户 2026-12-11 确认的重做 |
| 八门齐开每座 20% 还是 60%+10%×份 | **60% + 10% ×（阵盘+大阵），上限 500%** | 当前实现 |
| `thought.md` 与实现的其余名称/数值差异 | **以 `standalone/catalog.js` 与代码为准**，`thought.md` 顶部已加注，保留为历史设计 | 代码承载了后续所有用户确认的改动 |

裁决后约定：**代码与 `catalog.js` 是唯一事实来源**，`thought.md` 不再作为数值依据；如需调整数值，先改 `catalog.js` 再重建产物。

## 二、待修复清单（来自机制核查）

- [x] **蓄势时间系数 −0.2**：`special: "xushi"` 未挂 `time_down`。修复为施放后获得「蓄势」状态，只作用于下一次技能，且不回溯本次行动。位置：`standalone/engine.js` 的 `_resolve`、`_finish_player_turn`。
- [x] **化血跨波血海转回生命**：波次结束用恒为 1 的 `hp` 覆盖，下一波血海只有 1。修复为按当前血海 1:1 折算生命（上限最大生命，溢出丢弃）。位置：`standalone/runstate.js` 的 `_after_victory`。
- [x] **孙子兵法易伤限定被动**：所有谋士都会附带「每谋划 +10% 易伤」。修复为只统计被动为 `sunzi` 的谋士所布谋划。位置：`standalone/engine.js` 的 `sync_plots`。
- [x] **空城计按设计实现**：原为全队无条件 `reduce 25%` 持续 3 回合。修复为持续标记 + 谋士回合结束给“无护盾”成员附加 1 回合 25% 减伤。位置：`standalone/professions.js` 的 `_plot_skill`、`on_turn_end`、`_kongcheng_tick`。
- [x] **未雨绸缪文案 2 → 3 回合**：`catalog.js` 技能描述与 `PLOT_DESC` 同步为 3 回合。
- [x] **八门齐开预览阵盘数恒为 0**：`make_pending` 读取不存在的 `actor.res`。修复为 `actor.resources`。位置：`standalone/engine.js`。
- [x] **蛊虫上限 8 未生效**：`attach_gu` 未校验数量。修复为场上非共生蛊达到 8 只时拒绝附着并写入日志。位置：`standalone/engine.js`。

## 三、后续候选（未排期）

- `Design/mechanics-proposal.md` 中的 P0 机制：破蓄力奖励、磨刀满层溅射、陷阵背水、符箓雷劫、血刃饮血。
- 浏览器 localStorage 中的旧快照不兼容新 id，需要用户清档；如需兼容可加一层 id 别名映射（暂未做）。
- 若需要 `thought.md` 与实现完全同步，可另开一轮把 6.x 职业章节按 `catalog.js` 重写（当前仅加注，不重写）。

## 四、约束提醒

- 权威产物为 `daotu.html`，由 `python build.py` 从 `standalone/` + `web/` 生成，不要手改 HTML。
- 只有 JS 一份实现，改机制无需再做双端同步；验证以同种子对局与专项断言为准。
- 改技能只改显示名时不要动 id/special；若确需重命名，按 CHANGELOG 的对应条目同步源码与快照。
- 每次机制修复都要在 `Design/CHANGELOG.md` 与根目录 `机制实现记录.md` 留痕。
