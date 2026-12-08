# 道途 · 代码设计文档

> 本文档把 `Design/thought.md` 的规则转成可落实的伪码结构。
> 需求以 `thought.md` 为准，本文档只负责「怎么实现」，不重新定义规则。
> 出现冲突时以 `thought.md` 为准，并回来修正本文档。

---

## 0. 技术选型

| 项 | 选择 | 理由 |
|---|---|---|
| 后端语言 | Python 3.14 | 本机已装，标准库自带 HTTP 与 JSON，零第三方依赖 |
| HTTP | `http.server.ThreadingHTTPServer` | 单机、少量并发足够 |
| 存储 | 进程内 `dict` | 初版不做持久化，快照落 `data/snapshots.json` |
| 前端 | 原生 HTML + CSS + JS | 无构建步骤，直接由后端静态托管 |
| 随机数 | 自实现 SplitMix64 | 可复现，见 thought.md 7.11 |

Java 25 虽然可用，但本机没有 Maven / Gradle，需要手写构建脚本并自带 JSON 序列化，收益不抵成本，故不采用。

启动方式：

```text
python -m server.main          # 默认 http://127.0.0.1:8000
```

---

## 1. 目录结构

```text
d:\MyWork2\
├─ Design\
│  ├─ thought.md               # 规则规格（权威）
│  └─ code-design.md           # 本文档
├─ server\
│  ├─ main.py                  # HTTP 入口、路由、静态文件
│  ├─ rng.py                   # SplitMix64
│  ├─ models.py                # 数据模型 dataclass
│  ├─ catalog.py               # 静态配置：职业、技能、妖物、道具
│  ├─ damage.py                # 数值管线
│  ├─ engine.py                # 战斗引擎（排轴、行动、事件）
│  ├─ enemy.py                 # 敌方决策与意图
│  ├─ professions.py           # 九职业机制钩子
│  ├─ runstate.py              # 肉鸽流程状态机（轮次、波次、拍卖、快照）
│  └─ api.py                   # 18 个接口的实现
├─ web\
│  ├─ index.html               # 单页容器，9 个页面用 section 切换
│  ├─ style.css                # 竖屏优先，电脑居中留白
│  └─ app.js                   # 页面路由、状态渲染、接口调用
└─ data\
   └─ snapshots.json           # 快照存档
```

---

## 2. 分层与数据流

```text
浏览器
  │  fetch JSON
  ▼
main.py → api.py（参数校验、seq 校验）
  │
  ▼
runstate.Run（一轮游戏的全部状态）
  │  需要战斗时创建 Engine
  ▼
engine.Engine（一场战斗）
  │  伤害计算委托 damage.py
  │  敌方行动委托 enemy.py
  │  职业钩子委托 professions.py
  ▼
models.py（纯数据结构）
```

原则：

- **后端权威**。前端不发任何计算请求，只发「我用哪个技能打谁」。
- **Engine 无状态依赖**。一场战斗 = 一个 Engine 实例，所有状态在实例里，可整体序列化成 JSON。
- **配置只读**。`catalog.py` 里的东西运行时不被修改，角色实例是它的副本。

---

## 3. 数据模型

```python
# models.py

@dataclass
class Effect:
    key: str          # 来源标识，同名加算
    value: float      # 正数；易伤/增伤为增幅，减伤为减免
    turns: int        # -1 表示永久

@dataclass
class Skill:
    id: str
    name: str
    element: str            # 阴 / 阳 / 调和
    scope: str              # single / group / splash / all / self / ally
    scope_n: int            # 群体N 或 溅射N 的 N
    phys_rate: float
    magic_rate: float
    time_cost: float        # 0 表示按公式推导
    gain: dict              # 资源变化，如 {"剑气": 150}
    cost: dict              # 资源消耗
    effects: list           # 附加效果描述，由 professions 解释
    tags: list

@dataclass
class Actor:
    id: str
    side: str               # player / enemy
    name: str
    profession: str
    element: str            # 敌人用；角色恒为 None
    max_hp: int
    hp: int
    shield: int
    qi: int                 # 气血
    ling: int               # 灵力
    speed: int
    base_speed: int
    reduce: list[Effect]    # 加算
    vulnerable: list[Effect]
    amplify: list[Effect]
    buffs: list[Effect]
    resources: dict
    skills: list[str]
    passive: str
    alive: bool
    next_time: float
    intent: dict | None     # 仅敌人
    slot: int               # 阵位，用于群体/溅射取位
```

有效基础值：

```python
def effective_stat(actor, kind):        # kind: "qi" / "ling" / "hp"
    base = actor.qi if kind == "qi" else actor.ling
    base += actor.flat_bonus.get(kind, 0)          # 法器
    base *= 1 + actor.percent_bonus.get(kind, 0)   # 灵丹
    base *= 1 + actor.passive_stat_bonus.get(kind, 0)  # 被动，如拳开经脉
    return int(base)                                # 向下取整后再参与伤害取整
```

---

## 4. 数值管线（damage.py）

```python
def multiplier(effects: list[Effect]) -> float:
    """同类来源加算，不同来源乘算（thought.md 2.5）"""
    grouped = {}
    for e in effects:
        grouped[e.key] = grouped.get(e.key, 0.0) + e.value
    result = 1.0
    for v in grouped.values():
        result *= (1 + v)
    return result

def damage_of(attacker, target, skill) -> int:
    phys = math.ceil(effective_stat(attacker, "qi") * skill.phys_rate)
    mag  = math.ceil(effective_stat(attacker, "ling") * skill.magic_rate)
    base = phys + mag

    reduce_sum = min(1.0, sum(e.value for e in target.reduce))
    coeff = element_coeff(skill.element, target.element)   # 我方攻击才算

    val = base
    val *= (1 - reduce_sum)
    val *= multiplier(target.vulnerable)
    val *= multiplier(attacker.amplify)
    val *= coeff
    return math.ceil(val)
```

敌方攻击：

```python
def enemy_damage_of(enemy, target, rate) -> int:
    base = enemy.qi        # 敌方统一用「攻击」字段
    reduce_sum = min(1.0, sum(e.value for e in target.reduce))
    val = base * rate * (1 - reduce_sum)
    val *= multiplier(target.vulnerable)
    val *= multiplier(enemy.amplify)
    return math.ceil(val)   # 不乘属性系数
```

护盾与扣血：

```python
def apply_damage(target, amount):
    absorbed = min(target.shield, amount)
    target.shield -= absorbed
    hp_loss = amount - absorbed
    target.hp -= hp_loss
    if target.hp <= 0:
        target.hp = 0
        target.alive = False
    return hp_loss
```

注意：`hp_loss` 才是复仇模板的累积依据（只算真正扣掉生命的部分）。

---

## 5. 战斗引擎（engine.py）

### 5.1 时间轴

```python
class Engine:
    time: float
    seq: int
    actors: list[Actor]          # 我方 + 敌方
    log: list[dict]
    pending: dict | None         # 等待玩家输入

    def schedule(self, actor, time_cost):
        actor.next_time = self.time + time_cost / actor.speed

    def next_actor(self):
        return min(alive actors excluding stunned, key=lambda a: (a.next_time, -a.speed, a.slot))
```

### 5.2 主循环

```python
def advance(self):
    while True:
        if self.check_end(): return
        actor = self.next_actor()
        self.time = actor.next_time

        if actor.side == "player":
            self.pending = {"actorId": actor.id, "skills": legal_skills(actor)}
            return                      # 阻塞，等接口提交

        self.enemy_act(actor)
```

### 5.3 玩家行动

```python
def submit(self, seq, actor_id, skill_id, target_id):
    assert seq == self.seq, 409
    actor = get(actor_id)
    skill = catalog.skill(skill_id)

    if target invalid:
        target_id = self.snap_last_target(actor) or lowest_hp_enemy()

    self.resolve(actor, skill, [target_id])

    if skill grants extra action (御剑 >= 500):
        self.pending = {"actorId": actor.id, "extra": True, "banned": ["御剑"]}
        self.seq += 1
        return

    self.schedule(actor, time_cost_of(skill, actor))
    self.tick_effects(actor)          # 自身回合结束
    self.seq += 1
    self.advance()
```

### 5.4 结算一个技能

```python
def resolve(self, actor, skill, targets):
    targets = spread_targets(actor, skill, targets)   # 群体/溅射展开

    if skill.scope in ("ally", "self"):
        apply_heal_or_buff(...)
    else:
        for t in targets:
            amount = damage_of(actor, t, skill)
            hp_loss = apply_damage(t, amount)
            self.on_damage_dealt(actor, t, amount, hp_loss)

    professions.on_skill(actor, skill, self)           # 职业钩子
    self.log(...)
```

### 5.5 范围展开

```python
def spread_targets(actor, skill, targets):
    if skill.scope == "single": return targets
    if skill.scope == "all":    return alive_enemies()
    main = index_of(targets[0])
    if skill.scope == "group":  return enemies[main-N : main+N+1]
    if skill.scope == "splash":
        for i, e in enumerate(enemies):
            d = abs(i - main)
            factor = 1.0 if d == 0 else (0.75 if d == 1 else 0.5 if d == 2 else 0)
```

敌人死亡后立即从列表移除，后续取位自动收拢（thought.md 三）。

---

## 6. 敌方决策（enemy.py + rng.py）

```python
def decide(engine, enemy):
    k = engine.intent_counter[enemy.id]     # 0 起的决策序号
    base_draw = 4 * k

    r0 = uniform(seed, base_draw)           # 行动类型
    r1 = uniform(seed, base_draw + 1)       # 技能
    r2 = uniform(seed, base_draw + 2)       # 目标
    r3 = uniform(seed, base_draw + 3)       # 幅度 / 属性切换

    s = 1 - enemy.hp / enemy.max_hp
    params = PERSONALITY[enemy.personality]
    weights = [
        params.A * (1 + params.alpha * s) * template_atk_mul(enemy),
        params.D * (1 + params.beta  * s) * template_def_mul(enemy),
        params.C * (1 + params.gamma * s) * template_chg_mul(enemy),
    ]
    action = pick_index_from_roll(r0, weights)     # 用 r0 而非重新抽取
    ...
```

「用 r0 而不是现抽」是为了让固定步长的设计成立：第 4k 个数决定类型，不再消耗额外随机数。

RNG：

```python
def mix(z):
    z = ((z ^ (z >> 30)) * 0xBF58476D1CE4E5B9) & MASK
    z = ((z ^ (z >> 27)) * 0x94D049BB133111EB) & MASK
    return z ^ (z >> 31)

def next64(seed, i):
    return mix((seed + GOLDEN * (i + 1)) & MASK)

def uniform(seed, i):
    return (next64(seed, i) >> 11) * (2 ** -53)
```

---

## 7. 职业机制钩子（professions.py）

统一接口：

```python
HOOKS = {
    "battle_start":   [],   # (actor, engine)
    "turn_start":     [],
    "turn_end":       [],
    "after_damage":   [],   # (attacker, target, amount, hp_loss)
    "on_skill":       [],   # (actor, skill, engine)
    "on_death":       [],
}
```

九职业各自的实现要点：

| 职业 | 关键钩子 | 伪码要点 |
|---|---|---|
| 剑仙 | battle_start / on_skill | 剑骨：初始 +300 剑气，减伤 = min(0.6, 剑气//100*0.06)；剑心通明：获取 ×2，溢出计入 amplify |
| 武夫 | after_damage / turn_end | 太极拳：被攻击每段 +1 拳罡；拳开经脉：消耗后下一次行动加速 25% |
| 刀客 | on_skill | 大开大合：额外消耗 50% 刀芒换 +50% amplify；刀舞：每次消耗 +5% 速度，上限 50% |
| 天师 | on_skill / turn_end | 五雷正法：每消耗 1 符箓追加一次 25% 法伤溅射1；金光咒：回合结束符箓>5 则消耗 3，获得 25% 减伤 |
| 血御 | after_damage / battle_start | 伤害的 10% 转血海；化血：开局生命转血海，血海归零即死 |
| 医者 | turn_end | 悬壶水位填充，每角色单次最多 80% 最大生命 |
| 蛊巫 | turn_start / on_death | 蛊虫计时、宿主回合结束结算；万噬蛊在 after_damage 追加 |
| 阵师 | turn_start | 每回合 +1 阵盘，阵法统一在施法者回合结束 −1 |
| 谋士 | enemy intent | 计谋获取与消耗，改写敌人意图的目标与行动 |

资源统一读写：

```python
def gain(actor, key, amount, engine=None):
    actor.resources[key] = min(cap_of(actor, key), actor.resources.get(key, 0) + amount)

def spend(actor, key, amount):
    if actor.resources.get(key, 0) < amount: return False
    actor.resources[key] -= amount
    return True
```

---

## 8. 肉鸽流程状态机（runstate.py）

```python
class Run:
    phase: str        # title / team / loadout / prep / battle / result / route / auction / snapshot
    wave: int
    stones: int
    mode: str
    seed: int
    team: list[Actor]
    items: list[Item]
    route: list[dict] | None      # 三选一的三个候选
    auction: dict | None
```

阶段迁移：

```text
title → team → loadout → prep → battle → result
result ─┬→ route（小怪波）→ prep
        ├→ auction（5/10/15/20 波后）→ prep
        ├→ battle（重开）
        └→ snapshot（通关或放弃）
```

波次判定：

```python
def is_boss_wave(w): return w in (5, 10, 15, 20)
def is_final_wave(w): return w == 21 and mode == "normal"
def should_auction(w): return w in (5, 10, 15, 20)
```

三选一生成：

```python
for i in range(3):
    r = uniform(seed, 3*k + i)
    difficulty = 0.90 + r * 0.50          # 0.90 ~ 1.40
    count = 3 + int(uniform(seed, 3*k+i+100) * 4)
    enemies = sample_monsters(seed, i, count)
    stones = 200 * next_wave * 3 ** difficulty
```

`route` 用独立的派生种子流，避免影响战斗与拍卖的随机序列。

---

## 9. 接口实现设计（api.py）

统一返回：

```python
def ok(data):  return 200, {"ok": True,  "data": data}
def err(c, m): return c,   {"ok": False, "error": {"code": c, "message": m}}
```

| 接口 | 实现要点 |
|---|---|
| `POST /api/run` | 校验 mode；custom 模式下覆写 incomeExponent / seed / initialStones；返回 runId |
| `GET /api/run/{id}` | 返回波次、灵石、队伍摘要、phase |
| `GET /api/catalog` | 直接序列化 catalog，带缓存头 |
| `POST /api/run/{id}/team` | 校验 4 人且职业不重复；生成角色实例 |
| `PUT /api/run/{id}/loadout` | 校验 4 主动 + 1 被动，且属于该职业 |
| `GET /api/run/{id}/wave/preview` | 按 7.9 + 7.7 生成敌人；**不含意图** |
| `POST /api/run/{id}/battle/start` | 建 Engine，跑 `advance()` 到第一个玩家输入 |
| `POST /api/run/{id}/battle/action` | seq 校验 → `submit()` → 返回整份状态 |
| `GET /api/run/{id}/battle` | 返回当前 `state` |
| `POST /api/run/{id}/battle/restart` | 回滚到进入本波前的队伍快照，重跑 `battle/start` |
| `POST /api/run/{id}/abandon` | 记录 finalWave，转 snapshot |
| `POST /api/run/{id}/route` | index 校验 0～2，写入下一波编队 |
| `GET /api/run/{id}/auction` | 生成 8 件商品，记 refreshLeft=1 |
| `POST .../auction/buy` | 扣灵石、加道具、从货架移除 |
| `POST .../auction/refresh` | 仅 1 次，只替换未购买项 |
| `POST .../auction/leave` | 全员满血、清负面、解除阵亡 |
| `POST /api/run/{id}/snapshot` | 写 `data/snapshots.json` |
| `GET /api/snapshots` | 读快照列表 |

战斗状态序列化：

```python
def state_dict(engine):
    return {
        "seq": engine.seq,
        "time": round(engine.time, 4),
        "timeline": [...],
        "actors": [...],
        "pending": engine.pending,
        "log": engine.log[-50:],
    }
```

`pending.skills[].previewDamage` 在序列化时现算，保证与实际结算同源。

---

## 10. 前端结构（web/）

单页 + section 切换，无框架。

```text
index.html
  <main id="app">
    <section data-page="title">…</section>
    <section data-page="team">…</section>
    …
  </main>
```

```javascript
const state = { runId: null, page: "title", battle: null, catalog: null };

function go(page) { render(page); }

async function api(path, method = "GET", body) {
  const r = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const j = await r.json();
  if (!j.ok) throw new Error(j.error.message);
  return j.data;
}
```

渲染约定：

- 战斗页每次收到完整 state 就整体重绘，不做 diff（状态小，重绘成本低）。
- 伤害数字按属性染色：阴 `#5b7fa6`、阳 `#b5563f`、调和 `#8a7f6a`。
- 血条跳动用 CSS transition，不写动画循环。
- 竖屏优先：`max-width: 480px; margin: 0 auto;`，桌面端自然留白。

---

## 11. 与 thought.md 的对应表

| 规则 | thought.md | 代码位置 |
|---|---|---|
| 伤害公式 | 2.1 / 2.2 | `damage.py` |
| 护盾 | 2.3 | `damage.apply_damage` |
| 减伤加算 | 2.4 | `damage.multiplier` 前的 `sum` |
| 易伤／增伤乘算 | 2.5 | `damage.multiplier` |
| 范围类型 | 三 | `engine.spread_targets` |
| 时间系数 | 4.1 | `engine.time_cost_of` |
| 排轴 | 4.2 | `engine.schedule / next_actor` |
| 九职业 | 六 | `catalog.py` + `professions.py` |
| 小怪数值 | 7.7 | `catalog.monster_stats` |
| 妖物名录 | 7.9 | `catalog.MONSTERS` |
| 敌方决策 | 7.10 | `enemy.decide` |
| 随机数 | 7.11 | `rng.py` |
| 头目数值 | 7.12 | `catalog.boss_stats` |
| 轮次流程 | 八 | `runstate.py` |
| 页面 | 9.6 | `web/index.html` |
| 接口 | 10.5 | `api.py` |

---

## 12. 实施顺序

1. `models.py` + `catalog.py` + `rng.py`（数据与纯函数，可单测）
2. `damage.py`（数值管线，用文档里的校验数字做断言）
3. `engine.py`（排轴、行动、结算）
4. `enemy.py`（决策与意图）
5. `professions.py`（九职业钩子）
6. `runstate.py` + `api.py`（流程与接口）
7. `web/`（9 个页面）
8. 端到端跑通一局：组队 → 第 1 波 → 第 5 波头目 → 拍卖 → 第 21 波
