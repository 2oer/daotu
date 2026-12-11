/* 九职业机制钩子。由 engine 在固定时机调用。 */
(function (DT) {
  const catalog = DT.catalog, damage = DT.damage;

  function cap_of(actor, key) {
    let base = (catalog.PROFESSIONS[actor.profession] || {}).cap || 0;
    if (key === "阵盘") base = actor.passive === "tiandi" ? 12 : 8;
    if (key === "血海") {
      if (actor.passive === "huaxue") return Math.max(Math.trunc(actor.max_hp * 2.5), 10000);
      return 10000;
    }
    if (key === "悬壶") return 0;
    return base;
  }

  function on_battle_start(engine, actor) {
    if (actor.side !== "player") return;
    const prof = actor.profession;
    if (prof === "剑仙") {
      if (actor.passive === "jiangu") engine.gain_res(actor, "剑气", 300);
    } else if (prof === "血御") {
      actor.resources["血海"] = 0;
      if (actor.passive === "huaxue") {
        actor.extra.huaxue = true;
        actor.resources["血海"] = actor.hp;
        actor.hp = 1;
      }
    } else if (prof === "谋士") {
      _plot_tick(engine, actor, "start");
      engine.gain_res(actor, "计谋", 10);
    } else if (prof === "蛊巫") {
      if (actor.passive === "gongsheng") {
        actor.extra.gongsheng = true;
        actor.max_hp = damage.max_hp_of(actor);
        engine.add_buff(actor, "共生蛊", "gongsheng", 1, -1, "gongsheng");
      }
    } else if (prof === "医者") {
      engine.hulu_cap = Math.trunc(engine.players.reduce((s, p) => s + damage.max_hp_of(p), 0) * 1.2);
    }
    actor.max_hp = damage.max_hp_of(actor);
  }

  function on_turn_start(engine, actor) {
    if (actor.side !== "player") return;
    if (actor.profession === "谋士") _plot_tick(engine, actor, "tick");
    if (actor.profession === "刀客") {
      actor.extra.cangdao_spent = false;
      // 快刀：上一回合打下的监视，在本回合开始生效，结束时判定是否出了刀芒
      if (actor.extra.kuaidao_pending) {
        delete actor.extra.kuaidao_pending;
        actor.extra.kuaidao_active = true;
        actor.extra.kuaidao_spent = false;
      }
    }
    if (actor.profession === "阵师") {
      // 阵盘自生：每回合开始固定 +1，聚灵阵在守再 +1；天地为阵基使获取量翻倍
      let gain = 1 + (engine.has_array(actor, "juling") ? 1 : 0);
      if (actor.passive === "tiandi") gain *= 2;
      engine.gain_res(actor, "阵盘", gain);
      engine.log_text(`${actor.name} 阵盘运转：+${gain} 阵盘`);
    }
  }

  function on_turn_end(engine, actor) {
    if (actor.side !== "player") return;
    const prof = actor.profession;
    if (prof === "天师" && actor.passive === "jinguang") {
      if ((actor.resources["符箓"] || 0) > 5) {
        engine.spend_res(actor, "符箓", 3);
        engine.add_buff(actor, "金光咒", "reduce", 0.25, 1);
        actor.extra.retaliate = 0.80;
        _fulu_spent(engine, actor, 3);
      }
    } else if (prof === "医者") {
      _medic_turn_end(engine, actor);
    } else if (prof === "蛊巫") {
      _gu_tick(engine, actor);
    } else if (prof === "阵师") {
      _array_tick(engine, actor);
    } else if (prof === "谋士") {
      _kongcheng_tick(engine, actor);
    } else if (prof === "刀客") {
      // 快刀：本回合未消耗刀芒 → 加速 25% 一回合
      if (actor.extra.kuaidao_active) {
        if (!actor.extra.kuaidao_spent) {
          engine.add_buff(actor, "快刀余势", "speed", 0.25, 1);
          engine.log_text("快刀：本回合未出刀芒，速度 +25%（1 回合）");
        }
        delete actor.extra.kuaidao_active;
        delete actor.extra.kuaidao_spent;
      }
      // 藏刀：连续三个自身回合未耗刀芒后保留，直至下一次耗刀芒技能触发返还
      if (actor.extra.cangdao_spent) {
        actor.extra.cangdao_nospend = 0;
      } else if (!actor.buffs.some((b) => b.name === "藏刀")) {
        const count = (actor.extra.cangdao_nospend || 0) + 1;
        actor.extra.cangdao_nospend = count;
        if (count >= 3) {
          engine.add_buff(actor, "藏刀", "refund", 1, -1);
          actor.extra.cangdao_nospend = 0;
          engine.log_text(`${actor.name} 连续三回合未消耗刀芒，获得藏刀`);
        }
      }
      delete actor.extra.cangdao_spent;
    }
    if (prof === "武夫" && !actor.extra.spent_quangan && (actor.extra.quanyi_stacks || 0) > 0) {
      actor.extra.quanyi_stacks = 0;
      actor.buffs = actor.buffs.filter((b) => b.name !== "拳意");
      engine.log_text(`${actor.name} 本回合未消耗拳罡，拳意消失`);
    }
  }

  function after_damage(engine, attacker, target, amount, hp_loss) {
    if (attacker && attacker.side === "player") {
      if (attacker.profession === "血御") {
        const blood = attacker.resources["血海"] || 0;
        attacker.resources["血海"] = Math.min(cap_of(attacker, "血海"), blood + Math.trunc(amount * 0.10));
      }
      if (attacker.passive === "wanshi" && target.side === "enemy") {
        const gu = target.extra.gu || [];
        for (const g of gu.slice()) {
          if (g.type === "共生蛊") continue;
          const dmg = damage.ceil(damage.effective_stat(attacker, "ling") * 0.20);
          engine.deal_damage(target, dmg, attacker, "阴");
          g.turns -= 1;
          if (g.turns <= 0) {
            const i = target.extra.gu.indexOf(g);
            if (i >= 0) target.extra.gu.splice(i, 1);
          }
        }
        engine.sync_gu(target);
      }
      if (attacker.passive === "taiji") engine.gain_res(attacker, "拳罡", 4);
    }
    if (target && target.side === "player") {
      if (target.passive === "taiji") engine.gain_res(target, "拳罡", 4);
      if (target.extra.retaliate && attacker && attacker.alive) {
        const dmg = damage.ceil(damage.effective_stat(target, "ling") * 0.80);
        engine.deal_damage(attacker, dmg, target, "阳");
      }
    }
  }

  // 符阵：按实际消耗的符箓点数叠层（不是按技能次数）
  function _fulu_spent(engine, actor, n) {
    const add = Math.max(1, Math.trunc(n || 1));
    let stacks = (actor.extra.fuzhen_stacks || 0) + add;
    engine.log_text(`${actor.name} 消耗 ${add} 符箓，符阵叠至 ${stacks} 层`);
    while (stacks >= 5) {
      stacks -= 5;
      const enemies = engine.enemies_alive();
      let total = 0;
      for (const e of enemies) {
        const [amount] = damage.damage_of(actor, e, 0.0, 1.0, "阳", 0, engine.coeff_override(actor));
        total += amount;
        engine.deal_damage(e, amount, actor, "阳");
      }
      engine.log_text(`符阵 5 层爆发：对 ${enemies.length} 名敌人各造成 100% 阳属性法伤，总计 ${total} 点`);
    }
    actor.extra.fuzhen_stacks = stacks;
    actor.buffs = actor.buffs.filter((b) => b.name !== "符阵");
    if (stacks > 0) engine.add_buff(actor, "符阵", "fuzhen", stacks, -1);
  }

  function on_skill(engine, actor, skill, targets, spent, total_damage) {
    if (actor.side !== "player") return;
    const prof = actor.profession;

    if (prof === "武夫" && actor.passive === "quankai" && spent["拳罡"]) {
      engine.add_buff(actor, "拳开经脉", "speed", 0.25, 1);
    }
    if (prof === "刀客" && actor.passive === "daowu" && spent["刀芒"]) {
      const stacks = actor.extra.daowu || 0;
      engine.add_buff(actor, "刀舞", "speed", Math.min(0.50, 0.05 * (stacks + 1)), 3);
      actor.extra.daowu = Math.min(10, stacks + 1);
    }
    if (prof === "刀客" && spent["刀芒"]) {
      const index = actor.buffs.findIndex((b) => b.name === "藏刀");
      if (index >= 0) {
        const refund = Math.trunc(spent["刀芒"]);
        actor.resources["刀芒"] = Math.min(cap_of(actor, "刀芒"), (actor.resources["刀芒"] || 0) + refund);
        actor.buffs.splice(index, 1);
        actor.extra.cangdao_nospend = 0;
        engine.log_text(`藏刀：${skill.name} 返还全部 ${refund} 点刀芒，藏刀消耗`);
      }
    }
    if (skill.id === "dao_modao") {
      // 磨刀：为下一次消耗刀芒的技能叠增伤，最多 2 层
      const stacks = Math.min(2, (actor.extra.modao_stacks || 0) + 1);
      actor.extra.modao_stacks = stacks;
      engine.log_text(`磨刀：锋芒叠至 ${stacks} 层（下一次消耗刀芒的技能 +${Math.trunc(stacks * 35)}% 伤害）`);
    }
    if (skill.id === "dao_kuaidao") {
      // 快刀：从下一回合开始监视，若整回合未出刀芒则加速
      actor.extra.kuaidao_pending = true;
    }
    if (prof === "天师" && actor.passive === "wulei" && spent["符箓"]) {
      const n = Math.trunc(spent["符箓"]);
      for (let i = 0; i < n; i++) {
        const enemies = engine.enemies_alive();
        if (!enemies.length) break;
        const main = enemies[0];
        engine.thunder_strike(actor, main);
      }
    }
    if (prof === "天师" && spent["符箓"]) _fulu_spent(engine, actor, spent["符箓"]);

    if (prof === "医者") _medic_skill(engine, actor, skill, targets, total_damage);
    else if (prof === "蛊巫") _gu_skill(engine, actor, skill, targets);
    else if (prof === "阵师") _array_skill(engine, actor, skill);
    else if (prof === "谋士") _plot_skill(engine, actor, skill, targets);
  }

  // ---- 医者 ----
  function _medic_skill(engine, actor, skill, targets, total_damage) {
    let gain = 0;
    const sp = skill.special;
    if (sp === "yi_miao") gain = damage.ceil(actor.max_hp * 0.08 + damage.effective_stat(actor, "ling") * 0.25);
    else if (sp === "yi_nang") gain = damage.ceil(engine.hulu_cap * 0.20 + (actor.resources["悬壶"] || 0) * 0.50);
    else if (sp === "yi_xuan") gain = damage.ceil(actor.max_hp * 0.06 + damage.effective_stat(actor, "ling") * 0.20);
    else if (sp === "yi_feizhen" || sp === "yi_jin") gain = damage.ceil(total_damage * 0.30);
    if (gain) engine.gain_res(actor, "悬壶", gain, engine.hulu_cap);
    if (sp === "yaowu2" || sp === "yaowu3") {
      const add = sp === "yaowu2" ? 2 : 3;
      const w = actor.extra.yaowu || (actor.extra.yaowu = { stacks: 0, turns: 0 });
      w.stacks = Math.min(8, w.stacks + add);
      w.turns = 3;
      w.applied = engine.action_count;
    }
    if (sp === "renxin") {
      const pool = Math.floor((actor.resources["悬壶"] || 0) / 2);
      actor.resources["悬壶"] = (actor.resources["悬壶"] || 0) - pool;
      const members = engine.players_alive();
      const share = Math.floor(pool / Math.max(1, members.length));
      for (const m of members) {
        m.shield += share;
        engine.add_buff(m, "仁心", "reduce", 0.10, 1);
      }
      engine.log_text(`仁心：消耗${pool}悬壶，全队各获得${share}护盾`);
    }
  }

  function _medic_turn_end(engine, actor) {
    const w = actor.extra.yaowu;
    if (w && w.stacks > 0) {
      const stacks = w.stacks;
      const total = stacks * damage.ceil(damage.effective_stat(actor, "ling") * 0.12);
      const enemies = engine.enemies_alive();
      if (enemies.length && total > 0) {
        const share = Math.floor(total / enemies.length);
        for (const e of enemies) engine.deal_damage(e, share, actor, "阴");
        engine.log_text(`药雾 ${stacks} 层：对 ${enemies.length} 名敌人各造成 ${share} 点阴属性法伤`);
      }
      engine.gain_res(actor, "悬壶", stacks * Math.ceil(damage.max_hp_of(actor) * 0.20), engine.hulu_cap);
      if (w.applied !== engine.action_count) {
        w.turns -= 1;
        if (w.turns <= 0) w.stacks = 0;
      }
    }
    if (actor.passive === "sandu") {
      const pool = Math.max(0, Math.trunc(actor.resources["悬壶"] || 0));
      const convert = Math.trunc(pool * 0.30);
      const enemies = engine.enemies_alive();
      if (convert > 0 && enemies.length) {
        actor.resources["悬壶"] = pool - convert;
        const share = Math.floor(convert / enemies.length);
        for (const e of enemies) engine.deal_damage(e, share, actor, "阴");
        engine.log_text(`是药三分毒：${convert} 悬壶转化为法伤，均摊 ${share}；剩余 ${actor.resources["悬壶"]} 悬壶用于治疗`);
      }
      _water_fill(engine, actor);
      return;
    }
    if (actor.passive === "jishi") _jishi_water(engine, actor);
    else _water_fill(engine, actor);
  }

  function _pct(actor) {
    if (actor.extra.huaxue) return (actor.resources["血海"] || 0) / Math.max(1, actor.max_hp);
    return actor.hp / Math.max(1, actor.max_hp);
  }

  function _jishi_water(engine, healer) {
    const pool = Math.max(0, Math.trunc(healer.resources["悬壶"] || 0));
    const members = engine.players_alive();
    if (pool <= 0 || !members.length) return;
    let target = members[0];
    for (const m of members.slice(1)) {
      const d = _pct(m) - _pct(target);
      if (d < -1e-9 || (Math.abs(d) <= 1e-9 && m.slot < target.slot)) target = m;
    }
    if (_pct(target) >= 1.0) {
      engine.log_text(`济世：我方生命均满，保留 ${pool} 悬壶`);
      return;
    }
    const huaxue = !!target.extra.huaxue;
    const cost = huaxue ? 2 : 1;
    const cur = huaxue ? (target.resources["血海"] || 0) : target.hp;
    const missing = Math.max(0, target.max_hp - cur);
    const healWater = Math.min(pool, Math.trunc(missing * cost));
    let healed = 0;
    if (healWater > 0) {
      if (huaxue) {
        const before = target.resources["血海"] || 0;
        target.resources["血海"] = Math.min(cap_of(target, "血海"), before + Math.trunc(healWater / cost));
        healed = target.resources["血海"] - before;
      } else {
        const before = target.hp;
        engine.heal_unit(target, healWater);
        healed = target.hp - before;
      }
    }
    let left = pool - healWater;
    let shield = 0;
    if (left > 0) {
      const shieldCap = Math.trunc(target.max_hp * 0.50);
      shield = Math.min(Math.trunc(left / cost), shieldCap);
      if (shield > 0) {
        target.shield += shield;
        left -= shield * cost;
      }
    }
    healer.resources["悬壶"] = left;
    const parts = [`济世：${target.name} 恢复 ${healed} 点${huaxue ? "血海" : "生命"}`];
    if (shield > 0) parts.push(`溢出转化 ${shield} 护盾`);
    parts.push(`保留 ${left} 悬壶`);
    engine.log_text(parts.join("，"));
  }

  function _water_fill(engine, healer) {
    const members = engine.players.filter((p) => p.alive);
    let pool = Number(healer.resources["悬壶"] || 0);
    if (pool < 1 || !members.length) { healer.resources["悬壶"] = Math.trunc(pool); return; }
    let guard = 0;
    while (pool >= 1 && guard < 8) {
      guard += 1;
      let low = members[0];
      for (const m of members) if (_pct(m) < _pct(low)) low = m;
      if (_pct(low) >= 1.0) break;
      const set = new Set();
      for (const m of members) {
        const v = _pct(m);
        if (v > _pct(low) + 1e-6) set.add(Math.round(v * 10000) / 10000);
      }
      const higher = Array.from(set).sort((a, b) => a - b);
      const target = higher.length ? higher[0] : 1.0;
      const group = members.filter((m) => _pct(m) <= _pct(low) + 1e-6);
      let need = 0;
      for (const m of group) need += (target - _pct(m)) * m.max_hp * (m.extra.huaxue ? 2 : 1);
      if (need <= pool) {
        for (const m of group) _apply_heal(engine, m, (target - _pct(m)) * m.max_hp);
        pool -= need;
      } else {
        const ratio = need > 0 ? pool / need : 0;
        for (const m of group) _apply_heal(engine, m, (target - _pct(m)) * m.max_hp * ratio);
        pool = 0;
      }
    }
    healer.resources["悬壶"] = Math.trunc(Math.max(0, pool));
  }

  function _apply_heal(engine, target, amount) {
    amount = Math.min(amount, target.max_hp * 0.80);
    if (amount <= 0) return;
    if (target.extra.huaxue) {
      const gained = Math.trunc(amount / 2);
      target.resources["血海"] = Math.min(cap_of(target, "血海"), (target.resources["血海"] || 0) + gained);
    } else {
      engine.heal_unit(target, Math.trunc(amount));
    }
  }

  // ---- 蛊巫 ----
  function _gu_skill(engine, actor, skill, targets) {
    const mapping = {
      attach_shixin: "噬心蛊", attach_fuzu: "缚足蛊", attach_shigu: "蚀骨蛊",
      attach_fuxue: "腐血蛊", attach_huiling: "回灵蛊", attach_yangxue: "养血蛊",
    };
    const sp = skill.special;
    if (mapping[sp]) {
      for (const t of targets) engine.attach_gu(t, mapping[sp], actor);
    } else if (sp === "fusheng") {
      const all = engine.players.concat(engine.enemies);
      for (const a of all) for (const g of (a.extra.gu || [])) g.turns = 5;
      engine.log_text("复生蛊：场上所有蛊虫持续时间刷新至满");
    } else if (sp === "gubao") {
      const mygu = actor.extra.gu || [];
      const count = mygu.filter((g) => g.type !== "共生蛊").length;
      const all = engine.players.concat(engine.enemies);
      for (const a of all) {
        if (a === actor) continue;
        a.extra.gu = (a.extra.gu || []).filter((g) => g.type === "共生蛊");
        engine.sync_gu(a);
      }
      actor.extra.gu = (actor.extra.gu || []).filter((g) => g.type === "共生蛊");
      const heal = Math.trunc(actor.max_hp * 0.20 * count);
      engine.heal_unit(actor, heal);
      const others = engine.players_alive().filter((p) => p !== actor);
      const overflow = Math.max(0, heal - (actor.max_hp - actor.hp));
      if (others.length && overflow) {
        const share = Math.floor(overflow / others.length);
        for (const p of others) engine.heal_unit(p, share);
      }
      engine.log_text(`蛊爆：消耗${count}只蛊虫，恢复${heal}生命`);
    }
  }

  function _gu_tick(engine, actor) {
    const gu = actor.extra.gu || [];
    for (const g of gu.slice()) {
      if (g.type === "噬心蛊") {
        const dmg = damage.ceil(Math.trunc(g.ling || 0) * 0.15);
        engine.deal_damage(actor, dmg, null, "阴");
        engine.log_text(`噬心蛊发作：${actor.name} 受到 ${dmg} 点阴属性伤害`);
      } else if (g.type === "养血蛊") {
        const heal = Math.trunc(actor.max_hp * 0.08);
        engine.heal_unit(actor, heal);
        engine.log_text(`养血蛊：${actor.name} 恢复 ${heal} 点生命`);
      } else if (g.type === "回灵蛊") {
        engine.add_buff(actor, "回灵蛊", "ling_pct", 0.06, 2);
      }
      if (g.type !== "共生蛊" && g.applied !== engine.action_count) {
        g.turns -= 1;
        if (g.turns <= 0) {
          const i = actor.extra.gu.indexOf(g);
          if (i >= 0) actor.extra.gu.splice(i, 1);
        }
      }
    }
    engine.sync_gu(actor);
  }

  // ---- 阵师 ----
  const ARRAY_BASE = { mihun: 2, juling: 3, shaji: 2, huichun: 5, douzhuan: 1, sancai: 1 };
  const ARRAY_MAX = 8;               // 大阵硬上限（阵基不计入）；混沌分化按事件描述另取6座判定
  const HUNDUN_NEED = 4;             // 混沌分化：同时在守4座大阵即触发

  // 阵法持续时间：基础值，天地为阵基不再延长
  function _array_turns(actor, key) {
    return ARRAY_BASE[key] || 1;
  }

  function _array_skill(engine, actor, skill) {
    const special = skill.special;
    if (special.startsWith("array_")) {
      const key = special.slice(6);
      if (key === "zhenji") {
        const before = actor.extra.zhenji || 0;
        actor.extra.zhenji = Math.min(12, before + 3);
        actor.extra.zhenji_applied = engine.action_count;
        engine.log_text(`${actor.name} 立起阵基（剩余 ${actor.extra.zhenji} 回合）：重复布置叠加，上限 12 回合`);
        return;
      }
      const arrays = actor.extra.arrays || (actor.extra.arrays = []);
      if (arrays.length >= ARRAY_MAX && !arrays.some((a) => a.key === key)) {
        engine.log_text(`阵眼已满（${ARRAY_MAX}座），${skill.name}无处落阵`);
        return;
      }
      const t = _array_turns(actor, key);
      const isNew = engine.add_array(actor, key, skill.name, t);
      if (!isNew) {
        // 同阵重布：刷新为完整持续时间，而不是取 max 白白浪费一回合
        const arr = arrays.find((a) => a.key === key);
        if (arr) { arr.turns = t; arr.applied = engine.action_count; }
        engine.refresh_arrays(actor);
      }
      engine.log_text(`${isNew ? "布下" : "重布"}${skill.name}：持续 ${t} 回合（阵中 ${arrays.length}/${ARRAY_MAX} 座）`);
      return;
    }
    if (special === "bamen") {
      const discCount = Math.max(0, Math.trunc(actor.resources["阵盘"] || 0));
      if (!discCount) { engine.log_text("八门齐开：盘内无阵盘，八门虚设"); return; }
      actor.resources["阵盘"] = 0;
      const mult = Math.min(5.0, 0.60 + 0.10 * discCount);
      const enemies = engine.enemies_alive();
      if (enemies.length) {
        const coeff = engine.coeff_override(actor) || undefined;
        for (const e of enemies) {
          const r = damage.damage_of(actor, e, 0.0, mult, "调和", 0, coeff);
          engine.deal_damage(e, r[0], actor, "调和");
        }
      }
      engine.log_text(`八门齐开：耗尽${discCount}枚阵盘（大阵保留），总倍率${Math.trunc(mult * 100)}%，对全体敌人各造成调和法伤`);
    }
  }

  // 阵师回合结束：阵基优先倒计时；阵基在守时大阵不衰减，回春阵在此统一治疗一次
  function _array_tick(engine, actor) {
    const arrays = actor.extra.arrays || [];
    if ((actor.extra.zhenji || 0) > 0) {
      // 施放当回合不扣时长
      if (actor.extra.zhenji_applied !== engine.action_count) {
        actor.extra.zhenji -= 1;
        if (actor.extra.zhenji <= 0) {
          delete actor.extra.zhenji;
          delete actor.extra.zhenji_applied;
          engine.log_text("阵基消散，大阵恢复衰减");
        }
      }
    } else {
      for (const arr of arrays.slice()) {
        if (arr.applied === engine.action_count) continue;
        arr.turns -= 1;
        if (arr.turns <= 0) {
          const i = arrays.indexOf(arr);
          if (i >= 0) arrays.splice(i, 1);
          engine.log_text(`${arr.name} 消散`);
        }
      }
    }
    engine.refresh_arrays(actor);
    if (arrays.some((a) => a.key === "huichun")) {
      const members = engine.players_alive();
      let total = 0;
      for (const m of members) {
        const lost = m.max_hp - m.hp;
        if (lost <= 0) continue;
        const amt = Math.trunc(lost * 0.50);
        engine.heal_unit(m, amt);
        total += amt;
      }
      if (total) engine.log_text(`回春阵：全队合计恢复 ${total} 生命`);
    }
  }

  // ---- 谋士 ----
  // 空城计：谋士回合结束时，为没有护盾的存活成员附加 25% 减伤（1 回合）
  function _kongcheng_tick(engine, actor) {
    if (!actor.buffs.some((b) => b.name === "空城计")) return;
    let n = 0;
    for (const m of engine.players_alive()) {
      if ((m.shield || 0) > 0) continue;
      engine.add_buff(m, "空城计·减伤", "reduce", 0.25, 1);
      n += 1;
    }
    if (n) engine.log_text(`空城计：${n} 名无护盾成员获得 25% 减伤（1 回合）`);
  }

  function _plot_expire(engine, e, key) {
    e.extra.plots = (e.extra.plots || []).filter((x) => x.key !== key);
    engine.sync_plots(e);
    const NAME = { weiyu: "未雨绸缪", diaohu: "调虎离山", lijian: "离间计" };
    e.buffs = (e.buffs || []).filter((b) => b.name !== NAME[key]);
    engine.log_text(`${e.name} 身上的谋划〔${NAME[key]}〕始终未触发，随时光消散`);
  }
  // 回合边界（每个谋士每边界只跑一次）：未触发的谋划倒计时 -1，归零自然消散
  function _plot_tick(engine, actor, boundary) {
    if (actor.side !== "player" || actor.profession !== "谋士") return;
    if (boundary === "start") { actor.extra._plot_boundary = 0; return; }
    if (actor.extra._plot_boundary === engine.action_count) return;
    actor.extra._plot_boundary = engine.action_count;
    for (const e of engine.enemies) {
      if (!e.alive || !e.extra || !e.extra.plots || !e.extra.plots.length) continue;
      for (const p of e.extra.plots.slice()) {
        if (p.applied === engine.action_count) continue;
        p.turns -= 1;
        if (p.turns <= 0) _plot_expire(engine, e, p.key);
      }
    }
    if (actor.extra.zhishang) {
      delete actor.extra.zhishang;
      actor.buffs = (actor.buffs || []).filter((b) => b.name !== "纸上谈兵");
      engine.log_text("纸上谈兵：纸上之论已过，我方伤害恢复");
    }
  }

  // 预判判定：该敌人“下一回合开始时”是否仍会触发这枚谋划。
  // 依据当前意图（敌人行动结束后立刻重算意图，即下回合要做的事）：
  //  - 下一回合不再攻击 → 陷阱必然落空 → 预判成功
  //  - 下一回合仍攻击，但该谋划在本回合它这次攻击就会被消耗掉 → 也算预判成功
  //  - 下一回合仍攻击且陷阱要留到那时才踩 → 没预判到，不返
  // 孙子兵法预判：看该敌人“下一次攻击”落在哪个回合边界。
  // 敌人每次行动完立刻重算意图，所以当前 intent 就是下回合要干的事。
  // 本回合它还会攻击（陷阱本回合即被踩掉）或下回合根本不攻击 → 都算预判成功，不返；
  // 只有“下回合开始时它仍会带着这枚陷阱来打”才算赌错。
  function _plot_fires_next_turn(engine, enemy, key) {
    if (!enemy.intent || enemy.intent.action !== "attack") return false;
    const order = engine.turn_order();
    const i = order.indexOf(enemy);
    const selfAhead = i > 0 && order.slice(0, i).some((a) => a.side === "enemy" && a.alive && a.intent && a.intent.action === "attack");
    return selfAhead;   // 它本回合轮不到，要拖到下回合才踩 → 陷阱还会触发
  }

  function _plot_skill(engine, actor, skill, targets) {
    const special = skill.special;
    if (special === "buju") {
      // 基础 8 点由 engine 统一按 skill.gain 发放，这里只加「每道敌袭 +2」
      const n = engine.enemies.filter((e) => e.alive && e.intent && e.intent.action === "attack").length;
      if (n) {
        engine.gain_res(actor, "计谋", n * 2);
        engine.log_text(`布局：窥见 ${n} 道敌袭，额外 +${n * 2} 计谋`);
      }
    } else if (special === "zhishang") {
      engine.add_buff(actor, "纸上谈兵", "damage_out", -0.10, 1);
      actor.extra.zhishang = true;
      engine.log_text("纸上谈兵：我方伤害−10%，直至本回合结束");
    } else if (special === "plot_kongcheng") {
      // 空城计：只作持续标记，减伤在谋士回合结束逐人发放，保证「无护盾成员」判定
      engine.add_buff(actor, "空城计", "plot", 0, 3);
      engine.log_text(`空城计：3回合内，回合结束为无护盾的我方成员附加减伤25%`);
    } else if (special === "plot_yihua") {
      const t = targets[0];
      if (!t || t.side !== "player") { engine.log_text("移花接木：需指定一名队友"); return; }
      t.extra.transfer = true;
      engine.add_buff(t, "移花接木", "reduce", 0, 1);
      engine.log_text(`移花接木：${t.name} 受到的伤害将转由生命最高的队友承受（1回合）`);
    } else if (special === "plot_andu") {
      const t = targets[0];
      if (!t || t.side !== "player") { engine.log_text("暗度陈仓：需指定一名队友"); return; }
      t.extra.andu = true; t.extra.hit_since_turn = false;
      engine.log_text(`暗度陈仓：${t.name} 下回合行动前若未受攻击，回复已损失生命50%`);
    } else if (special.startsWith("plot_")) {
      const key = special.slice(5);
      const turns = ({ weiyu: 3, diaohu: 2, lijian: 2 })[key] || 1;
      const PLOT_NAME = { weiyu: "未雨绸缪", diaohu: "调虎离山", lijian: "离间计" };
      let applied = 0;
      for (const t of targets) {
        if (t.side !== "enemy" || !t.alive) continue;
        if (!t.extra.plots) t.extra.plots = [];
        // 同种谋划不叠加，刷新为最长持续时间
        const old = t.extra.plots.find((x) => x.key === key && x.owner === actor.id);
        if (old) { old.turns = Math.max(old.turns, turns); old.applied = engine.action_count; }
        else t.extra.plots.push({ key, turns, owner: actor.id, applied: engine.action_count });
        if (!t.buffs.some((b) => b.name === PLOT_NAME[key])) engine.add_buff(t, PLOT_NAME[key], "plot", 0, turns);
        engine.sync_plots(t);
        applied++;
        engine.log_text(`${actor.name} 对 ${t.name} 施加谋划〔${skill.name}〕`);
      }
      // 孙子兵法：下一回合开始时该敌人已不会再踩到这个陷阱 = 预判成功，返还半价
      if (actor.passive === "sunzi" && applied) {
        const cost = (skill.cost && skill.cost["计谋"]) || 0;
        let refund = 0;
        for (const t of targets) {
          if (t.side !== "enemy" || !t.alive) continue;
          const willTrigger = _plot_fires_next_turn(engine, t, key);
          if (!willTrigger) {
            refund += Math.floor(cost / 2);
            engine.log_text(`孙子兵法：${t.name} 下一回合不会触及〔${skill.name}〕，预判成功`);
          } else {
            engine.log_text(`孙子兵法：${t.name} 下一回合仍会踩中〔${skill.name}〕，计谋不返`);
          }
        }
        if (refund) engine.gain_res(actor, "计谋", refund);
      }
    }
  }

  DT.professions = {
    cap_of, on_battle_start, on_turn_start, on_turn_end, after_damage, on_skill,
  };
})(window.DT = window.DT || {});
