"""敌方决策与意图（thought.md 7.10 / 7.11）。"""
import math

from . import catalog, damage, rng


def alive_players(engine):
    return [p for p in engine.players if p.alive]


def choose_target(engine, actor, seed, idx):
    players = alive_players(engine)
    if not players:
        return None
    personality = actor.personality
    if personality == "嗜血":
        return max(players, key=lambda p: (engine.hate.get(p.id, 0), p.hp / max(1, p.max_hp), -p.slot)).id
    if personality == "狡诈":
        return min(players, key=lambda p: (p.hp / max(1, p.max_hp), p.hp, p.slot)).id
    return players[rng.index(seed, idx, len(players))].id


def time_of_rate(rate):
    return max(0.7, min(2.0, rate))


# ---------------------------------------------------------------- 普通妖物
def decide(engine, actor):
    if actor.extra.get("final"):
        return decide_final(engine, actor)
    if actor.extra.get("puppet"):
        return decide_puppet(engine, actor)

    seed = actor.extra["seed"]
    k = actor.extra.get("decisions", 0)
    idx = 4 * k
    actor.extra["decisions"] = k + 1

    s = 1 - actor.hp / max(1, actor.max_hp)
    p = catalog.PERSONALITY.get(actor.personality, catalog.PERSONALITY["狡诈"])
    m = catalog.TEMPLATE_WEIGHT.get(actor.template, catalog.TEMPLATE_WEIGHT["普通"])
    weights = [
        p["A"] * (1 + p["alpha"] * s) * m["atk"],
        p["D"] * (1 + p["beta"] * s) * m["def"],
        p["C"] * (1 + p["gamma"] * s) * m["chg"],
    ]
    action_idx = rng.pick(seed, idx, [math.ceil(w * 1000) for w in weights])
    r3 = rng.uniform(seed, idx + 3)

    # 属性转换：螭吻 / 混沌，自身行动结束后 50% 切换（7.8）
    if actor.extra.get("element_switch") and r3 < 0.5:
        actor.element = "阳" if actor.element == "阴" else "阴"

    if action_idx == 0:
        skills = actor.enemy_skills
        si = rng.index(seed, idx + 1, len(skills))
        if si == actor.extra.get("last_skill") and len(skills) > 1:
            si = (si + 1) % len(skills)
        actor.extra["last_skill"] = si
        skill = skills[si]
        target = choose_target(engine, actor, seed, idx + 2)
        if target is None:
            actor.intent = {"action": "skip", "timeCost": 1.0, "text": "无目标"}
            return
        target_actor = engine.get(target)
        rate = skill["rate"]
        est = damage.enemy_damage_of(actor, target_actor, rate)
        actor.intent = {
            "action": "attack", "name": skill["name"], "scope": skill["scope"],
            "n": skill.get("n", 0), "rate": rate, "targetId": target,
            "damage": est, "timeCost": time_of_rate(rate),
            "element": actor.element, "effect": skill.get("effect"),
        }
        return

    if action_idx == 1:
        shield = math.ceil(actor.max_hp * (0.05 + 0.10 * r3))
        actor.intent = {"action": "defend", "shield": shield, "timeCost": 1.0}
    else:
        shield = math.ceil(actor.max_hp * (0.05 + 0.05 * r3))
        actor.intent = {"action": "charge", "shield": shield, "timeCost": 2.0, "boost": 0.40}


# ---------------------------------------------------------------- 傀儡
def decide_puppet(engine, actor):
    seed = actor.extra["seed"]
    k = actor.extra.get("decisions", 0)
    actor.extra["decisions"] = k + 1
    players = alive_players(engine)
    if not players:
        actor.intent = {"action": "skip", "timeCost": 1.0}
        return
    target = players[rng.index(seed, 4 * k + 2, len(players))]
    rate = actor.extra.get("puppet_rate", 0.5)
    actor.intent = {
        "action": "attack", "name": "傀儡撕咬", "scope": "single", "rate": rate,
        "targetId": target.id, "damage": damage.enemy_damage_of(actor, target, rate),
        "timeCost": 1.0, "element": actor.element,
    }


# ---------------------------------------------------------------- 最终头目
def decide_final(engine, boss):
    stage = boss.extra.get("stage", 1)
    k = boss.extra.get("decisions", 0)
    boss.extra["decisions"] = k + 1
    players = alive_players(engine)
    if not players:
        boss.intent = {"action": "skip", "timeCost": 1.0}
        return

    if boss.extra.get("stun", 0) > 0:
        boss.intent = {"action": "skip", "timeCost": 1.0, "text": "昏迷"}
        return

    def atk(name, scope, rate, target_id, extra=None):
        t = engine.get(target_id)
        intent = {
            "action": "attack", "name": name, "scope": scope, "rate": rate,
            "targetId": target_id, "damage": damage.enemy_damage_of(boss, t, rate),
            "timeCost": 1.0, "element": boss.element,
        }
        if extra:
            intent.update(extra)
        return intent

    if stage == 1:
        if k % 2 == 0:
            tid = max(players, key=lambda p: (engine.hate.get(p.id, 0), -p.slot)).id
            boss.intent = atk("断念", "single", 1.00, tid,
                              {"effect": {"kind": "slow", "value": 0.25, "turns": 2}})
        else:
            boss.intent = atk("覆压", "all", 0.50, players[0].id)
        return

    if stage == 2:
        puppets = [e for e in engine.enemies if e.alive and e.extra.get("puppet")]
        if not puppets:
            if not boss.extra.get("summoned2"):
                boss.extra["summoned2"] = True
                boss.intent = {"action": "summon", "count": 4, "puppetStage": 2,
                               "timeCost": 1.0, "text": "召唤傀儡"}
            else:
                boss.extra["summoned2"] = False
                boss.intent = {"action": "skip", "timeCost": 1.0, "text": "傀儡尽破，停顿"}
            return
        roll = rng.uniform(boss.extra["seed"], 4 * k + 2)
        if roll < 0.34:
            two = sorted(players, key=lambda p: p.slot)[:2]
            boss.intent = atk("双噬", "single", 1.00, two[0].id,
                              {"secondTargetId": two[1].id if len(two) > 1 else two[0].id})
        elif roll < 0.67:
            boss.intent = atk("崩潮", "all", 0.60, players[0].id)
        else:
            tid = max(players, key=lambda p: (engine.hate.get(p.id, 0), -p.slot)).id
            boss.intent = atk("索敌", "single", 1.00, tid,
                              {"effect": {"kind": "slow", "value": 0.25, "turns": 2}})
        return

    # 三阶段：长蓄力 → 150% 全体
    if boss.extra.get("charged"):
        boss.extra["charged"] = False
        boost = boss.extra.pop("charge_boost", 0.0)
        intent = atk("灭世", "all", 1.50, players[0].id)
        t = engine.get(players[0].id)
        intent["damage"] = damage.enemy_damage_of(boss, t, 1.50, boost)
        boss.intent = intent
    else:
        shield = math.ceil(boss.max_hp * 0.10)
        boss.extra["charged"] = True
        boss.intent = {"action": "charge", "shield": shield, "timeCost": 2.0,
                       "boost": 0.40, "long": True, "text": "长蓄力"}
