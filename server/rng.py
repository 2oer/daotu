"""无状态计数器式 SplitMix64（thought.md 7.11）。

第 i 个随机数只由 seed 与 i 决定，重放不会漂移。
"""
from math import floor

GOLDEN = 0x9E3779B97F4A7C15
MIX1 = 0xBF58476D1CE4E5B9
MIX2 = 0x94D049BB133111EB
MASK = (1 << 64) - 1
INV53 = 2.0 ** -53


def mix(z: int) -> int:
    z &= MASK
    z = ((z ^ (z >> 30)) * MIX1) & MASK
    z = ((z ^ (z >> 27)) * MIX2) & MASK
    return (z ^ (z >> 31)) & MASK


def derive(parent: int, tag: int) -> int:
    """派生独立随机流：父种子 ＋ 标签。"""
    return mix((parent ^ mix((tag + GOLDEN) & MASK)) & MASK)


def next64(seed: int, index: int) -> int:
    return mix((seed + GOLDEN * (index + 1)) & MASK)


def uniform(seed: int, index: int) -> float:
    return (next64(seed, index) >> 11) * INV53


def index(seed: int, i: int, bound: int) -> int:
    if bound <= 1:
        return 0
    return int(floor(uniform(seed, i) * bound))


def pick(seed: int, i: int, weights) -> int:
    """按权重抽取，权重需为整数（调用方先 ceil(w*1000)）。"""
    ws = [max(0, int(w)) for w in weights]
    total = sum(ws)
    if total <= 0:
        return 0
    v = int(floor(uniform(seed, i) * total))
    for k, w in enumerate(ws):
        v -= w
        if v < 0:
            return k
    return len(ws) - 1
