"""战斗引擎：排轴、行动、结算（thought.md 三 / 四）。"""
import math

from . import catalog, damage, enemy as enemy_mod, professions
from .models import Actor, Effect


class BattleError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code
        self.message = message


class Engine:
    def __init__(self, players, enemies, seed, wave=1, mode="normal"):
        self.players = players
        self.enemies = enemies
        self.actors = players + enemies
        self.seed = seed
        self.wave = wave
        self.mode = mode
        self.time = 0.0
        self.seq = 1
        self.action_count = 0
        self.log = []
        self.pending = None
        self.over = False
        self.victory = False
        self.insert_queue = []
        self.pending_extra = 0
        self.pending_banned = []
        self._yujian_extra = False
        self.hate = {p.id: 0 for p in players}
        self.hulu_cap = int(sum(damage.max_hp_of(p) for p in players) * 1.2)
        self.final_boss = next((e for e in enemies if e.extra.get("final")), None)
        for a in self.actors:
            a.next_time = 0.0
            a.max_hp = damage.max_hp_of(a)
            a.hp = min(a.hp, a.max_hp)
        for p in players:
            professions.on_battle_start(self, p)
        for e in enemies:
            enemy_mod.decide(self, e)
        self.log_text(f"第 {wave} 波战斗开始")

    # ------------------------------------------------------------ 基础
    def get(self, aid):
        for a in self.actors:
            if a.id == aid:
                return a
        return None

    def players_alive(self):
        return [p for p in self.players if p.alive]

    def enemies_alive(self):
        return [e for e in self.enemies if e.alive]

    def log_text(self, text):
        self.log.append({"seq": self.seq, "text": text})
        if len(self.log) > 400:
            del self.log[:100]

    def add_effect(self, actor, bucket, key, value, turns):
        getattr(actor, bucket).append(Effect(key, value, turns, self.action_count))

    def add_buff(self, actor, name, kind, value, turns, tag=""):
        for b in actor.buffs:
            if b["name"] == name:
                b["value"] = value
                b["turns"] = max(b["turns"], turns)
                b["applied"] = self.action_count
                b["tag"] = tag
                return
        actor.buffs.append({"name": name, "kind": kind, "value": value, "turns": turns,
                            "applied": self.action_count, "tag": tag})

    def gain_res(self, actor, key, amount, cap_override=None):
        amount = int(amount)
        if amount <= 0:
            return
        if key == "剑气" and actor.passive == "jianxin":
            amount *= 2
        if key == "刀芒" and actor.passive == "daowu":
            amount = math.ceil(amount * 1.25)
        cap = cap_override if cap_override is not None else professions.cap_of(actor, key)
        current = actor.resources.get(key, 0)
        total = current + amount
        if cap <= 0:
            actor.resources[key] = total
            return
        if key == "剑气" and actor.passive == "jianxin" and total > cap:
            actor.extra["overflow"] = min(1000, actor.extra.get("overflow", 0) + (total - cap))
        actor.resources[key] = min(cap, total)

    def spend_res(self, actor, key, amount):
        current = actor.resources.get(key, 0)
        if current < amount:
            return False
        actor.resources[key] = current - amount
        return True

    def heal_unit(self, actor, amount):
        if not actor.alive:
            return 0
        if actor.extra.get("huaxue"):
            before = actor.resources.get("血海", 0)
            actor.resources["血海"] = min(professions.cap_of(actor, "血海"), before + int(amount))
            if actor.resources["血海"] > 0:
                actor.hp = max(1, actor.hp)
                actor.alive = True
            return actor.resources["血海"] - before
        return damage.heal(actor, amount)

    # ------------------------------------------------------------ 伤害
    def deal_damage(self, target, amount, source=None, element=None, _shared=False):
        if not target or not target.alive or amount <= 0:
            return 0
        amount = int(amount)

        # 移花接木：伤害转移给生命最高的其他队友
        if not _shared and target.side == "player" and target.extra.get("transfer"):
            pool = [p for p in self.players_alive() if p is not target]
            if pool:
                new_target = max(pool, key=lambda p: (p.hp, -p.slot))
                target = new_target

        # 三才阵：均摊给全体
        if not _shared and target.side == "player" and any(b["name"] == "三才阵" for b in target.buffs):
            members = self.players_alive()
            if len(members) > 1:
                share = amount // len(members)
                total = 0
                for m in members:
                    total += self.deal_damage(m, share, source, element, _shared=True)
                return total

        target.extra["hit_since_turn"] = True
        shield_before = target.shield
        absorbed = min(target.shield, amount)
        target.shield -= absorbed
        hp_loss = amount - absorbed

        if target.extra.get("huaxue"):
            blood = target.resources.get("血海", 0) - hp_loss
            target.resources["血海"] = max(0, blood)
            if blood <= 0:
                target.hp = 0
                target.alive = False
            else:
                target.hp = 1
        else:
            target.hp -= hp_loss
            if target.hp <= 0:
                target.hp = 0
                target.alive = False

        # 蓄力被打断：护盾刚刚被打空
        if target.side == "enemy" and target.extra.get("charging") and shield_before > 0 and target.shield == 0:
            self._interrupt_charge(target)

        # 刀客斗转星移：造成伤害者恢复 20%
        if source is not None and source.side == "player" and any(b["name"] == "斗转星移阵" for b in source.buffs):
            self.heal_unit(source, int(amount * 0.20))

        if source is not None and source.side == "player":
            self.hate[source.id] = self.hate.get(source.id, 0) + amount

        # 复仇模板：累积实际扣血
        if target.side == "enemy" and target.template == "复仇" and hp_loss > 0:
            acc = target.extra.get("revenge_acc", 0) + hp_loss
            threshold = max(1, math.ceil(target.max_hp * 0.20))
            if acc >= threshold:
                acc -= threshold
                self.insert_queue.append(target.id)
                self.log_text(f"{target.name} 触发复仇，插入一次额外行动")
            target.extra["revenge_acc"] = acc

        professions.after_damage(self, source, target, amount, hp_loss)

        if not target.alive:
            self._on_death(target, source)

        if target.extra.get("final") and target.alive:
            self._final_stage_check(target)

        return hp_loss

    def _interrupt_charge(self, actor):
        actor.extra["charging"] = False
        actor.extra["charge_boost"] = 0.0
        self.add_effect(actor, "vulnerable", "经脉断裂", 0.15, 1)
        self.log_text(f"{actor.name} 的蓄力被打断，增伤作废并附加经脉断裂")
        if actor.extra.get("final"):
            actor.extra["stun"] = 1
            actor.extra["charged"] = False

    def _on_death(self, actor, source=None):
        if actor.side == "enemy":
            self.log_text(f"{actor.name} 被击破")
            if actor.extra.get("puppet"):
                if self.final_boss and self.final_boss.alive:
                    for e in self.enemies_alive():
                        self.add_effect(e, "vulnerable", "傀儡被击破", 0.05, -1)
                    self._sync_puppets()
            else:
                # 头目死亡：部下与傀儡直接死亡
                if actor.extra.get("boss"):
                    for e in self.enemies:
                        if e is not actor and e.alive:
                            e.alive = False
                            e.hp = 0
        else:
            self.log_text(f"{actor.name} 阵亡")

    def _sync_puppets(self):
        boss = self.final_boss
        if not boss:
            return
        alive = [e for e in self.enemies if e.extra.get("puppet") and e.alive]
        has = any(e.key == "傀儡护持" for e in boss.reduce)
        if boss.extra.get("stage") == 3 and alive and not has:
            self.add_effect(boss, "reduce", "傀儡护持", 0.25, -1)
        if (not alive or boss.extra.get("stage") != 3) and has:
            boss.reduce = [e for e in boss.reduce if e.key != "傀儡护持"]

    def _final_stage_check(self, boss):
        stage = boss.extra.get("stage", 1)
        if stage == 1 and boss.hp <= boss.max_hp * 0.50:
            boss.hp = max(boss.hp, math.ceil(boss.max_hp * 0.50))
            boss.extra["stage"] = 2
            boss.extra["stage2_heal"] = True
            boss.element = "阳"
            boss.speed = boss.extra.get("base_speed", 66) + 14
            self.log_text("最终头目进入第二阶段，属性转为阳")
        elif stage == 2 and boss.hp <= boss.max_hp * 0.20:
            boss.hp = max(boss.hp, math.ceil(boss.max_hp * 0.20))
            boss.extra["stage"] = 3
            boss.element = "调和"
            boss.speed = boss.extra.get("base_speed", 66)
            boss.qi = math.ceil(boss.qi * 1.50)
            boss.extra["charged"] = False
            puppets = [e for e in self.enemies if e.alive and e.extra.get("puppet")]
            for p in puppets:
                for pl in self.players_alive():
                    amount = damage.enemy_damage_of(boss, pl, 0.50)
                    self.deal_damage(pl, amount, boss)
                self.heal_unit(boss, int(boss.max_hp * 0.15))
                p.alive = False
                p.hp = 0
            self._sync_puppets()
            self.log_text("最终头目进入第三阶段，傀儡自爆")

    # ------------------------------------------------------------ 排轴
    def next_actor(self):
        if self.insert_queue:
            aid = self.insert_queue.pop(0)
            a = self.get(aid)
            if a and a.alive:
                return a, True
        cands = [a for a in self.actors if a.alive]
        if not cands:
            return None, False
        return min(cands, key=lambda a: (a.next_time, -a.speed, a.slot)), False

    def begin_turn(self, actor):
        if actor.extra.pop("temp_shield", False):
            actor.shield = 0
        if actor.extra.pop("stage2_heal", False):
            actor.hp = actor.max_hp
            self.log_text(f"{actor.name} 生命回满")
        if actor.extra.get("huaxue"):
            actor.hp = 1 if actor.resources.get("血海", 0) > 0 else 0
        if actor.side == "player":
            if actor.extra.get("andu"):
                if not actor.extra.get("hit_since_turn"):
                    lost = actor.max_hp - actor.hp
                    self.heal_unit(actor, int(lost * 0.50))
                    self.log_text(f"暗度陈仓：{actor.name} 未受攻击，恢复已损失生命的50%")
                actor.extra.pop("andu", None)
            actor.extra["hit_since_turn"] = False
            professions.on_turn_start(self, actor)

    def end_turn(self, actor):
        if actor.side == "player":
            if any(b["name"] == "回春阵" for b in actor.buffs):
                self.heal_unit(actor, int((actor.max_hp - actor.hp) * 0.25))
            professions.on_turn_end(self, actor)
        self.tick_effects(actor)

    def tick_effects(self, actor):
        for bucket in ("reduce", "vulnerable", "amplify"):
            items = getattr(actor, bucket)
            for e in list(items):
                if 0 < e.turns and e.applied < self.action_count:
                    e.turns -= 1
                    if e.turns <= 0:
                        items.remove(e)
        for b in list(actor.buffs):
            if 0 < b["turns"] and b["applied"] < self.action_count:
                b["turns"] -= 1
                if b["turns"] <= 0:
                    actor.buffs.remove(b)

    def advance(self, max_steps=800):
        steps = 0
        while not self.over and steps < max_steps:
            steps += 1
            self.check_end()
            if self.over:
                break
            actor, inserted = self.next_actor()
            if actor is None:
                break
            if not inserted:
                self.time = max(self.time, actor.next_time)
            self.action_count += 1
            self.begin_turn(actor)
            if not actor.alive:
                continue
            if actor.extra.get("stun", 0) > 0:
                actor.extra["stun"] -= 1
                self.log_text(f"{actor.name} 处于昏迷，跳过本次行动")
                self.end_turn(actor)
                if not inserted:
                    actor.next_time = self.time + 1.0 / damage.effective_speed(actor)
                continue
            if actor.side == "player":
                self.pending = self.make_pending(actor)
                return
            self.enemy_act(actor, inserted)
        self.pending = None

    def check_end(self):
        if self.over:
            return True
        if not any(p.alive for p in self.players):
            self.over = True
            self.victory = False
            self.pending = None
            self.log_text("全员阵亡，战斗失败")
            return True
        if not any(e.alive for e in self.enemies):
            self.over = True
            self.victory = True
            self.pending = None
            self.log_text("敌人全部清除，战斗胜利")
            return True
        return False

    # ------------------------------------------------------------ 玩家行动
    def make_pending(self, actor):
        entries = []
        banned = self.pending_banned
        skill_ids = list(actor.skills)
        if actor.profession == "阵师" and "zhen_buzhen" not in skill_ids:
            skill_ids.append("zhen_buzhen")
        damage_specials = ("xiaoqian", "renjian", "baoyuan", "xueyuan", "gengjin",
                           "kanshui", "tianjian", "bamen")
        for sid in skill_ids:
            skill = catalog.get_skill(sid)
            usable, reason = self.skill_usable(actor, skill)
            entry = {
                "id": sid, "name": skill.name, "element": skill.element,
                "scope": skill.scope, "scopeN": skill.scope_n,
                "desc": skill.desc, "usable": usable,
                "cost": skill.cost, "gain": skill.gain, "timeCost": skill.time_cost,
            }
            if sid in banned:
                entry["usable"] = False
                entry["reason"] = "额外行动中禁用"
            if usable:
                has_damage = skill.phys_rate + skill.magic_rate > 0 or skill.special in damage_specials
                if has_damage and skill.scope not in ("ally", "ally_group", "ally_all", "self"):
                    entry.update(self.preview_skill(actor, skill))
            entries.append(entry)
        pending = {"actorId": actor.id, "skills": entries}
        if self.pending_extra > 0:
            pending["extra"] = True
            pending["remaining"] = self.pending_extra
        return pending

    def skill_usable(self, actor, skill):
        for key, value in skill.cost.items():
            amount = value
            if actor.passive == "quankai" and key == "拳罡":
                amount = math.ceil(value * 0.5)
            if actor.resources.get(key, 0) < amount:
                return False, f"{key}不足"
        sp = skill.special
        if sp in ("xiaoqian", "renjian") and actor.resources.get("剑气", 0) < 1:
            return False, "剑气不足"
        if sp == "xueyuan" and actor.resources.get("血海", 0) < 20:
            return False, "血海不足"
        if skill.scope in ("ally", "ally_group") and not self.players_alive():
            return False, "无友方目标"
        if skill.scope not in ("self", "ally_all", "ally_group", "ally") and not self.enemies_alive():
            return False, "无敌方目标"
        return True, ""

    def rates_for(self, actor, skill, spent=None):
        spent = spent or {}
        p = skill.phys_rate
        m = skill.magic_rate
        sp = skill.special
        if sp == "xiaoqian":
            p = m = spent.get("剑气", 0) * 0.0025
        elif sp == "renjian":
            qi = spent.get("剑气", actor.resources.get("剑气", 0))
            p = 0.25 + 0.001 * qi
            m = 0.50 + 0.001 * qi
        elif sp == "baoyuan":
            p = 0.50 + 0.12 * spent.get("拳罡", actor.resources.get("拳罡", 0))
        elif sp == "xueyuan":
            m = min(4.0, spent.get("血海", 0) / 20.0)
        elif sp in ("gengjin", "kanshui"):
            m = 0.80 if actor.resources.get("剑气", 0) >= 100 or spent.get("剑气") else 0.0
        return p, m

    def amp_for(self, actor, skill, spent):
        amp = 0.0
        if skill.special == "renjian":
            pct = actor.hp / max(1, actor.max_hp)
            if actor.extra.get("huaxue"):
                pct = min(1.0, actor.resources.get("血海", 0) / max(1, actor.max_hp))
            amp += 0.25 * pct
        if actor.profession == "刀客" and actor.passive == "dakai" and skill.cost.get("刀芒"):
            amp += 0.50
        return amp

    def coeff_override(self, actor):
        for p in self.players:
            if p.profession == "阵师" and p.passive == "hundun":
                if len(p.extra.get("arrays", [])) > 6:
                    return 1.50
        return None

    def preview_skill(self, actor, skill):
        enemies = self.enemies_alive()
        if not enemies:
            return {"previewDamage": 0}
        target = enemies[0]
        p, m = self.rates_for(actor, skill, self._preview_spent(actor, skill))
        amount, info = damage.damage_of(actor, target, p, m, skill.element,
                                        amp_extra=self.amp_for(actor, skill, {}),
                                        coeff_override=self.coeff_override(actor))
        return {"previewDamage": amount, "previewPhys": info["phys"],
                "previewMagic": info["magic"], "previewCoeff": info["coeff"]}

    def _preview_spent(self, actor, skill):
        sp = skill.special
        if sp == "xiaoqian":
            return {"剑气": min(500, actor.resources.get("剑气", 0))}
        if sp == "renjian":
            return {"剑气": actor.resources.get("剑气", 0)}
        if sp == "baoyuan":
            amt = actor.resources.get("拳罡", 0)
            return {"拳罡": math.ceil(amt * 0.5) if actor.passive == "quankai" else amt}
        if sp == "xueyuan":
            return {"血海": int(actor.resources.get("血海", 0) * 0.8)}
        return {}

    def submit(self, seq, actor_id, skill_id, target_id):
        if seq != self.seq:
            raise BattleError(409, "seq 不匹配，请重新拉取状态")
        if self.over:
            raise BattleError(409, "战斗已结束")
        if not self.pending or self.pending.get("actorId") != actor_id:
            raise BattleError(409, "当前不是该角色的行动回合")
        actor = self.get(actor_id)
        if not actor or not actor.alive:
            raise BattleError(400, "角色不可行动")
        if skill_id in self.pending_banned:
            raise BattleError(400, "该技能在额外行动中禁用")
        if skill_id not in actor.skills and not (actor.profession == "阵师" and skill_id == "zhen_buzhen"):
            raise BattleError(400, "技能不属于该角色")
        skill = catalog.get_skill(skill_id)
        usable, reason = self.skill_usable(actor, skill)
        if not usable:
            raise BattleError(400, reason)

        extra = self.pending_extra
        if extra > 0:
            self.action_count += 1

        self._resolve(actor, skill, target_id)

        if self.check_end():
            self.pending = None
            return

        if extra > 0:
            self.pending_extra -= 1
            if self.pending_extra > 0:
                self.seq += 1
                self.pending = self.make_pending(actor)
                return
            self.pending_banned = []
            self._finish_player_turn(actor, skill)
            return

        if self._yujian_extra:
            self._yujian_extra = False
            self.pending_extra = 2
            self.pending_banned = ["sword_yujian"]
            self.seq += 1
            self.pending = self.make_pending(actor)
            return

        self._finish_player_turn(actor, skill)

    def _finish_player_turn(self, actor, skill):
        if actor.alive:
            self.end_turn(actor)
            time_cost = skill.time_cost or max(0.7, min(2.0, skill.phys_rate + skill.magic_rate))
            for b in actor.buffs:
                if b["kind"] == "time_down":
                    time_cost -= b["value"]
            time_cost = max(0.3, time_cost)
            actor.next_time = self.time + time_cost / damage.effective_speed(actor)
        self.seq += 1
        self.advance()

    # ------------------------------------------------------------ 技能结算
    def _pay_costs(self, actor, skill, flags):
        sp = skill.special
        spent = {}
        res = actor.resources
        if sp in ("gengjin", "kanshui"):
            if res.get("剑气", 0) >= 100:
                res["剑气"] -= 100
                spent["剑气"] = 100
        elif sp == "xiaoqian":
            amt = min(500, res.get("剑气", 0))
            res["剑气"] = res.get("剑气", 0) - amt
            spent["剑气"] = amt
        elif sp == "renjian":
            amt = res.get("剑气", 0)
            res["剑气"] = 0
            spent["剑气"] = amt
        elif sp == "tianjian":
            if res.get("剑气", 0) > 400:
                res["剑气"] -= 150
                spent["剑气"] = 150
                flags["tianjian_extra"] = True
        elif sp == "baoyuan":
            amt = res.get("拳罡", 0)
            if actor.passive == "quankai":
                amt = math.ceil(amt * 0.5)
            res["拳罡"] = max(0, res.get("拳罡", 0) - amt)
            spent["拳罡"] = amt
        elif sp == "xueyuan":
            amt = int(res.get("血海", 0) * 0.8)
            res["血海"] = res.get("血海", 0) - amt
            spent["血海"] = amt
        else:
            for key, value in skill.cost.items():
                amt = value
                if actor.passive == "quankai" and key == "拳罡":
                    amt = math.ceil(value * 0.5)
                amt = min(amt, res.get(key, 0))
                res[key] = res.get(key, 0) - amt
                spent[key] = amt

        if actor.passive == "jiangu" and spent.get("剑气"):
            res["剑气"] = min(professions.cap_of(actor, "剑气"),
                              res.get("剑气", 0) + math.ceil(spent["剑气"] * 0.25))

        if actor.profession == "刀客" and actor.passive == "dakai" and spent.get("刀芒"):
            extra = math.ceil(spent["刀芒"] * 0.5)
            if res.get("刀芒", 0) >= extra:
                res["刀芒"] -= extra
                spent["刀芒"] += extra
                flags["dakai"] = True

        if actor.profession == "血御" and actor.passive == "feixue" and spent.get("血海"):
            if res.get("血海", 0) >= 1000:
                res["血海"] -= 1000
                spent["血海"] += 1000
                flags["feixue"] = True
        return spent

    def _resolve(self, actor, skill, target_id):
        flags = {}
        qi_before = actor.resources.get("剑气", 0)
        blood_before = actor.resources.get("血海", 0)
        spent = self._pay_costs(actor, skill, flags)
        p_rate, m_rate = self.rates_for(actor, skill, spent)
        if skill.special in ("gengjin", "kanshui") and not spent.get("剑气"):
            p_rate, m_rate = skill.phys_rate, 0.0
        amp = self.amp_for(actor, skill, spent)
        coeff = self.coeff_override(actor)
        total = 0
        special = skill.special

        # 目标
        targets = self._targets(actor, skill, target_id)

        if special == "yujian":
            for t, decay in targets:
                amount, _ = damage.damage_of(actor, t, p_rate * decay, m_rate * decay,
                                             skill.element, amp_extra=amp, coeff_override=coeff)
                total += self.deal_damage(t, amount, actor, skill.element)
            if qi_before < 500:
                self.gain_res(actor, "剑气", 200)
                self.add_buff(actor, "御剑加速", "speed", 0.50, 1)
                self.log_text("御剑：获得200剑气，速度提升50%")
            else:
                actor.resources["剑气"] = max(0, actor.resources.get("剑气", 0) - 500)
                self._yujian_extra = True
                self.log_text("御剑：消耗500剑气，获得2次额外行动")
        elif special == "ningxue":
            blood = actor.resources.get("血海", 0)
            gain = math.ceil(blood * 0.20)
            actor.resources["血海"] = min(professions.cap_of(actor, "血海"), blood + gain)
            self.log_text(f"凝血术：恢复{gain}点血海")
        elif special in ("yi_miao", "yi_nang", "yi_xuan"):
            heal = damage.ceil(damage.effective_stat(actor, "ling") * m_rate)
            for t, _ in targets:
                self.heal_unit(t, heal)
            self.log_text(f"{skill.name}：为友方各恢复 {heal} 点生命")
        elif special == "renxin":
            pass
        else:
            for t, decay in targets:
                amount, info = damage.damage_of(actor, t, p_rate * decay, m_rate * decay,
                                               skill.element, amp_extra=amp, coeff_override=coeff)
                if amount <= 0:
                    continue
                hp_loss = self.deal_damage(t, amount, actor, skill.element)
                total += amount
                coeff_text = ""
                if info["coeff"] != 1.0 and t.side == "enemy":
                    coeff_text = f"（{skill.element}克{t.element} ×{info['coeff']}）"
                self.log_text(f"{actor.name} 使用 {skill.name}，对 {t.name} 造成 {amount} 点伤害{coeff_text}")

        # 天剑追加段
        if flags.get("tianjian_extra"):
            enemies = self.enemies_alive()
            if enemies:
                main = self.get(target_id) if self.get(target_id) and self.get(target_id).alive else enemies[0]
                for t, decay in self.splash_targets(main, 1):
                    amount, _ = damage.damage_of(actor, t, 0.0, 1.00 * decay, "阳",
                                                 amp_extra=amp, coeff_override=coeff)
                    self.deal_damage(t, amount, actor, "阳")
                    total += amount
                self.log_text("天剑：追加100%阳属性法伤（溅射1）")

        # 透骨崩
        if skill.special == "jingmai" and targets:
            for t, _ in targets:
                if t.alive:
                    self.add_effect(t, "vulnerable", "经脉断裂", 0.15, 1)
                    self.log_text(f"透骨崩：{t.name} 获得经脉断裂（受伤+15%）")

        # 血渊护盾
        if special == "xueyuan" and spent.get("血海", 0) > 5000:
            shield = math.ceil((spent["血海"] - 5000) * 0.25)
            actor.shield += shield
            actor.extra["temp_shield"] = True
            self.log_text(f"血渊：超过5000的血海按25%转化，获得{shield}护盾")

        # 沸血追加
        if flags.get("feixue") and targets:
            t = targets[0][0]
            amount, _ = damage.damage_of(actor, t, 0.0, 1.10, "阴", amp_extra=amp, coeff_override=coeff)
            total += self.deal_damage(t, amount, actor, "阴")
            self.log_text(f"沸血：追加110%阴属性法伤，造成 {amount} 点伤害")

        professions.on_skill(self, actor, skill, [t for t, _ in targets], spent, total)

        # 资源获取
        for key, value in skill.gain.items():
            self.gain_res(actor, key, value)

        if spent.get("剑气") and actor.passive == "jianxin":
            actor.extra["overflow"] = 0

    def _targets(self, actor, skill, target_id):
        scope = skill.scope
        if scope == "self":
            return [(actor, 1.0)]
        if scope == "ally_all":
            return [(p, 1.0) for p in self.players_alive()]
        if scope == "ally_group":
            allies = [p for p in self.players_alive()]
            idx = next((i for i, p in enumerate(allies) if p.id == target_id), 0)
            n = skill.scope_n
            sel = allies[max(0, idx - n): idx + n + 1]
            return [(p, 1.0) for p in (sel or allies[:1])]
        if scope == "ally":
            ally = self.get(target_id)
            if not ally or ally.side != "player" or not ally.alive:
                allies = self.players_alive()
                ally = allies[0] if allies else actor
            return [(ally, 1.0)]
        enemies = self.enemies_alive()
        if not enemies:
            return []
        if scope in ("all", "enemy_all"):
            return [(e, 1.0) for e in enemies]
        main = self.get(target_id)
        if not main or main.side != "enemy" or not main.alive:
            main = enemies[0]
        if scope == "single":
            return [(main, 1.0)]
        if scope == "group":
            idx = enemies.index(main)
            n = skill.scope_n
            return [(e, 1.0) for e in enemies[max(0, idx - n): idx + n + 1]]
        if scope == "splash":
            return self.splash_targets(main, skill.scope_n)
        return [(main, 1.0)]

    def splash_targets(self, main, n):
        enemies = self.enemies_alive()
        if main not in enemies:
            return [(e, 1.0) for e in enemies[:1]]
        idx = enemies.index(main)
        out = []
        for i, e in enumerate(enemies):
            d = abs(i - idx)
            if d > n:
                continue
            decay = 1.0 if d == 0 else (0.75 if d == 1 else 0.5)
            out.append((e, decay))
        return out

    def extra_hit(self, actor, main, phys, magic, element, splashes=0, tag=""):
        for t, decay in self.splash_targets(main, splashes):
            amount, _ = damage.damage_of(actor, t, phys * decay, magic * decay, element,
                                         coeff_override=self.coeff_override(actor))
            self.deal_damage(t, amount, actor, element)
        if tag:
            self.log_text(f"{tag}：对 {main.name} 及其周围造成伤害")

    # ------------------------------------------------------------ 敌人行动
    def _enemy_targets(self, scope, n, main):
        players = self.players_alive()
        if not players:
            return []
        if scope == "all":
            return [(p, 1.0) for p in players]
        if main not in players:
            main = players[0]
        idx = players.index(main)
        if scope == "single":
            return [(main, 1.0)]
        if scope == "group":
            return [(p, 1.0) for p in players[max(0, idx - n): idx + n + 1]]
        return [(main, 1.0)]

    def enemy_act(self, actor, inserted=False):
        intent = actor.intent or {}
        if not intent:
            enemy_mod.decide(self, actor)
            intent = actor.intent or {}
        action = intent.get("action", "skip")
        time_cost = intent.get("timeCost", 1.0)

        if action == "attack":
            self._enemy_attack(actor, intent)
        elif action == "defend":
            actor.shield += int(intent.get("shield", 0))
            actor.extra["temp_shield"] = True
            self.log_text(f"{actor.name} 进入防御，获得 {intent.get('shield', 0)} 护盾")
        elif action == "charge":
            actor.shield += int(intent.get("shield", 0))
            actor.extra["temp_shield"] = True
            actor.extra["charging"] = True
            actor.extra["charge_boost"] = intent.get("boost", 0.40)
            self.log_text(f"{actor.name} 开始蓄力，获得 {intent.get('shield', 0)} 护盾与+40%增伤")
        elif action == "summon":
            self.summon_puppets(actor, intent.get("count", 4), intent.get("puppetStage", 2))
        else:
            self.log_text(f"{actor.name} {intent.get('text', '按兵不动')}")

        if self.over:
            return
        self.end_turn(actor)
        if not inserted:
            actor.next_time = self.time + time_cost / damage.effective_speed(actor)
        if actor.alive and not self.over:
            enemy_mod.decide(self, actor)

    def _enemy_attack(self, actor, intent):
        main = self.get(intent.get("targetId"))
        players = self.players_alive()
        if not players:
            return
        if not main or not main.alive:
            main = players[0]
        targets = self._enemy_targets(intent.get("scope", "single"), intent.get("n", 0), main)
        boost = actor.extra.pop("charge_boost", 0.0) if actor.extra.get("charging") else 0.0
        actor.extra["charging"] = False
        total = 0
        for t, decay in targets:
            amount = damage.enemy_damage_of(actor, t, intent.get("rate", 1.0) * decay, boost)
            self.deal_damage(t, amount, actor)
            total += amount
            self.log_text(f"{actor.name} 使用 {intent.get('name', '攻击')}，对 {t.name} 造成 {amount} 点伤害")

        second = intent.get("secondTargetId")
        if second:
            t2 = self.get(second)
            if t2 and t2.alive:
                amount = damage.enemy_damage_of(actor, t2, intent.get("rate", 1.0), boost)
                self.deal_damage(t2, amount, actor)
                self.log_text(f"{actor.name} 的第二段攻击命中 {t2.name}，造成 {amount} 点伤害")

        effect = intent.get("effect")
        if effect:
            kind = effect.get("kind")
            if kind == "weaken":
                self.add_buff(main, "削弱", "damage_out", -effect.get("value", 0.10), effect.get("turns", 2))
            elif kind == "slow":
                self.add_buff(main, "减速", "speed", -effect.get("value", 0.15), effect.get("turns", 2))
            elif kind == "shield":
                actor.shield += math.ceil(actor.max_hp * effect.get("value", 0.08))
            elif kind == "drain":
                self.heal_unit(actor, int(total * effect.get("value", 0.6)))

        # 合击：存活部下同时攻击，不消耗部下行动
        if actor.template == "合击":
            for m in self.enemies_alive():
                if m is actor or m.extra.get("puppet"):
                    continue
                if not m.enemy_skills:
                    continue
                rate = m.enemy_skills[0]["rate"]
                amount = damage.enemy_damage_of(m, main, rate * 0.6)
                self.deal_damage(main, amount, m)
                self.log_text(f"合击：{m.name} 协击 {main.name}，造成 {amount} 点伤害")
                if not main.alive:
                    break

    def summon_puppets(self, boss, count, stage):
        seq = boss.extra.get("puppet_seq", 0) + 1
        boss.extra["puppet_seq"] = seq
        hp = math.ceil(boss.max_hp * (0.025 if stage == 2 else 0.01))
        atk = math.ceil(boss.qi * 0.8)
        from . import rng as rng_mod
        for i in range(count):
            p = Actor(id=f"pup{seq}_{i}", side="enemy", name="傀儡", element="调和",
                      base_hp=hp, max_hp=hp, hp=hp, qi=atk, ling=0,
                      base_speed=100, speed=100, slot=90 + i,
                      extra={"puppet": True, "puppet_rate": 0.5 if stage == 2 else 0.2,
                             "seed": rng_mod.derive(boss.extra["seed"], 0x50 + i * 7 + stage),
                             "decisions": 0})
            p.next_time = self.time + 0.4
            self.enemies.append(p)
            self.actors.append(p)
            enemy_mod.decide_puppet(self, p)
        self._sync_puppets()
        self.log_text(f"{boss.name} 召唤 {count} 只傀儡")

    # ------------------------------------------------------------ 辅助同步
    def attach_gu(self, host, gtype, owner):
        host.extra.setdefault("gu", []).append({
            "type": gtype, "turns": 5, "ling": damage.effective_stat(owner, "ling"),
            "qi": damage.effective_stat(owner, "qi"),
        })
        host.max_hp = damage.max_hp_of(host)
        self.sync_gu(host)

    def sync_gu(self, host):
        host.vulnerable = [e for e in host.vulnerable if not e.key.startswith("蛊:")]
        host.buffs = [b for b in host.buffs if b.get("tag") != "gu"]
        for g in host.extra.get("gu", []):
            t = g["type"]
            if t == "腐血蛊":
                host.vulnerable.append(Effect("蛊:腐血蛊", 0.10, -1, self.action_count))
            elif t == "缚足蛊":
                host.buffs.append({"name": "缚足蛊", "kind": "speed", "value": -0.20,
                                   "turns": -1, "applied": self.action_count, "tag": "gu"})
            elif t == "蚀骨蛊":
                host.buffs.append({"name": "蚀骨蛊", "kind": "attack_down", "value": 0.15,
                                   "turns": -1, "applied": self.action_count, "tag": "gu"})
        host.max_hp = damage.max_hp_of(host)

    def sync_plots(self, enemy):
        enemy.vulnerable = [e for e in enemy.vulnerable if not e.key.startswith("谋划")]
        plots = enemy.extra.get("plots", [])
        if plots:
            enemy.vulnerable.append(Effect("谋划·孙子兵法", 0.10 * len(plots), -1, self.action_count))

    def add_array(self, owner, key, name, turns):
        arrays = owner.extra.setdefault("arrays", [])
        for arr in arrays:
            if arr["key"] == key:
                arr["turns"] = max(arr["turns"], turns)
                self.refresh_arrays(owner)
                return
        arrays.append({"key": key, "name": name, "turns": turns})
        self.refresh_arrays(owner)
        self.log_text(f"{owner.name} 布置 {name}（{turns} 回合）")

    def refresh_arrays(self, owner):
        for p in self.players:
            p.buffs = [b for b in p.buffs if b.get("tag") != "array"]
            for key in ("huichun", "douzhuan", "sancai"):
                p.extra.pop("array_" + key, None)
        for e in self.enemies:
            e.buffs = [b for b in e.buffs if b.get("tag") != "array"]
        for arr in owner.extra.get("arrays", []):
            key = arr["key"]
            if key == "mihun":
                for e in self.enemies_alive():
                    e.buffs.append({"name": "迷魂阵", "kind": "speed", "value": -0.10,
                                    "turns": -1, "applied": self.action_count, "tag": "array"})
            elif key == "juling":
                for p in self.players_alive():
                    p.buffs.append({"name": "聚灵阵", "kind": "ling_pct", "value": 0.25,
                                    "turns": -1, "applied": self.action_count, "tag": "array"})
            elif key == "shaji":
                for p in self.players_alive():
                    p.buffs.append({"name": "杀机阵", "kind": "damage_out", "value": 0.10,
                                    "turns": -1, "applied": self.action_count, "tag": "array"})
            elif key == "huichun":
                for p in self.players_alive():
                    p.buffs.append({"name": "回春阵", "kind": "heal_lost", "value": 0.25,
                                    "turns": -1, "applied": self.action_count, "tag": "array"})
            elif key == "douzhuan":
                for p in self.players_alive():
                    p.buffs.append({"name": "斗转星移阵", "kind": "lifesteal", "value": 0.20,
                                    "turns": -1, "applied": self.action_count, "tag": "array"})
            elif key == "sancai":
                for p in self.players_alive():
                    p.buffs.append({"name": "三才阵", "kind": "reduce", "value": 0.10,
                                    "turns": -1, "applied": self.action_count, "tag": "array"})
            elif key == "zhenji":
                pass
        # 医者/其他 buff 已重建，清理无主 buff 由 tick 负责

    # ------------------------------------------------------------ 序列化
    def actor_dict(self, a):
        return {
            "id": a.id, "side": a.side, "name": a.name,
            "profession": a.profession, "element": a.element,
            "hp": a.hp, "maxHp": a.max_hp, "shield": a.shield,
            "qi": damage.effective_stat(a, "qi"), "ling": damage.effective_stat(a, "ling"),
            "speed": round(damage.effective_speed(a), 1),
            "damageReduce": round(damage.total_reduce(a), 3),
            "vulnerable": [e.to_dict() for e in a.vulnerable],
            "amplify": [e.to_dict() for e in a.amplify],
            "buffs": [{"name": b["name"], "kind": b["kind"], "value": b["value"], "turns": b["turns"]}
                      for b in a.buffs],
            "resources": {k: v for k, v in a.resources.items()},
            "alive": a.alive,
            "intent": a.intent,
            "personality": a.personality, "template": a.template,
            "skills": a.skills, "passive": a.passive,
            "slot": a.slot,
        }

    def timeline(self):
        alive = [a for a in self.actors if a.alive]
        ordered = sorted(alive, key=lambda a: (a.next_time, -a.speed, a.slot))
        out = []
        for a in ordered[:8]:
            out.append({"actorId": a.id, "name": a.name, "side": a.side,
                        "at": round(a.next_time, 3)})
        for aid in self.insert_queue:
            a = self.get(aid)
            if a and a.alive:
                out.insert(0, {"actorId": a.id, "name": a.name, "side": a.side,
                               "at": round(self.time, 3), "inserted": True})
        return out

    def state(self):
        return {
            "seq": self.seq,
            "time": round(self.time, 4),
            "wave": self.wave,
            "timeline": self.timeline(),
            "actors": [self.actor_dict(a) for a in self.actors if a.alive],
            "pending": self.pending,
            "log": self.log[-60:],
            "over": self.over,
            "victory": self.victory,
        }
