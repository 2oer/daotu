"""数值管线（thought.md 2.1-2.5、8.5）。"""
import math

ELEMENT_COEFF = {
    "阴": {"阴": 1.00, "阳": 1.50, "调和": 0.75},
    "阳": {"阴": 1.50, "阳": 1.00, "调和": 0.75},
    "调和": {"阴": 1.25, "阳": 1.25, "调和": 1.00},
}


def ceil(x):
    return int(math.ceil(x))


def buff_sum(actor, kind):
    return sum(float(b.get("value", 0)) for b in actor.buffs if b.get("kind") == kind)


def stat_percent(actor, kind):
    pct = float(actor.percent_bonus.get(kind, 0)) + buff_sum(actor, kind + "_pct")
    if actor.passive == "quankai" and kind == "qi":
        pct += min(0.40, actor.resources.get("拳罡", 0) * 0.02)
    if actor.passive == "gongsheng" and kind == "ling":
        pct += 0.05 * len([g for g in actor.extra.get("gu", []) if g["type"] != "共生蛊"])
    return pct


def max_hp_of(actor):
    base = actor.base_hp + float(actor.flat_bonus.get("hp", 0))
    base *= 1 + float(actor.percent_bonus.get("hp", 0)) + buff_sum(actor, "hp_pct")
    if actor.passive == "gongsheng":
        base *= 0.5 + 0.10 * len([g for g in actor.extra.get("gu", []) if g["type"] != "共生蛊"])
    return max(1, ceil(base))


def effective_stat(actor, kind):
    if kind == "hp":
        return max_hp_of(actor)
    base = actor.qi if kind == "qi" else actor.ling
    base += float(actor.flat_bonus.get(kind, 0))
    base *= 1 + stat_percent(actor, kind)
    return max(0, ceil(base))


def effective_speed(actor):
    spd = actor.base_speed
    if actor.passive == "jiangu":
        spd *= 0.75
    elif actor.passive == "jianxin":
        spd *= 1.25
    elif actor.passive == "dakai":
        spd *= 0.85
    spd *= 1 + buff_sum(actor, "speed")
    return max(1.0, spd)


def total_reduce(actor):
    v = sum(float(e.value) for e in actor.reduce) + buff_sum(actor, "reduce")
    if actor.passive == "jiangu":
        v += min(0.60, (actor.resources.get("剑气", 0) // 100) * 0.06)
    if actor.passive == "taiji":
        v += 0.10 + min(0.40, actor.resources.get("拳罡", 0) * 0.02)
    return min(1.0, v)


def effect_mult(effects):
    """同类来源先加算，不同来源之间乘算。"""
    grouped = {}
    for e in effects:
        grouped[e.key] = grouped.get(e.key, 0.0) + float(e.value)
    result = 1.0
    for v in grouped.values():
        result *= (1 + v)
    return result


def damage_out_mult(actor):
    return max(0.0, 1.0 + buff_sum(actor, "damage_out"))


def element_coeff(skill_element, target_element):
    if not skill_element or not target_element:
        return 1.0
    return ELEMENT_COEFF.get(skill_element, {}).get(target_element, 1.0)


def damage_of(attacker, target, phys_rate, magic_rate, element,
              amp_extra=0.0, coeff_override=None):
    qi = effective_stat(attacker, "qi")
    ling = effective_stat(attacker, "ling")
    phys = ceil(qi * phys_rate)
    mag = ceil(ling * magic_rate)
    base = phys + mag

    red = total_reduce(target)
    coeff = coeff_override if coeff_override is not None else element_coeff(element, target.element)
    val = base
    val *= (1 - red)
    val *= effect_mult(target.vulnerable)
    val *= effect_mult(attacker.amplify)
    val *= (1 + amp_extra + float(attacker.extra.get("overflow", 0)))
    val *= damage_out_mult(attacker)
    val *= coeff
    amount = ceil(val)
    info = {
        "phys": phys, "magic": mag, "base": base,
        "reduce": round(red, 4), "coeff": round(coeff, 2),
        "element": element,
    }
    return amount, info


def enemy_damage_of(enemy, target, rate, boost=0.0):
    base = float(enemy.qi) * (1 - buff_sum(enemy, "attack_down"))
    red = total_reduce(target)
    val = base * rate * (1 + boost) * (1 - red)
    val *= effect_mult(target.vulnerable)
    val *= effect_mult(enemy.amplify)
    return max(0, ceil(val))


def apply_damage(target, amount):
    """护盾吸收最终伤害，返回真正扣除的生命值。"""
    absorbed = min(target.shield, amount)
    target.shield -= absorbed
    hp_loss = amount - absorbed
    if hp_loss > 0:
        target.hp -= hp_loss
        if target.hp <= 0:
            target.hp = 0
            target.alive = False
    return hp_loss


def heal(actor, amount):
    amount = max(0, int(amount))
    before = actor.hp
    actor.hp = min(actor.max_hp, actor.hp + amount)
    return actor.hp - before
