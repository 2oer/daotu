/* 无状态计数器式 SplitMix64（对应 server/rng.py）。用 BigInt 保证 64 位运算精确。 */
(function (DT) {
  const GOLDEN = 0x9E3779B97F4A7C15n;
  const MIX1 = 0xBF58476D1CE4E5B9n;
  const MIX2 = 0x94D049BB133111EBn;
  const MASK = (1n << 64n) - 1n;
  const INV53 = Math.pow(2, -53);

  function toBig(x) {
    if (typeof x === "bigint") return x;
    return BigInt(Math.trunc(Number(x)));
  }

  function mix(z) {
    z = toBig(z) & MASK;
    z = ((z ^ (z >> 30n)) * MIX1) & MASK;
    z = ((z ^ (z >> 27n)) * MIX2) & MASK;
    return (z ^ (z >> 31n)) & MASK;
  }

  function derive(parent, tag) {
    return mix((toBig(parent) ^ mix((toBig(tag) + GOLDEN) & MASK)) & MASK);
  }

  function next64(seed, index) {
    return mix((toBig(seed) + GOLDEN * (BigInt(index) + 1n)) & MASK);
  }

  function uniform(seed, index) {
    return Number(next64(seed, index) >> 11n) * INV53;
  }

  function index(seed, i, bound) {
    if (bound <= 1) return 0;
    return Math.floor(uniform(seed, i) * bound);
  }

  function pick(seed, i, weights) {
    const ws = weights.map((w) => Math.max(0, Math.trunc(Number(w))));
    let total = 0;
    for (const w of ws) total += w;
    if (total <= 0) return 0;
    let v = Math.floor(uniform(seed, i) * total);
    for (let k = 0; k < ws.length; k++) {
      v -= ws[k];
      if (v < 0) return k;
    }
    return ws.length - 1;
  }

  /* 返回 <= 2^53 的安全整数，便于 JSON 序列化与快照复用。 */
  function randomSeed() {
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      const arr = new Uint32Array(2);
      crypto.getRandomValues(arr);
      return (arr[0] & 0x1fffff) * 0x100000000 + arr[1];
    }
    return Math.floor(Math.random() * 9007199254740991);
  }

  DT.rng = { mix, derive, next64, uniform, index, pick, randomSeed };
})(window.DT = window.DT || {});
