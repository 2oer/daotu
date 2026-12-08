"""肉鸽流程状态机（thought.md 八）。"""
import copy
import json
import math
import os

from . import catalog, damage, rng
from .engine import Engine
from .models import Actor

DATA_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
SNAPSHOT_FILE = os.path.join(DATA_DIR, "snapshots.json")

BOSS_ELEMENT = {
    "饕餮": "阴", "狻猊": "阳", "螭吻": "阴", "梼杌": "阴", "蒲牢": "阳",
    "混沌": "阴", "狴犴": "阳", "穷奇": "阳", "睚眦": "阴",
}


def difficulty_label(d):
    if d <= 1.05:
        return "轻易"
    if d <= 1.25:
        return "普通"
    return "严峻"


class RunError(Exception):
    def __init__(self, code, message):
        super().__init__(message)
        self.code = code
        self.message = message


class Run:
    def __init__(self, run_id, mode="normal", seed=None, income=3.0,
                 initial_stones=0, snapshot_id=None):
        self.id = run_id
        self.mode = mode
        self.seed = int(seed) if seed is not None else int.from_bytes(os.urandom(8), "big")
        self.income = float(income)
        self.stones = int(initial_stones)
        self.wave = 1
        self.phase = "team"
        self.team = []
        self.team_snapshot = []
        self.plan = None
        self.route = None
        self.auction = None
        self.auction_count = 0
        self.result = None
        self.next_kind = None
        self.last_cleared = 0
        self.engine = None
        self.battle_seed = None
        self.final_wave = None
        # 每轮抽 4 个头目，同一轮内不重复
        boss_seed = rng.derive(self.seed, 0x77)
        pool = list(catalog.BOSSES.keys())
        self.boss_order = []
        for i in range(4):
            idx = rng.index(boss_seed, i, len(pool))
            self.boss_order.append(pool.pop(idx))

    # ------------------------------------------------------------ 通用
    def is_boss_wave(self, w):
        if self.mode == "normal" and w == 21:
            return False
        return w % 5 == 0

    def is_final_wave(self, w):
        return self.mode == "normal" and w == 21

    def reward_of(self, wave, difficulty):
        return math.ceil(200 * wave * (self.income ** difficulty))

    # ------------------------------------------------------------ 组队
    def set_team(self, professions):
        if len(professions) != 4:
            raise RunError(400, "出战队伍固定 4 人")
        if len(set(professions)) != 4:
            raise RunError(400, "同一职业不可重复")
        for prof in professions:
            if prof not in catalog.PROFESSIONS:
                raise RunError(400, f"未知职业 {prof}")
        self.team = [self._build_player(prof, i) for i, prof in enumerate(professions)]
        self.phase = "loadout"
        return self.team_panels()

    def _build_player(self, prof, slot):
        p = catalog.PROFESSIONS[prof]
        actor = Actor(
            id=f"p{slot + 1}", side="player", name=prof, profession=prof,
            base_hp=p["hp"], max_hp=p["hp"], hp=p["hp"], qi=p["qi"], ling=p["ling"],
            base_speed=p["speed"], speed=p["speed"], slot=slot,
            resources={p["resource"]: 0},
            skills=p["skills"][:4], passive=p["passives"][0],
        )
        return actor

    def set_loadout(self, loadouts):
        if not self.team:
            raise RunError(400, "尚未组队")
        for item in loadouts:
            actor = next((a for a in self.team if a.id == item.get("actorId")), None)
            if actor is None:
                raise RunError(400, "角色不存在")
            pool = catalog.PROFESSIONS[actor.profession]
            actives = item.get("skills") or []
            if len(actives) != 4 or len(set(actives)) != 4:
                raise RunError(400, "主动技能需选 4 个且不重复")
            for sid in actives:
                if sid not in pool["skills"]:
                    raise RunError(400, f"{sid} 不属于 {actor.profession}")
            passive = item.get("passive") or pool["passives"][0]
            if passive not in pool["passives"]:
                raise RunError(400, f"{passive} 不属于 {actor.profession}")
            actor.skills = list(actives)
            actor.passive = passive
        self.phase = "prep"
        return self.team_panels()

    # ------------------------------------------------------------ 波次生成
    def _wave_seed(self, wave):
        return rng.derive(self.seed, 0x100 + wave)

    def _monster_info(self, m, wave, difficulty, personality, seed):
        hp = math.ceil(m["hp"] * (1 + 0.065 * (wave - 1)) * difficulty)
        atk = math.ceil(m["atk"] * (1 + 0.055 * (wave - 1)) *
                        min(1 + (difficulty - 1) * 0.5, 1.35))
        spd = math.ceil(m["speed"] * (1 + 0.010 * (wave - 1)))
        return {"key": m["key"], "name": m["name"], "element": m["element"],
                "hp": hp, "atk": atk, "speed": spd, "personality": personality,
                "template": "普通", "role": m["role"]}

    def _normal_plan(self, wave, difficulty, count, salt=0):
        seed = rng.derive(self._wave_seed(wave), 0x30 + salt)
        monsters = []
        personalities = ["胆小", "嗜血", "狡诈"]
        for i in range(count):
            m = catalog.MONSTERS[rng.index(seed, 100 + i, len(catalog.MONSTERS))]
            pidx = rng.pick(seed, 200 + i, [math.ceil(x * 1000) for x in m["p"]])
            monsters.append(self._monster_info(m, wave, difficulty, personalities[pidx], seed))
        return {"kind": "normal", "wave": wave, "difficulty": round(difficulty, 2),
                "label": difficulty_label(difficulty),
                "reward": self.reward_of(wave, difficulty), "enemies": monsters}

    def _boss_plan(self, wave):
        n = wave // 5 - 1
        name = self.boss_order[n % 4]
        info = catalog.BOSSES[name]
        template = info["template"]
        tm = catalog.TEMPLATE_MULT[template]
        hp = math.ceil(14000 * (1.15 ** n) * (1 + 0.08 * n)) * tm["hp"] * info.get("hp", 1.0)
        atk = math.ceil(640 * (1.15 ** n) * (1 + 0.04 * n)) * tm["atk"] * info.get("atk", 1.0)
        spd = math.ceil(95 * (1 + 0.02 * n)) * tm["speed"]
        boss = {
            "key": f"boss_{name}", "name": name, "element": BOSS_ELEMENT.get(name, "阴"),
            "hp": math.ceil(hp), "atk": math.ceil(atk), "speed": math.ceil(spd),
            "personality": "狡诈", "template": template, "role": f"头目 · {template}",
            "reduce": info.get("reduce", 0.0), "boss": True,
        }
        enemies = [boss]
        count = tm["minions"]
        if count:
            seed = rng.derive(self._wave_seed(wave), 0x51)
            minion_hp = math.ceil(boss["hp"] * 0.20)
            minion_atk = math.ceil(boss["atk"] * 0.60)
            for i in range(count):
                m = catalog.MONSTERS[rng.index(seed, i, len(catalog.MONSTERS))]
                pidx = rng.pick(seed, 50 + i, [math.ceil(x * 1000) for x in m["p"]])
                enemies.append({
                    "key": m["key"], "name": m["name"], "element": m["element"],
                    "hp": minion_hp, "atk": minion_atk, "speed": m["speed"],
                    "personality": ["胆小", "嗜血", "狡诈"][pidx],
                    "template": "普通", "role": "部下",
                })
        return {"kind": "boss", "wave": wave, "difficulty": 2.0, "label": "头目",
                "reward": self.reward_of(wave, 2.0), "enemies": enemies,
                "bossName": name, "template": template}

    def _final_plan(self):
        hp = math.ceil(30000 * (1.15 ** 4))
        atk = math.ceil(700 * (1.15 ** 4))
        boss = {
            "key": "final", "name": "劫主", "element": "阴",
            "hp": hp, "atk": atk, "speed": 66, "personality": "狡诈",
            "template": "最终", "role": "最终头目", "boss": True, "final": True,
        }
        return {"kind": "final", "wave": 21, "difficulty": 2.0, "label": "最终",
                "reward": self.reward_of(21, 2.0), "enemies": [boss]}

    def ensure_plan(self):
        if self.plan is not None:
            return self.plan
        if self.is_final_wave(self.wave):
            self.plan = self._final_plan()
        elif self.is_boss_wave(self.wave):
            self.plan = self._boss_plan(self.wave)
        else:
            self.plan = self._normal_plan(self.wave, 1.0, 4)
        return self.plan

    def preview(self):
        plan = self.ensure_plan()
        if self.phase in ("team", "loadout", "title"):
            self.phase = "prep"
        return {
            "wave": self.wave, "difficulty": plan["difficulty"], "label": plan["label"],
            "reward": plan["reward"], "kind": plan["kind"],
            "bossName": plan.get("bossName"), "template": plan.get("template"),
            "enemies": [{
                "name": e["name"], "element": e["element"], "hp": e["hp"],
                "atk": e["atk"], "speed": e["speed"], "personality": e["personality"],
                "role": e["role"],
            } for e in plan["enemies"]],
            "team": self.team_panels(),
        }

    # ------------------------------------------------------------ 战斗
    def start_battle(self):
        if not self.team:
            raise RunError(400, "尚未组队")
        plan = self.ensure_plan()
        players = copy.deepcopy(self.team)
        for p in players:
            prof = catalog.PROFESSIONS[p.profession]
            p.resources = {prof["resource"]: 0}
            p.reduce = []
            p.vulnerable = []
            p.amplify = []
            p.buffs = []
            p.shield = 0
            p.intent = None
            p.extra = {}
            p.next_time = 0.0
            p.hp = max(1, p.hp)
            p.alive = True
            p.max_hp = damage.max_hp_of(p)
            p.hp = min(p.hp, p.max_hp)
        enemies = [self._build_enemy(info, i, self._wave_seed(self.wave))
                   for i, info in enumerate(plan["enemies"])]
        self.battle_seed = self._wave_seed(self.wave)
        self.engine = Engine(players, enemies, self.battle_seed, self.wave, self.mode)
        self.engine.advance()
        self.phase = "battle"
        self.result = None
        self.next_kind = None
        self.team_snapshot = copy.deepcopy(self.team)
        return self.engine.state()

    def _build_enemy(self, info, idx, wave_seed):
        e = Actor(
            id=f"e{idx + 1}", side="enemy", name=info["name"], element=info["element"],
            base_hp=info["hp"], max_hp=info["hp"], hp=info["hp"],
            qi=info["atk"], ling=0, base_speed=info["speed"], speed=info["speed"],
            slot=idx, personality=info["personality"], template=info["template"],
            monster_key=info["key"],
            reduce=[], extra={"seed": rng.derive(wave_seed, 0x10 + idx), "decisions": 0},
        )
        if info.get("reduce"):
            from .models import Effect
            e.reduce.append(Effect("天生减伤", info["reduce"], -1))
        if info.get("final"):
            e.extra.update({"final": True, "boss": True, "stage": 1,
                            "base_speed": 66, "charged": False})
            e.enemy_skills = list(catalog.BOSS_GENERIC_SKILLS)
        elif info.get("boss"):
            e.extra["boss"] = True
            e.enemy_skills = list(catalog.BOSS_GENERIC_SKILLS)
            if info["name"] in ("螭吻", "混沌"):
                e.extra["element_switch"] = True
        else:
            e.enemy_skills = list(catalog.ENEMY_SKILLS.get(info["key"], []))
        return e

    def submit(self, seq, actor_id, skill_id, target_id):
        if not self.engine or self.phase != "battle":
            raise RunError(400, "当前不在战斗中")
        self.engine.submit(seq, actor_id, skill_id, target_id)
        if self.engine.over:
            self._finish_battle()
        return self.battle_payload()

    def battle_payload(self):
        return {"state": self.engine.state(), "run": self.summary(), "result": self.result}

    def _finish_battle(self):
        engine = self.engine
        if engine.victory:
            cleared = self.wave
            reward = self.ensure_plan()["reward"]
            self.stones += reward
            self._after_victory(cleared)
            self.last_cleared = cleared
            self.result = {
                "victory": True, "wave": cleared, "reward": reward,
                "stones": self.stones,
                "dead": [p.name for p in engine.players if not p.alive],
            }
        else:
            self.last_cleared = self.wave
            self.result = {"victory": False, "wave": self.wave, "reward": 0,
                           "stones": self.stones}
        self.phase = "result"

    def _after_victory(self, cleared):
        engine = self.engine
        for actor in self.team:
            source = next((p for p in engine.players if p.id == actor.id), None)
            if source is None:
                continue
            if not source.alive:
                if source.extra.get("huaxue"):
                    actor.hp = 1
                    actor.extra["huaxue_hp"] = 1
                else:
                    actor.hp = 1
            else:
                actor.hp = min(actor.max_hp, doctor_heal(source))
            actor.hp = max(1, actor.hp)
        # 灵丹剩余波数 −1
        self._tick_pills()
        if cleared == 21 and self.mode == "normal":
            self.next_kind = "snapshot"
        elif cleared in (5, 10, 15, 20) or (self.mode == "endless" and cleared % 5 == 0):
            self.next_kind = "auction"
        elif self.is_boss_wave(cleared + 1) or self.is_final_wave(cleared + 1):
            self.next_kind = "prep"
        else:
            self.next_kind = "route"

    def _tick_pills(self):
        for actor in self.team:
            pills = actor.extra.get("pills", [])
            for pill in pills:
                pill["waves"] -= 1
            actor.extra["pills"] = [p for p in pills if p["waves"] > 0]
            self._rebuild_percent(actor)

    def _rebuild_percent(self, actor):
        actor.percent_bonus = {}
        for pill in actor.extra.get("pills", []):
            actor.percent_bonus[pill["stat"]] = \
                actor.percent_bonus.get(pill["stat"], 0) + pill["value"]

    def restart_battle(self):
        if not self.team_snapshot:
            raise RunError(400, "没有可重启的战斗")
        self.team = copy.deepcopy(self.team_snapshot)
        self.engine = None
        self.result = None
        return self.start_battle()

    def abandon(self):
        self.final_wave = self.last_cleared if self.last_cleared else max(0, self.wave - 1)
        self.phase = "snapshot"
        return {"finalWave": self.final_wave, "team": self.team_panels()}

    # ------------------------------------------------------------ 流程推进
    def continue_after_result(self):
        if self.phase != "result":
            return self.summary()
        if not self.result or not self.result.get("victory"):
            return self.summary()
        cleared = self.last_cleared
        if self.next_kind == "snapshot":
            self.wave = cleared
            self.phase = "snapshot"
            return self.summary()
        self.wave = cleared + 1
        self.plan = None
        self.route = None
        if self.next_kind == "auction":
            self.open_auction()
        elif self.next_kind == "route":
            self.generate_route()
            self.phase = "route"
        else:
            self.phase = "prep"
        return self.summary()

    def generate_route(self):
        seed = rng.derive(self.seed, 0x01 + self.wave * 131)
        options = []
        for i in range(3):
            difficulty = 0.90 + rng.uniform(seed, 3 * i) * 0.50
            count = 3 + rng.index(seed, 3 * i + 1, 4)
            options.append(self._normal_plan(self.wave, round(difficulty, 2), count, salt=i + 1))
        self.route = options

    def choose_route(self, index):
        if not self.route:
            raise RunError(400, "当前没有可选路线")
        if not isinstance(index, int) or index < 0 or index >= len(self.route):
            raise RunError(400, "路线序号越界")
        self.plan = self.route[index]
        self.route = None
        self.phase = "prep"
        return self.preview()

    # ------------------------------------------------------------ 拍卖会
    def open_auction(self):
        self.auction_count += 1
        tier = catalog.AUCTION_TIER.get(min(self.auction_count, 4), 3)
        seed = rng.derive(self.seed, 0x02 + self.auction_count * 197)
        goods = []
        for i in range(4):
            stat = ["hp", "qi", "ling"][rng.index(seed, 10 + i, 3)]
            goods.append(self._make_item("pill", stat, tier, i, seed, 10 + i))
        for i in range(4):
            stat = ["hp", "qi", "ling"][rng.index(seed, 20 + i, 3)]
            goods.append(self._make_item("artifact", stat, tier, i, seed, 20 + i))
        self.auction = {"tier": tier, "goods": goods, "refreshLeft": 1}
        self.phase = "auction"
        return self.auction

    def _make_item(self, kind, stat, tier, idx, seed, salt):
        spec = catalog.ITEM_DEFS[kind][stat]
        r = rng.uniform(seed, 100 + salt)
        price = math.ceil(spec["price"][tier] * (0.75 + 0.75 * r))
        item = {
            "id": f"i{self.auction_count}_{kind}_{idx}",
            "kind": kind, "stat": stat, "tier": tier,
            "name": spec["name"], "value": spec["values"][tier], "price": price,
            "sold": False,
        }
        if kind == "pill":
            item["waves"] = spec["waves"][tier]
        return item

    def buy(self, item_id, member_id=None):
        if not self.auction:
            raise RunError(400, "当前不在拍卖会")
        item = next((g for g in self.auction["goods"] if g["id"] == item_id), None)
        if not item or item["sold"]:
            raise RunError(400, "商品不存在或已售出")
        if self.stones < item["price"]:
            raise RunError(400, "灵石不足")
        member = next((m for m in self.team if m.id == member_id), None) if member_id else None
        if member is None:
            member = self.team[0] if self.team else None
        if member is None:
            raise RunError(400, "没有可强化的角色")
        if item["kind"] == "artifact":
            member.flat_bonus[item["stat"]] = member.flat_bonus.get(item["stat"], 0) + item["value"]
            member.max_hp = damage.max_hp_of(member)
            member.hp = min(member.hp, member.max_hp)
        else:
            pill = {"stat": item["stat"], "value": item["value"], "waves": item["waves"],
                    "name": item["name"], "tier": item["tier"]}
            member.extra.setdefault("pills", []).append(pill)
            self._rebuild_percent(member)
            member.max_hp = damage.max_hp_of(member)
        self.stones -= item["price"]
        item["sold"] = True
        return self.auction_payload()

    def refresh(self):
        if not self.auction:
            raise RunError(400, "当前不在拍卖会")
        if self.auction["refreshLeft"] <= 0:
            raise RunError(400, "刷新次数已用尽")
        self.auction["refreshLeft"] -= 1
        seed = rng.derive(self.seed, 0x02 + self.auction_count * 197 + 999)
        goods = []
        for g in self.auction["goods"]:
            if g["sold"]:
                goods.append(g)
            else:
                idx = len(goods)
                goods.append(self._make_item(g["kind"], g["stat"], g["tier"], idx, seed, idx))
        self.auction["goods"] = goods
        return self.auction_payload()

    def leave_auction(self):
        if not self.auction:
            raise RunError(400, "当前不在拍卖会")
        for m in self.team:
            m.hp = m.max_hp
            m.extra.pop("huaxue_hp", None)
            m.reduce = []
            m.vulnerable = []
            m.amplify = []
            m.buffs = []
            m.alive = True
        self.auction = None
        if self.is_final_wave(self.wave) or self.is_boss_wave(self.wave):
            self.phase = "prep"
        else:
            self.plan = None
            self.generate_route()
            self.phase = "route"
        return self.summary()

    def auction_payload(self):
        return {"stones": self.stones, "auction": self.auction,
                "team": self.team_panels()}

    # ------------------------------------------------------------ 快照
    def save_snapshot(self):
        snapshot = {
            "id": f"{self.id}-{self.last_wave()}",
            "mode": self.mode,
            "wave": self.last_wave(),
            "team": [{
                "profession": m.profession,
                "skills": m.skills,
                "passive": m.passive,
                "flatBonus": m.flat_bonus,
                "panel": self.panel(m),
            } for m in self.team],
            "seed": self.seed,
        }
        os.makedirs(DATA_DIR, exist_ok=True)
        items = []
        if os.path.exists(SNAPSHOT_FILE):
            try:
                with open(SNAPSHOT_FILE, "r", encoding="utf-8") as f:
                    items = json.load(f)
            except Exception:
                items = []
        items.append(snapshot)
        with open(SNAPSHOT_FILE, "w", encoding="utf-8") as f:
            json.dump(items, f, ensure_ascii=False, indent=2)
        return snapshot

    def last_wave(self):
        if self.phase == "snapshot":
            return self.final_wave if self.final_wave is not None else self.last_cleared
        return self.last_cleared if self.last_cleared else self.wave

    # ------------------------------------------------------------ 面板
    def panel(self, actor):
        return {
            "id": actor.id, "name": actor.name, "profession": actor.profession,
            "hp": actor.hp, "maxHp": damage.max_hp_of(actor),
            "qi": damage.effective_stat(actor, "qi"),
            "ling": damage.effective_stat(actor, "ling"),
            "speed": round(damage.effective_speed(actor), 1),
            "damageReduce": round(damage.total_reduce(actor), 3),
            "resource": catalog.PROFESSIONS[actor.profession]["resource"],
            "skills": actor.skills, "passive": actor.passive,
        }

    def team_panels(self):
        return [self.panel(a) for a in self.team]

    def summary(self):
        return {
            "runId": self.id, "mode": self.mode, "seed": self.seed,
            "wave": self.wave, "stones": self.stones, "phase": self.phase,
            "income": self.income, "auctionCount": self.auction_count,
            "team": self.team_panels(),
            "route": self.route,
            "result": self.result,
            "nextKind": self.next_kind,
            "finalWave": self.final_wave,
        }


def doctor_heal(actor):
    """胜利后未阵亡角色恢复最大生命值的 10%。"""
    amount = int(actor.max_hp * 0.10)
    return actor.hp + amount if not actor.extra.get("huaxue") else actor.hp
