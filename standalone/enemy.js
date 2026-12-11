/* 敌方决策与意图。 */
(function (DT) {
  const catalog = DT.catalog, damage = DT.damage, rng = DT.rng;

  function alive_players(engine) { return engine.players.filter((p) => p.alive); }

  function cmpTuple(a, b) {
    for (let i = 0; i < Math.max(a.length, b.length); i++) {
      const x = a[i], y = b[i];
      if (x < y) return -1;
      if (x > y) return 1;
    }
    return 0;
  }
  function maxBy(arr, keyFn) {
    let best = null, bestKey = null;
    for (const it of arr) {
      const k = keyFn(it);
      if (best === null || cmpTuple(k, bestKey) > 0) { best = it; bestKey = k; }
    }
    return best;
  }
  function minBy(arr, keyFn) {
    let best = null, bestKey = null;
    for (const it of arr) {
      const k = keyFn(it);
      if (best === null || cmpTuple(k, bestKey) < 0) { best = it; bestKey = k; }
    }
    return best;
  }

  function choose_target(engine, actor, seed, idx) {
    const players = alive_players(engine);
    if (!players.length) return null;
    const personality = actor.personality;
    if (personality === "嗜血") {
      return maxBy(players, (p) => [engine.hate[p.id] || 0, p.hp / Math.max(1, p.max_hp), -p.slot]).id;
    }
    if (personality === "狡诈") {
      return minBy(players, (p) => [p.hp / Math.max(1, p.max_hp), p.hp, p.slot]).id;
    }
    return players[rng.index(seed, idx, players.length)].id;
  }

  function time_of_rate(rate) { return Math.max(0.7, Math.min(2.0, rate)); }

  function decide(engine, actor) {
    if (actor.extra.final) return decide_final(engine, actor);
    if (actor.extra.puppet) return decide_puppet(engine, actor);

    const seed = actor.extra.seed;
    const k = actor.extra.decisions || 0;
    const idx = 4 * k;
    actor.extra.decisions = k + 1;

    const s = 1 - actor.hp / Math.max(1, actor.max_hp);
    const p = catalog.PERSONALITY[actor.personality] || catalog.PERSONALITY["狡诈"];
    const m = catalog.TEMPLATE_WEIGHT[actor.template] || catalog.TEMPLATE_WEIGHT["普通"];
    const weights = [
      p.A * (1 + p.alpha * s) * m.atk,
      p.D * (1 + p.beta * s) * m.def,
      p.C * (1 + p.gamma * s) * m.chg,
    ];
    const action_idx = rng.pick(seed, idx, weights.map((w) => Math.ceil(w * 1000)));
    const r3 = rng.uniform(seed, idx + 3);

    if (actor.extra.element_switch && r3 < 0.5) {
      actor.element = actor.element === "阴" ? "阳" : "阴";
    }

    if (action_idx === 0) {
      const skills = actor.enemy_skills;
      let si = rng.index(seed, idx + 1, skills.length);
      if (si === (actor.extra.last_skill ?? -1) && skills.length > 1) si = (si + 1) % skills.length;
      actor.extra.last_skill = si;
      const skill = skills[si];
      const target = choose_target(engine, actor, seed, idx + 2);
      if (target === null || target === undefined) {
        actor.intent = { action: "skip", timeCost: 1.0, text: "无目标" };
        return;
      }
      const target_actor = engine.get(target);
      const rate = skill.rate;
      const est = damage.enemy_damage_of(actor, target_actor, rate);
      actor.intent = {
        action: "attack", name: skill.name, scope: skill.scope,
        n: skill.n || 0, rate, targetId: target,
        damage: est, timeCost: time_of_rate(rate),
        element: actor.element, effect: skill.effect,
      };
      return;
    }

    if (action_idx === 1) {
      const shield = Math.ceil(actor.max_hp * (0.05 + 0.10 * r3));
      actor.intent = { action: "defend", shield, timeCost: 1.0 };
    } else {
      const shield = Math.ceil(actor.max_hp * (0.05 + 0.05 * r3));
      actor.intent = { action: "charge", shield, timeCost: 2.0, boost: 0.40 };
    }
  }

  function decide_puppet(engine, actor) {
    const seed = actor.extra.seed;
    const k = actor.extra.decisions || 0;
    actor.extra.decisions = k + 1;
    const players = alive_players(engine);
    if (!players.length) { actor.intent = { action: "skip", timeCost: 1.0 }; return; }
    const target = players[rng.index(seed, 4 * k + 2, players.length)];
    const rate = actor.extra.puppet_rate || 0.5;
    actor.intent = {
      action: "attack", name: "傀儡撕咬", scope: "single", rate,
      targetId: target.id, damage: damage.enemy_damage_of(actor, target, rate),
      timeCost: 1.0, element: actor.element,
    };
  }

  function decide_final(engine, boss) {
    const stage = boss.extra.stage || 1;
    const k = boss.extra.decisions || 0;
    boss.extra.decisions = k + 1;
    const players = alive_players(engine);
    if (!players.length) { boss.intent = { action: "skip", timeCost: 1.0 }; return; }

    if ((boss.extra.stun || 0) > 0) {
      boss.intent = { action: "skip", timeCost: 1.0, text: "昏迷" };
      return;
    }

    function atk(name, scope, rate, target_id, extra) {
      const t = engine.get(target_id);
      const intent = {
        action: "attack", name, scope, rate, targetId: target_id,
        damage: damage.enemy_damage_of(boss, t, rate),
        timeCost: 1.0, element: boss.element,
      };
      if (extra) Object.assign(intent, extra);
      return intent;
    }

    if (stage === 1) {
      if (k % 2 === 0) {
        const tid = maxBy(players, (p) => [engine.hate[p.id] || 0, -p.slot]).id;
        boss.intent = atk("断念", "single", 1.00, tid, { effect: { kind: "slow", value: 0.25, turns: 2 } });
      } else {
        boss.intent = atk("覆压", "all", 0.50, players[0].id);
      }
      return;
    }

    if (stage === 2) {
      const puppets = engine.enemies.filter((e) => e.alive && e.extra.puppet);
      if (!puppets.length) {
        if (!boss.extra.summoned2) {
          boss.extra.summoned2 = true;
          boss.intent = { action: "summon", count: 4, puppetStage: 2, timeCost: 1.0, text: "召唤傀儡" };
        } else {
          boss.extra.summoned2 = false;
          boss.intent = { action: "skip", timeCost: 1.0, text: "傀儡尽破，停顿" };
        }
        return;
      }
      const roll = rng.uniform(boss.extra.seed, 4 * k + 2);
      if (roll < 0.34) {
        const two = players.slice().sort((a, b) => a.slot - b.slot).slice(0, 2);
        boss.intent = atk("双噬", "single", 1.00, two[0].id,
          { secondTargetId: two.length > 1 ? two[1].id : two[0].id });
      } else if (roll < 0.67) {
        boss.intent = atk("崩潮", "all", 0.60, players[0].id);
      } else {
        const tid = maxBy(players, (p) => [engine.hate[p.id] || 0, -p.slot]).id;
        boss.intent = atk("索敌", "single", 1.00, tid, { effect: { kind: "slow", value: 0.25, turns: 2 } });
      }
      return;
    }

    if (boss.extra.charged) {
      boss.extra.charged = false;
      const boost = boss.extra.charge_boost || 0.0;
      delete boss.extra.charge_boost;
      const intent = atk("灭世", "all", 1.50, players[0].id);
      const t = engine.get(players[0].id);
      intent.damage = damage.enemy_damage_of(boss, t, 1.50, boost);
      boss.intent = intent;
    } else {
      const shield = Math.ceil(boss.max_hp * 0.10);
      boss.extra.charged = true;
      boss.intent = { action: "charge", shield, timeCost: 2.0, boost: 0.40, long: true, text: "长蓄力" };
    }
  }

  DT.enemy = { decide, decide_puppet, decide_final, alive_players };
})(window.DT = window.DT || {});
