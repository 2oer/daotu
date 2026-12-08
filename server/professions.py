"""九职业机制钩子。所有函数由 engine 在固定时机调用。"""
import math

from . import catalog, damage


# ---------------------------------------------------------------- 资源
def cap_of(actor, key):
    base = catalog.PROFESSIONS.get(actor.profession, {}).get("cap", 0) or 0
    if key == "阵盘":
        base = 12 if actor.passive == "tiandi" else 8
    if key == "血海":
        if actor.passive == "huaxue":
            return max(int(actor.max_hp * 2.5), 10000)
        return 10000
    if key == "悬壶":
        return 0
    return base


def on_battle_start(engine, actor):
    if actor.side != "player":
        return
    prof = actor.profession
    if prof == "剑仙":
        if actor.passive == "jiangu":
            engine.gain_res(actor, "剑气", 300)
    elif prof == "血御":
        actor.resources["血海"] = 0
        if actor.passive == "huaxue":
            actor.extra["huaxue"] = True
            actor.resources["血海"] = actor.hp
            actor.hp = 1
    elif prof == "谋士":
        engine.gain_res(actor, "计谋", 10)
    elif prof == "蛊巫":
        if actor.passive == "gongsheng":
            actor.max_hp = damage.max_hp_of(actor)
            engine.attach_gu(actor, "共生蛊", actor)
    elif prof == "医者":
        engine.hulu_cap = int(sum(damage.max_hp_of(p) for p in engine.players) * 1.2)
    actor.max_hp = damage.max_hp_of(actor)


def on_turn_start(engine, actor):
    if actor.side != "player":
        return
    if actor.profession == "阵师":
        extra = 1 + actor.extra.get("zhenji_stacks", 0)
        engine.gain_res(actor, "阵盘", extra)


def on_turn_end(engine, actor):
    if actor.side != "player":
        return
    prof = actor.profession
    if prof == "天师" and actor.passive == "jinguang":
        if actor.resources.get("符箓", 0) > 5:
            engine.spend_res(actor, "符箓", 3)
            engine.add_buff(actor, "金光咒", "reduce", 0.25, 1)
            actor.extra["retaliate"] = 0.80
    elif prof == "医者":
        _medic_turn_end(engine, actor)
    elif prof == "蛊巫":
        _gu_tick(engine, actor)
    elif prof == "阵师":
        _array_tick(engine, actor)
    elif prof == "谋士":
        pass
    if actor.passive == "jiangu":
        pass


# ---------------------------------------------------------------- 伤害后
def after_damage(engine, attacker, target, amount, hp_loss):
    if attacker is not None and attacker.side == "player":
        if attacker.profession == "血御":
            blood = attacker.resources.get("血海", 0)
            attacker.resources["血海"] = min(cap_of(attacker, "血海"), blood + int(amount * 0.10))
        if attacker.passive == "wanshi" and target.side == "enemy":
            for g in list(target.extra.get("gu", [])):
                if g["type"] == "共生蛊":
                    continue
                dmg = damage.ceil(damage.effective_stat(attacker, "ling") * 0.20)
                engine.deal_damage(target, dmg, attacker, "阴")
                g["turns"] -= 1
                if g["turns"] <= 0:
                    target.extra["gu"].remove(g)
            engine.sync_gu(target)
        if attacker.passive == "taiji":
            engine.gain_res(attacker, "拳罡", 1)
    if target is not None and target.side == "player":
        if target.passive == "taiji":
            engine.gain_res(target, "拳罡", 1)
        # 天师金光咒反伤
        if target.extra.get("retaliate") and attacker is not None and attacker.alive:
            dmg = damage.ceil(damage.effective_stat(target, "ling") * 0.80)
            engine.deal_damage(attacker, dmg, target, "阳")
        # 血御化血：伤害转由血海承担由 engine.deal_damage 处理


# ---------------------------------------------------------------- 技能施放后
def on_skill(engine, actor, skill, targets, spent, total_damage):
    if actor.side != "player":
        return
    prof = actor.profession
    special = skill.special

    if prof == "武夫" and actor.passive == "quankai" and spent.get("拳罡"):
        engine.add_buff(actor, "拳开经脉", "speed", 0.25, 1)

    if prof == "刀客" and actor.passive == "daowu" and spent.get("刀芒"):
        stacks = actor.extra.get("daowu", 0)
        engine.add_buff(actor, "刀舞", "speed", min(0.50, 0.05 * (stacks + 1)), 3)
        actor.extra["daowu"] = min(10, stacks + 1)

    if prof == "天师" and actor.passive == "wulei" and spent.get("符箓"):
        for _ in range(int(spent["符箓"])):
            enemies = engine.enemies_alive()
            if not enemies:
                break
            main = enemies[0]
            engine.extra_hit(actor, main, 0.0, 0.25, "阳", splashes=1, tag="天雷")

    if prof == "医者":
        _medic_skill(engine, actor, skill, targets, total_damage)
    elif prof == "蛊巫":
        _gu_skill(engine, actor, skill, targets)
    elif prof == "阵师":
        _array_skill(engine, actor, skill)
    elif prof == "谋士":
        _plot_skill(engine, actor, skill, targets)


# ---------------------------------------------------------------- 医者
def _medic_skill(engine, actor, skill, targets, total_damage):
    gain = 0
    if skill.special == "yi_miao":
        gain = damage.ceil(actor.max_hp * 0.08 + damage.effective_stat(actor, "ling") * 0.25)
    elif skill.special == "yi_nang":
        gain = damage.ceil(engine.hulu_cap * 0.20 + actor.resources.get("悬壶", 0) * 0.50)
    elif skill.special == "yi_xuan":
        gain = damage.ceil(actor.max_hp * 0.06 + damage.effective_stat(actor, "ling") * 0.20)
    elif skill.special in ("yi_zhen", "yi_jin"):
        gain = damage.ceil(total_damage * 0.30)
    if gain:
        if actor.passive == "jishi":
            gain = damage.ceil(gain * 1.25)
        engine.gain_res(actor, "悬壶", gain, cap_override=engine.hulu_cap)

    if skill.special in ("yaowu2", "yaowu3"):
        add = 2 if skill.special == "yaowu2" else 3
        w = actor.extra.setdefault("yaowu", {"stacks": 0, "turns": 0})
        w["stacks"] = min(8, w["stacks"] + add)
        w["turns"] = 3

    if skill.special == "renxin":
        pool = actor.resources.get("悬壶", 0) // 2
        actor.resources["悬壶"] = actor.resources.get("悬壶", 0) - pool
        members = engine.players_alive()
        share = pool // max(1, len(members))
        for m in members:
            m.shield += share
            engine.add_buff(m, "仁心", "reduce", 0.10, 1)
        engine.log_text(f"仁心：消耗{pool}悬壶，全队各获得{share}护盾")


def _medic_turn_end(engine, actor):
    # 药雾结算
    w = actor.extra.get("yaowu")
    if w and w["stacks"] > 0:
        stacks = w["stacks"]
        total = stacks * damage.ceil(damage.effective_stat(actor, "ling") * 0.12)
        enemies = engine.enemies_alive()
        if enemies and total > 0:
            share = total // len(enemies)
            for e in enemies:
                engine.deal_damage(e, share, actor, "阴")
            engine.log_text(f"药雾 {stacks} 层：对 {len(enemies)} 名敌人各造成 {share} 点阴属性法伤")
        engine.gain_res(actor, "悬壶", stacks * 150, cap_override=engine.hulu_cap)
        w["turns"] -= 1
        if w["turns"] <= 0:
            w["stacks"] = 0

    # 悬壶水位填充
    _water_fill(engine, actor)

    # 是药三分毒
    if actor.passive == "sandu":
        pool = actor.resources.get("悬壶", 0)
        convert = min(int(pool * 0.40), int(engine.hulu_cap * 0.40))
        enemies = engine.enemies_alive()
        if convert > 0 and enemies:
            actor.resources["悬壶"] = pool - convert
            share = convert // len(enemies)
            for e in enemies:
                engine.deal_damage(e, share, actor, "阴")
            engine.log_text(f"是药三分毒：{convert} 悬壶转化为法伤，均摊 {share}")


def _pct(actor):
    if actor.extra.get("huaxue"):
        return actor.resources.get("血海", 0) / max(1, actor.max_hp)
    return actor.hp / max(1, actor.max_hp)


def _water_fill(engine, healer):
    members = [p for p in engine.players if p.alive]
    pool = float(healer.resources.get("悬壶", 0))
    if pool < 1 or not members:
        healer.resources["悬壶"] = int(pool)
        return
    guard = 0
    while pool >= 1 and guard < 8:
        guard += 1
        low = min(members, key=_pct)
        if _pct(low) >= 1.0:
            break
        higher = sorted({round(_pct(m), 4) for m in members if _pct(m) > _pct(low) + 1e-6})
        target = higher[0] if higher else 1.0
        group = [m for m in members if _pct(m) <= _pct(low) + 1e-6]
        need = sum((target - _pct(m)) * m.max_hp * (2 if m.extra.get("huaxue") else 1) for m in group)
        if need <= pool:
            for m in group:
                _apply_heal(engine, m, (target - _pct(m)) * m.max_hp)
            pool -= need
        else:
            ratio = pool / need if need > 0 else 0
            for m in group:
                _apply_heal(engine, m, (target - _pct(m)) * m.max_hp * ratio)
            pool = 0
    healer.resources["悬壶"] = int(max(0, pool))


def _apply_heal(engine, target, amount):
    amount = min(amount, target.max_hp * 0.80)
    if amount <= 0:
        return
    if target.extra.get("huaxue"):
        gained = int(amount / 2)
        target.resources["血海"] = min(cap_of(target, "血海"), target.resources.get("血海", 0) + gained)
    else:
        engine.heal_unit(target, int(amount))


# ---------------------------------------------------------------- 蛊巫
def _gu_skill(engine, actor, skill, targets):
    mapping = {
        "attach_shixin": "噬心蛊", "attach_fuzu": "缚足蛊", "attach_shigu": "蚀骨蛊",
        "attach_fuxue": "腐血蛊", "attach_huiling": "回灵蛊", "attach_yangxue": "养血蛊",
    }
    if skill.special in mapping:
        for t in targets:
            engine.attach_gu(t, mapping[skill.special], actor)
    elif skill.special == "fusheng":
        for a in engine.players + engine.enemies:
            for g in a.extra.get("gu", []):
                g["turns"] = 5
        engine.log_text("复生蛊：场上所有蛊虫持续时间刷新至满")
    elif skill.special == "gubao":
        count = len([g for g in actor.extra.get("gu", []) if g["type"] != "共生蛊"])
        for a in list(engine.players + engine.enemies):
            if a is actor:
                continue
            a.extra["gu"] = [g for g in a.extra.get("gu", []) if g["type"] == "共生蛊"]
            engine.sync_gu(a)
        actor.extra["gu"] = [g for g in actor.extra.get("gu", []) if g["type"] == "共生蛊"]
        heal = int(actor.max_hp * 0.20 * count)
        engine.heal_unit(actor, heal)
        others = [p for p in engine.players_alive() if p is not actor]
        overflow = max(0, heal - (actor.max_hp - actor.hp))
        if others and overflow:
            share = overflow // len(others)
            for p in others:
                engine.heal_unit(p, share)
        engine.log_text(f"蛊爆：消耗{count}只蛊虫，恢复{heal}生命")


def _gu_tick(engine, actor):
    for g in list(actor.extra.get("gu", [])):
        if g["type"] == "噬心蛊":
            dmg = damage.ceil(int(g.get("ling", 0)) * 0.15)
            engine.deal_damage(actor, dmg, None, "阴")
        elif g["type"] == "养血蛊":
            engine.heal_unit(actor, int(actor.max_hp * 0.08))
        elif g["type"] == "回灵蛊":
            engine.add_buff(actor, "回灵蛊", "ling_pct", 0.06, 2)
        if g["type"] != "共生蛊":
            g["turns"] -= 1
            if g["turns"] <= 0:
                actor.extra["gu"].remove(g)
    engine.sync_gu(actor)


# ---------------------------------------------------------------- 阵师
def _array_skill(engine, actor, skill):
    special = skill.special
    if special.startswith("array_"):
        key = special[6:]
        name = skill.name
        turns = {
            "mihun": 2, "juling": 3, "shaji": 2, "huichun": 5,
            "douzhuan": 1, "sancai": 1,
        }.get(key, 1)
        if actor.passive == "tiandi" and key != "zhenji":
            turns += 3
        if key == "zhenji":
            actor.extra["zhenji_stacks"] = actor.extra.get("zhenji_stacks", 0) + 1
            for arr in actor.extra.get("arrays", []):
                arr["turns"] += 1
            engine.log_text("阵基：其他阵法持续时间+1，每回合阵盘+1")
        else:
            engine.add_array(actor, key, name, turns)
    elif special == "bamen":
        arrays = actor.extra.get("arrays", [])
        count = len(arrays)
        actor.extra["arrays"] = []
        engine.refresh_arrays(actor)
        enemies = engine.enemies_alive()
        if count and enemies:
            for e in enemies:
                amount, _ = damage.damage_of(actor, e, 0.0, 0.20 * count, "调和")
                engine.deal_damage(e, amount, actor, "调和")
            engine.log_text(f"八门齐开：消耗{count}座阵法，对全体敌人造成{int(20 * count)}%调和法伤")


def _array_tick(engine, actor):
    for arr in list(actor.extra.get("arrays", [])):
        arr["turns"] -= 1
        if arr["turns"] <= 0:
            actor.extra["arrays"].remove(arr)
    engine.refresh_arrays(actor)


# ---------------------------------------------------------------- 谋士
def _has_attack_intent(engine):
    return any(e.alive and e.intent and e.intent.get("action") == "attack" for e in engine.enemies)


def _plot_skill(engine, actor, skill, targets):
    special = skill.special
    if special == "buju":
        if _has_attack_intent(engine):
            engine.gain_res(actor, "计谋", 2)
    elif special == "zhishang":
        engine.add_buff(actor, "纸上谈兵", "damage_out", -0.10, 1)
    elif special.startswith("plot_"):
        key = special[5:]
        for t in targets:
            if t.side != "enemy":
                continue
            plot = {"key": key, "turns": {"weiyu": 3, "diaohu": 2, "lijian": 2, "yihua": 1, "andu": 1}.get(key, 1),
                    "owner": actor.id}
            t.extra.setdefault("plots", []).append(plot)
            engine.sync_plots(t)
            engine.log_text(f"{actor.name} 对 {t.name} 施加谋划〔{skill.name}〕")
            # 孙子兵法：本回合不会触发则返还一半计谋
            if actor.passive == "sunzi":
                intent = t.intent or {}
                if key in ("weiyu", "diaohu", "lijian") and intent.get("action") != "attack":
                    cost = skill.cost.get("计谋", 0)
                    engine.gain_res(actor, "计谋", cost // 2)
