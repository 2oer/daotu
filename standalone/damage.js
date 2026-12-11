/* 数值管线：有效属性、减伤、易伤增伤、属性克制与护盾。 */
(function (DT) {
  const catalog = DT.catalog;

  const ELEMENT_COEFF = {
    "阴": { "阴": 1.00, "阳": 1.50, "调和": 0.75 },
    "阳": { "阴": 1.50, "阳": 1.00, "调和": 0.75 },
    "调和": { "阴": 1.25, "阳": 1.25, "调和": 1.00 },
  };

  function ceil(x) { return Math.ceil(x); }

  function buff_sum(actor, kind) {
    let s = 0;
    for (const b of actor.buffs) if (b.kind === kind) s += Number(b.value || 0);
    return s;
  }

  function gu_count_non_gongsheng(actor) {
    const gu = actor.extra.gu || [];
    let n = 0;
    for (const g of gu) if (g.type !== "共生蛊") n++;
    return n;
  }

  // 共生蛊不占蛊虫位，但仍按“一只蛊”计入灵力与生命加成
  function gu_bonus_count(actor) {
    return gu_count_non_gongsheng(actor) + (actor.extra && actor.extra.gongsheng ? 1 : 0);
  }

  function stat_percent(actor, kind) {
    let pct = Number(actor.percent_bonus[kind] ?? 0) + buff_sum(actor, kind + "_pct");
    if (actor.passive === "quankai" && kind === "qi") {
      pct += Math.min(0.40, (actor.resources["拳罡"] || 0) * 0.02);
    }
    if (actor.passive === "gongsheng" && kind === "ling") {
      pct += 0.05 * gu_bonus_count(actor);
    }
    return pct;
  }

  function max_hp_of(actor) {
    let base = actor.base_hp + Number(actor.flat_bonus.hp ?? 0);
    base *= 1 + Number(actor.percent_bonus.hp ?? 0) + buff_sum(actor, "hp_pct");
    if (actor.passive === "gongsheng") {
      base *= 0.5 + 0.10 * gu_bonus_count(actor);
    }
    return Math.max(1, ceil(base));
  }

  function effective_stat(actor, kind) {
    if (kind === "hp") return max_hp_of(actor);
    let base = kind === "qi" ? actor.qi : actor.ling;
    base += Number(actor.flat_bonus[kind] ?? 0);
    base *= 1 + stat_percent(actor, kind);
    return Math.max(0, ceil(base));
  }

  function effective_speed(actor) {
    let spd = actor.base_speed;
    if (actor.passive === "jiangu") spd *= 0.75;
    else if (actor.passive === "jianxin") spd *= 1.25;
    else if (actor.passive === "dakai") spd *= 0.85;
    spd *= 1 + buff_sum(actor, "speed");
    return Math.max(1.0, spd);
  }

  function total_reduce(actor) {
    let v = 0;
    for (const e of actor.reduce) v += Number(e.value);
    v += buff_sum(actor, "reduce");
    if (actor.passive === "jiangu") v += Math.min(0.60, Math.floor((actor.resources["剑气"] || 0) / 100) * 0.06);
    if (actor.passive === "taiji") v += 0.10 + Math.min(0.40, (actor.resources["拳罡"] || 0) * 0.02);
    return Math.min(1.0, v);
  }

  function effect_mult(effects) {
    const grouped = {};
    for (const e of effects) grouped[e.key] = (grouped[e.key] || 0) + Number(e.value);
    let result = 1.0;
    for (const k in grouped) result *= (1 + grouped[k]);
    return result;
  }

  function damage_out_mult(actor) {
    return Math.max(0.0, 1.0 + buff_sum(actor, "damage_out"));
  }

  function element_coeff(skill_element, target_element) {
    if (!skill_element || !target_element) return 1.0;
    const row = ELEMENT_COEFF[skill_element];
    if (!row) return 1.0;
    return row[target_element] ?? 1.0;
  }

  function damage_of(attacker, target, phys_rate, magic_rate, element, amp_extra, coeff_override, out_extra) {
    const qi = effective_stat(attacker, "qi");
    const ling = effective_stat(attacker, "ling");
    const phys = ceil(qi * phys_rate);
    const mag = ceil(ling * magic_rate);
    const base = phys + mag;
    const red = total_reduce(target);
    const coeff = coeff_override !== undefined && coeff_override !== null ? coeff_override : element_coeff(element, target.element);
    let val = base;
    val *= (1 - red);
    val *= effect_mult(target.vulnerable);
    val *= effect_mult(attacker.amplify);
    val *= (1 + (amp_extra || 0) + Number(attacker.extra.overflow || 0));
    val *= Math.max(0.0, damage_out_mult(attacker) + Number(out_extra || 0));
    val *= coeff;
    const amount = ceil(val);
    const info = {
      phys, magic: mag, base,
      reduce: Math.round(red * 10000) / 10000,
      coeff: Math.round(coeff * 100) / 100,
      element,
    };
    return [amount, info];
  }

  function enemy_damage_of(enemy, target, rate, boost) {
    const base = Number(enemy.qi) * (1 - buff_sum(enemy, "attack_down"));
    const red = total_reduce(target);
    let val = base * rate * (1 + (boost || 0)) * (1 - red);
    val *= effect_mult(target.vulnerable);
    val *= effect_mult(enemy.amplify);
    return Math.max(0, ceil(val));
  }

  function apply_damage(target, amount) {
    const absorbed = Math.min(target.shield, amount);
    target.shield -= absorbed;
    const hp_loss = amount - absorbed;
    if (hp_loss > 0) {
      target.hp -= hp_loss;
      if (target.hp <= 0) { target.hp = 0; target.alive = false; }
    }
    return hp_loss;
  }

  function heal(actor, amount) {
    amount = Math.max(0, Math.trunc(amount));
    const before = actor.hp;
    actor.hp = Math.min(actor.max_hp, actor.hp + amount);
    return actor.hp - before;
  }

  DT.damage = {
    ceil, buff_sum, stat_percent, max_hp_of, effective_stat, effective_speed,
    total_reduce, effect_mult, damage_out_mult, element_coeff, damage_of,
    enemy_damage_of, apply_damage, heal,
  };
})(window.DT = window.DT || {});
