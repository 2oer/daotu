"""战斗数据模型：纯数据结构，不做数值计算。"""
from dataclasses import dataclass, field


@dataclass
class Effect:
    key: str
    value: float
    turns: int = -1          # -1 永久
    applied: int = 0         # 施加时的行动计数，用于「本回合新获得不减」

    def to_dict(self):
        return {"source": self.key, "value": round(self.value, 4), "turns": self.turns}


@dataclass
class Skill:
    id: str
    name: str
    element: str
    scope: str
    phys_rate: float = 0.0
    magic_rate: float = 0.0
    time_cost: float = 0.0
    gain: dict = field(default_factory=dict)
    cost: dict = field(default_factory=dict)
    special: str = ""
    scope_n: int = 0
    desc: str = ""
    tags: list = field(default_factory=list)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "element": self.element,
            "scope": self.scope,
            "scopeN": self.scope_n,
            "physRate": self.phys_rate,
            "magicRate": self.magic_rate,
            "timeCost": self.time_cost,
            "gain": self.gain,
            "cost": self.cost,
            "special": self.special,
            "desc": self.desc,
            "tags": self.tags,
        }


@dataclass
class Actor:
    id: str
    side: str
    name: str
    profession: str = ""
    element: str = ""
    base_hp: int = 0
    max_hp: int = 0
    hp: int = 0
    shield: int = 0
    qi: int = 0
    ling: int = 0
    base_speed: int = 100
    speed: int = 100
    reduce: list = field(default_factory=list)
    vulnerable: list = field(default_factory=list)
    amplify: list = field(default_factory=list)
    buffs: list = field(default_factory=list)
    resources: dict = field(default_factory=dict)
    skills: list = field(default_factory=list)
    passive: str = ""
    alive: bool = True
    next_time: float = 0.0
    intent: dict = None
    slot: int = 0
    flat_bonus: dict = field(default_factory=dict)
    percent_bonus: dict = field(default_factory=dict)
    personality: str = ""
    template: str = ""
    monster_key: str = ""
    enemy_skills: list = field(default_factory=list)
    extra: dict = field(default_factory=dict)
