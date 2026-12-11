# 道途 · 代码设计文档

> 规则以 `Design/thought.md` 为准，本文档只说明「怎么实现」。
> 2026-12-10 起项目精简为纯前端：只保留 JavaScript 实现与离线单文件产物，Python 后端已移除。

---

## 0. 技术选型

| 项 | 选择 | 说明 |
|---|---|---|
| 运行时 | 浏览器原生 JS | 无第三方依赖，无构建步骤 |
| 交付形态 | 单文件 `daotu.html` | 内联 CSS/JS，双击或手机浏览器直接可玩 |
| 存储 | `localStorage`（键 `daotu.snapshots`） | 快照只存永久部分 |
| 随机数 | 自实现 SplitMix64（BigInt） | 同种子可复现，见 thought.md 7.11 |

---

## 1. 目录结构

```text
standalone/   浏览器内后端，按依赖顺序加载
  rng.js        随机数
  models.js     数据模型与工厂
  catalog.js    静态配置（职业/技能/被动/妖物/头目/道具）
  damage.js     数值管线（有效属性、减伤、易伤、克制）
  enemy.js      敌方决策与意图
  professions.js 九职业机制钩子
  engine.js     战斗引擎（排轴、结算、预览）
  runstate.js   肉鸽流程状态机
  api.js        接口分发（替代 HTTP 路由）
web/          单页前端
  index.html    页面骨架与九个界面
  style.css     竖屏样式
  app.js        页面逻辑、渲染与接口调用
build.py      内联构建脚本
daotu.html    构建产物（唯一交付物，禁止手改）
Design/       规格、机制与变更记录
```

---

## 2. 数据流

1. `app.js` 调用 `api(path, method, body)`。
2. 离线时 `build.py` 注入的桥接把 `api` 指向 `DT.api.handle`，请求在本页内直接返回，不发网络请求。
3. 计算权威在 `standalone/`：前端只表达「用哪个技能打谁」，伤害与可用性来自后端返回的 `previewDamage` 与 `usable`。
4. 每次行动提交都带当前 `seq`，引擎据此拒绝过期指令。

---

## 3. 关键约定

- 战斗与流程状态都通过 `api.js` 的接口读写，前端不自行计算数值。
- 同种子对局必须可复现；所有随机只走 `rng.js`。
- 改机制改 `standalone/` 与 `web/`，再执行 `python build.py`；不要直接编辑 `daotu.html`。
- 界面预览：标题页「界面预览（调试）」按钮，可快速切换十个界面查看样式。
