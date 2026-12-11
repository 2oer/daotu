# 道途 · Daotu

一款**轻度 Roguelike 回合制**中文 HTML 小游戏：组队闯关、排轴出手、属性克制、拍卖场与轮回快照，全部装进 **一个可离线打开的 HTML 文件**。

- 版本：`0.1.0Released`
- 形态：纯前端单文件（无框架、无外部依赖、无网络请求）
- 平台：桌面与手机浏览器直接打开 `daotu.html` 即可游玩

## 玩法概览

| 模块 | 说明 |
|---|---|
| 组队 | 九大职业中任选 4 人，每名角色从技能池中选 4 个主动与 1 个被动 |
| 战斗 | 按速度排入时间轴，技能有前摇与行动耗时；支持单体/群体/溅射/友方范围 |
| 属性 | 阴、阳、调和三属性相互克制，克制倍率实时参与伤害计算 |
| 敌人 | 随机性格与技能组，每 5 波头目战，第 21 波终章 |
| 成长 | 战斗掉落灵石，拍卖场购买丹药与词条，逐步成型 |
| 轮回 | 关键节点生成快照，可在标题页读取继续 |

## 快速开始

**直接游玩（推荐）**

```text
双击打开根目录的 daotu.html
```

`daotu.html` 已内联样式、脚本与本地战斗后端，可断网运行，也可以直接放到任意静态托管。

**从源码构建**

```bash
python build.py
```

构建脚本会按固定顺序内联 `standalone/` 的后端模块与 `web/` 的前端资源，输出根目录 `daotu.html`。

## 目录结构

```text
daotu.html              构建产物（唯一分发文件，禁止手改）
build.py                单文件构建脚本
VERSION                 版本号
web/                    前端：index.html / style.css / app.js
standalone/             浏览器内本地后端
  rng.js                种子随机数（SplitMix64）
  models.js             数据模型工厂
  catalog.js            职业、技能、敌人、头目、拍卖与文案总表
  damage.js             伤害与减伤、克制、护盾、治疗管线
  enemy.js              敌方决策与头目阶段脚本
  professions.js        九职业机制钩子（治疗、符阵、蛊虫、阵法、谋划等）
  engine.js             战斗引擎：排轴、行动结算、面板与日志
  runstate.js           局内状态机：波次、路线、拍卖、快照
  api.js                本地 REST 分发层（无网络）
Design/                 设计文档与更新日志
机制实现记录.md          技能/被动 → 代码位置的实现索引
```

## 开发说明

- **只改源码**：`standalone/` 与 `web/`；改完执行 `python build.py` 重新生成 `daotu.html`。
- **同种子复现**：随机构建均走 `rng.js` 的种子序列，便于复现与回归。
- **修改定位**：先读 [机制实现记录.md](机制实现记录.md) 或 AOCI 索引，再改源码。
- **变更记录**：所有改动与验证结果记录在 [Design/CHANGELOG.md](Design/CHANGELOG.md)。

```bash
node --check standalone/engine.js
node --check web/app.js
python build.py
```

## 文档

- [更新日志](Design/CHANGELOG.md)
- [机制实现记录](机制实现记录.md)
- [设计文档](Design/thought.md)（早期设计，数值以 `standalone/catalog.js` 为准）
- [代码设计](Design/code-design.md)

## 许可

本项目暂未声明开源许可证。如需在他人项目中复用代码，请先联系作者。
