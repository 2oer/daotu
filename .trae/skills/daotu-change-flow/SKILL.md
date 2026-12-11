---
name: daotu-change-flow
description: Edit Daotu mechanics or UI, rebuild daotu.html, verify with seeded runs, then log the change. Use when asked to change skills, mechanics, balance, or interface in this repo. Do not use for unrelated projects.
---

# 道途改动流程

本项目只有一份 JavaScript 实现，唯一交付物是离线单文件 `daotu.html`。

## 顺序

1. 改源码：
   - 技能、被动数值与描述 → `standalone/catalog.js`
   - 战斗结算 → `standalone/engine.js`，职业机制 → `standalone/professions.js`，数值管线 → `standalone/damage.js`
   - 界面渲染 → `web/app.js`，样式 → `web/style.css`，页面骨架 → `web/index.html`
2. 语法检查：`node --check web/app.js` 与对应 `standalone/*.js`。
3. 构建：`python build.py` 生成 `daotu.html`。产物禁止手改。
4. 验证：
   - 机制断言：在 `%TEMP%` 写一次性 node 脚本，按 `build.py` 的 BACKEND 顺序加载 `standalone/` 模块，构造 Actor 与 Engine 断言数值。
   - 整局回归：同种子跑完整 `DT.Run`，比对波次、奖励与关键日志。
   - 界面：`python -m http.server` 后打开 `daotu.html`，标题页「界面预览（调试）」可快速切换十个界面。
5. 在 `Design/CHANGELOG.md` 顶部新增条目：改动目的、代码位置（文件与函数名）、验证结果、回滚方式。
6. 若有新的未完成项，更新 `Design/todo.md`。
7. 仓库内容变更后调用 AOCI `aoci_maintain`；有候选时用 `aoci_update_entry` 整批提交，删除文件产生的 orphan 用 `removals` 清理。

## 约束

- 随机只走 `standalone/rng.js`，保持同种子可复现。
- 前端不计算伤害；展示值来自后端返回的 `previewDamage` 与 `usable`。
- 提交行动必须带当前 `seq`。
- 项目已精简为纯 JS，不要恢复 Python 后端。
- 只有当用户消息带 `#Rule` 时才做备份与 GitHub 推送。
