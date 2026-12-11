/* 战斗引擎：排轴、行动、结算。 */
(function (DT) {
  const catalog = DT.catalog, damage = DT.damage, enemy_mod = DT.enemy, professions = DT.professions;
  const makeActor = DT.models.makeActor, makeEffect = DT.models.makeEffect;

  class BattleError extends Error {
    constructor(code, message) { super(message); this.code = code; this.message = message; }
  }
  DT.BattleError = BattleError;

  // ---- 详情文案 ----
  function pct_text(v) { return `${Math.round(Number(v || 0) * 100)}%`; }

  function buff_desc(b) {
    const p = Math.round(Number(b.value || 0) * 100);
    if (b.name === "空城计") return "回合结束为无护盾成员提供 25% 减伤";
    switch (b.kind) {
      case "damage_out": return `造成伤害 ${p >= 0 ? "+" : ""}${p}%`;
      case "speed": return `速度 ${p >= 0 ? "+" : ""}${p}%`;
      case "ling_pct": return `灵力 ${p >= 0 ? "+" : ""}${p}%`;
      case "qi_pct": return `气血 ${p >= 0 ? "+" : ""}${p}%`;
      case "hp_pct": return `最大生命 ${p >= 0 ? "+" : ""}${p}%`;
      case "attack_down": return `攻击力 −${p}%`;
      case "reduce": return `受到伤害 −${p}%`;
      case "heal_lost": return `回合末恢复已损失生命的 ${p}%`;
      case "lifesteal": return `造成伤害的 ${p}% 转为治疗`;
      case "fuzhen": return `符阵 ${b.value} 层`;
      case "plot": return "谋划标记，踩中即触发";
      case "refund": return "下次消耗刀芒时全额返还";
      case "dot": return `每次行动开始受到 ${p}% 灵力法伤`;
      case "time_down": return `下一次技能时间系数 −${Math.round(Number(b.value || 0) * 10) / 10}`;
      default: return "";
    }
  }

  function enemy_scope_text(sk) {
    const scope = sk.scope || "single";
    const name = scope === "all" ? "全体" : scope === "group" ? `群体${sk.n || 0}` : scope === "splash" ? `溅射${sk.n || 0}` : "单体";
    return `${name} · 系数 ${pct_text(sk.rate)}`;
  }

  function enemy_skill_desc(sk) {
    const e = sk.effect;
    if (!e) return "造成伤害";
    if (e.kind === "weaken") return `命中后使目标伤害 −${pct_text(e.value)}，持续 ${e.turns || 0} 回合`;
    if (e.kind === "slow") return `命中后使目标速度 −${pct_text(e.value)}，持续 ${e.turns || 0} 回合`;
    if (e.kind === "shield") return `攻击后自身获得 ${pct_text(e.value)} 最大生命的护盾`;
    if (e.kind === "drain") return `按造成伤害的 ${pct_text(e.value)} 恢复自身生命`;
    return "造成伤害";
  }

  function find(arr, pred) { for (const x of arr) if (pred(x)) return x; return null; }
  function round1(x) { return Math.round(x * 10) / 10; }
  function round2(x) { return Math.round(x * 100) / 100; }
  function round3(x) { return Math.round(x * 1000) / 1000; }
  function round4(x) { return Math.round(x * 10000) / 10000; }

  // 行动时间刻度：速度 100 的单位行动一次约 1000 时间，避免时间轴出现 0.001 这类小数
  const TIME_SCALE = 1000;
  function turn_gap(time_cost, speed) { return (time_cost * TIME_SCALE) / speed; }

  class Engine {
    constructor(players, enemies, seed, wave, mode) {
      this.players = players;
      this.enemies = enemies;
      this.actors = players.concat(enemies);
      this.seed = seed;
      this.wave = wave || 1;
      this.mode = mode || "normal";
      this.time = 0.0;
      this.seq = 1;
      this.action_count = 0;
      this.log = [];
      this.hit_seq = 0;
      this.hit_log = [];
      this.pending = null;
      this.over = false;
      this.victory = false;
      this.insert_queue = [];
      this.pending_extra = 0;
      this.pending_banned = [];
      this._yujian_extra = false;
      this._die_extra = false;
      this.hate = {};
      for (const p of players) this.hate[p.id] = 0;
      this.hulu_cap = Math.trunc(players.reduce((s, p) => s + damage.max_hp_of(p), 0) * 1.2);
      this.final_boss = find(enemies, (e) => !!e.extra.final) || null;
      for (const a of this.actors) {
        // 玩家必定先手：敌方初始行动时刻后移一格时间刻度（时间 = 1000 单位/速度）
        a.next_time = a.side === "enemy" ? 1 : 0;
        a.max_hp = damage.max_hp_of(a);
        a.hp = Math.min(a.hp, a.max_hp);
      }
      for (const p of players) professions.on_battle_start(this, p);
      for (const e of enemies) enemy_mod.decide(this, e);
      this.log_text(`第 ${this.wave} 波战斗开始`);
    }

    // ---- 基础 ----
    get(aid) { return find(this.actors, (a) => a.id === aid) || null; }
    players_alive() { return this.players.filter((p) => p.alive); }
    enemies_alive() { return this.enemies.filter((e) => e.alive); }

    log_text(text) {
      this.log.push({ seq: this.seq, text });
      if (this.log.length > 400) this.log.splice(0, 100);
    }

    add_effect(actor, bucket, key, value, turns) {
      actor[bucket].push(makeEffect(key, value, turns, this.action_count));
    }

    add_buff(actor, name, kind, value, turns, tag) {
      tag = tag || "";
      for (const b of actor.buffs) {
        if (b.name === name) {
          b.value = value; b.turns = Math.max(b.turns, turns); b.applied = this.action_count; b.tag = tag;
          return;
        }
      }
      actor.buffs.push({ name, kind, value, turns, applied: this.action_count, tag });
    }

    //资源获取
    gain_res(actor, key, amount, cap_override) {
      amount = Math.trunc(amount);
      if (amount <= 0) return;
      if (key === "剑气" && actor.passive === "jianxin") amount *= 2;
      if (key === "刀芒" && actor.passive === "daowu") amount = Math.ceil(amount * 1.25);
      if (key === "悬壶" && actor.passive === "jishi") amount = Math.ceil(amount * 1.50);
      const cap = cap_override !== undefined && cap_override !== null ? cap_override : professions.cap_of(actor, key);
      const current = actor.resources[key] || 0;
      const total = current + amount;
      if (cap <= 0) { actor.resources[key] = total; return; }
      if (key === "剑气" && actor.passive === "jianxin" && total > cap) {
        actor.extra.overflow = Math.min(1000, (actor.extra.overflow || 0) + (total - cap));
      }
      actor.resources[key] = Math.min(cap, total);
    }

    //资源消耗
    spend_res(actor, key, amount) {
      const current = actor.resources[key] || 0;
      if (current < amount) return false;
      actor.resources[key] = current - amount;
      return true;
    }

    //治疗
    heal_unit(actor, amount) {
      if (!actor.alive) return 0;
      if (actor.extra.huaxue) {
        const before = actor.resources["血海"] || 0;
        actor.resources["血海"] = Math.min(professions.cap_of(actor, "血海"), before + Math.trunc(amount));
        if (actor.resources["血海"] > 0) { actor.hp = Math.max(1, actor.hp); actor.alive = true; }
        return actor.resources["血海"] - before;
      }
      return damage.heal(actor, amount);
    }

    // ---- 伤害 ----
    deal_damage(target, amount, source, element, _shared) {
      if (!target || !target.alive || amount <= 0) return 0;
      amount = Math.trunc(amount);

      if (!_shared && target.side === "player" && target.extra.transfer) {
        const pool = this.players_alive().filter((p) => p !== target);
        if (pool.length) {
          let nt = pool[0];
          for (const p of pool) if (p.hp > nt.hp || (p.hp === nt.hp && p.slot < nt.slot)) nt = p;
          if (nt.hp > target.hp) { this.log_text(`移花接木：${target.name} 所受伤害转由 ${nt.name} 承受`); target = nt; }
        }
      }

      // 三才阵：先汇总原始伤害均摊，再逐人计算减伤、护盾
      if (!_shared && target.side === "player" && target.buffs.some((b) => b.name === "三才阵")) {
        const members = this.players_alive();
        if (members.length > 1) {
          const tr = damage.total_reduce(target);
          const tv = damage.effect_mult(target.vulnerable);
          const raw = amount / Math.max(1e-6, 1 - tr) / Math.max(1e-6, tv);
          const share = raw / members.length;
          let total = 0;
          for (const m of members) {
            let amt = Math.ceil(share * (1 - damage.total_reduce(m)) * damage.effect_mult(m.vulnerable));
            if (m.buffs.some((b) => b.name === "空城计·减伤") && !(m.shield > 0)) amt = Math.max(1, Math.trunc(amt * 0.75));
            total += this.deal_damage(m, amt, source, element, true);
          }
          return total;
        }
      }

      if (!_shared && target.side === "player" && target.buffs.some((b) => b.name === "空城计·减伤") && !(target.shield > 0)) {
        amount = Math.max(1, Math.trunc(amount * 0.75));
      }

      target.extra.hit_since_turn = true;
      const shield_before = target.shield;
      const absorbed = Math.min(target.shield, amount);
      target.shield -= absorbed;
      const hp_loss = amount - absorbed;

      if (target.extra.huaxue) {
        const blood = (target.resources["血海"] || 0) - hp_loss;
        target.resources["血海"] = Math.max(0, blood);
        if (blood <= 0) { target.hp = 0; target.alive = false; }
        else target.hp = 1;
      } else {
        target.hp -= hp_loss;
        if (target.hp <= 0) { target.hp = 0; target.alive = false; }
      }

      if (target.side === "enemy" && target.extra.charging && shield_before > 0 && target.shield === 0) {
        this._interrupt_charge(target);
      }

      if (source && source.side === "player" && source.buffs.some((b) => b.name === "斗转星移阵")) {
        this.heal_unit(source, Math.trunc(amount * 0.20));
      }

      if (source && source.side === "player") {
        this.hate[source.id] = (this.hate[source.id] || 0) + amount;
      }

      if (target.side === "enemy" && target.template === "复仇" && hp_loss > 0) {
        let acc = (target.extra.revenge_acc || 0) + hp_loss;
        const threshold = Math.max(1, Math.ceil(target.max_hp * 0.20));
        if (acc >= threshold) {
          acc -= threshold;
          this.insert_queue.push(target.id);
          this.log_text(`${target.name} 触发复仇，插入一次额外行动`);
        }
        target.extra.revenge_acc = acc;
      }

      professions.after_damage(this, source, target, amount, hp_loss);

      this.hit_seq += 1;
      this.hit_log.push({ id: this.hit_seq, targetId: target.id, amount: amount, element: element || "" });
      if (this.hit_log.length > 40) this.hit_log.splice(0, this.hit_log.length - 40);

      if (!target.alive) this._on_death(target, source);

      if (target.extra.final && target.alive) this._final_stage_check(target);

      return hp_loss;
    }

    _interrupt_charge(actor) {
      actor.extra.charging = false;
      actor.extra.charge_boost = 0.0;
      this.add_effect(actor, "vulnerable", "经脉断裂", 0.15, 1);
      this.log_text(`${actor.name} 的蓄力被打断，增伤作废并附加经脉断裂`);
      if (actor.extra.final) { actor.extra.stun = 1; actor.extra.charged = false; }
    }

    _on_death(actor, source) {
      const killer = source && source.name ? source.name : "";
      if (actor.side === "enemy") {
        this.log_text(killer ? `${actor.name} 被 ${killer} 击破` : `${actor.name} 被击破`);
        if (actor.extra.puppet) {
          if (this.final_boss && this.final_boss.alive) {
            for (const e of this.enemies_alive()) this.add_effect(e, "vulnerable", "傀儡被击破", 0.05, -1);
            this._sync_puppets();
          }
        } else {
          if (actor.extra.boss) {
            for (const e of this.enemies) {
              if (e !== actor && e.alive) {
                e.alive = false; e.hp = 0;
                this.log_text(`${e.name} 随头目溃散`);
              }
            }
          }
        }
      } else {
        this.log_text(killer ? `${actor.name} 被 ${killer} 击倒阵亡` : `${actor.name} 阵亡`);
      }
    }

    _sync_puppets() {
      const boss = this.final_boss;
      if (!boss) return;
      const alive = this.enemies.filter((e) => e.extra.puppet && e.alive);
      const has = boss.reduce.some((e) => e.key === "傀儡护持");
      if ((boss.extra.stage || 1) === 3 && alive.length && !has) {
        this.add_effect(boss, "reduce", "傀儡护持", 0.25, -1);
      }
      if ((!alive.length || (boss.extra.stage || 1) !== 3) && has) {
        boss.reduce = boss.reduce.filter((e) => e.key !== "傀儡护持");
      }
    }

    _final_stage_check(boss) {
      const stage = boss.extra.stage || 1;
      if (stage === 1 && boss.hp <= boss.max_hp * 0.50) {
        boss.hp = Math.max(boss.hp, Math.ceil(boss.max_hp * 0.50));
        boss.extra.stage = 2;
        boss.extra.stage2_heal = true;
        boss.element = "阳";
        boss.speed = (boss.extra.base_speed || 66) + 14;
        this.log_text("最终头目进入第二阶段，属性转为阳");
      } else if (stage === 2 && boss.hp <= boss.max_hp * 0.20) {
        boss.hp = Math.max(boss.hp, Math.ceil(boss.max_hp * 0.20));
        boss.extra.stage = 3;
        boss.element = "调和";
        boss.speed = boss.extra.base_speed || 66;
        boss.qi = Math.ceil(boss.qi * 1.50);
        boss.extra.charged = false;
        const puppets = this.enemies.filter((e) => e.alive && e.extra.puppet);
        for (const p of puppets) {
          for (const pl of this.players_alive()) {
            const amount = damage.enemy_damage_of(boss, pl, 0.50);
            this.deal_damage(pl, amount, boss);
          }
          this.heal_unit(boss, Math.trunc(boss.max_hp * 0.15));
          p.alive = false; p.hp = 0;
        }
        this._sync_puppets();
        this.log_text("最终头目进入第三阶段，傀儡自爆");
      }
    }

    // ---- 排轴 ----
    next_actor() {
      if (this.insert_queue.length) {
        const aid = this.insert_queue.shift();
        const a = this.get(aid);
        if (a && a.alive) return [a, true];
      }
      const cands = this.actors.filter((a) => a.alive);
      if (!cands.length) return [null, false];
      let best = cands[0];
      for (const a of cands) {
        if (a.next_time < best.next_time ||
            (a.next_time === best.next_time && a.speed > best.speed) ||
            (a.next_time === best.next_time && a.speed === best.speed && a.slot < best.slot)) best = a;
      }
      return [best, false];
    }

    turn_order() {
      const arr = this.actors.filter((a) => a.alive);
      arr.sort((a, b) => {
        if (a.next_time !== b.next_time) return a.next_time - b.next_time;
        if (a.speed !== b.speed) return b.speed - a.speed;
        return a.slot - b.slot;
      });
      return arr;
    }

    begin_turn(actor) {
      const ts = actor.extra.temp_shield; delete actor.extra.temp_shield;
      if (ts) actor.shield = 0;
      const s2 = actor.extra.stage2_heal; delete actor.extra.stage2_heal;
      if (s2) { actor.hp = actor.max_hp; this.log_text(`${actor.name} 生命回满`); }
      if (actor.extra.huaxue) actor.hp = (actor.resources["血海"] || 0) > 0 ? 1 : 0;
      // 剑过留痕：每次行动开始按施加者当前灵力结算 60% 调和属性法伤
      for (const b of actor.buffs) {
        if (b.name !== "剑过留痕") continue;
        const source = this.get(b.tag);
        if (!source) continue;
        const [dot] = damage.damage_of(source, actor, 0.0, Number(b.value || 0), "调和", 0, this.coeff_override(source));
        this.log_text(`${actor.name} 的剑过留痕发作，受到 ${dot} 点调和属性法伤`);
        this.deal_damage(actor, dot, source, "调和");
        if (!actor.alive) break;
      }
      if (actor.side === "player") {
        // 叠浪：记录「上一次行动是否消耗拳罡」，供本回合判断额外行动
        actor.extra.prev_spent_quangan = !!actor.extra.spent_quangan;
        actor.extra.spent_quangan = false;
        if (actor.extra.andu) {
          if (!actor.extra.hit_since_turn) {
            const lost = actor.max_hp - actor.hp;
            this.heal_unit(actor, Math.trunc(lost * 0.50));
            this.log_text(`暗度陈仓：${actor.name} 未受攻击，恢复已损失生命的50%`);
          }
          delete actor.extra.andu;
        }
        actor.extra.hit_since_turn = false;
        professions.on_turn_start(this, actor);
      }
    }

    end_turn(actor) {
      if (actor.side === "player") {
        // 回春阵由阵师回合末统一结算一次，避免每名队员各自结束回合时重复触发
        professions.on_turn_end(this, actor);
      }
      this.tick_effects(actor);
    }

    tick_effects(actor) {
      for (const bucket of ["reduce", "vulnerable", "amplify"]) {
        const items = actor[bucket];
        for (const e of items.slice()) {
          if (0 < e.turns && e.applied < this.action_count) {
            e.turns -= 1;
            if (e.turns <= 0) { const i = items.indexOf(e); if (i >= 0) items.splice(i, 1); }
          }
        }
      }
      for (const b of actor.buffs.slice()) {
        if (0 < b.turns && b.applied < this.action_count) {
          b.turns -= 1;
          if (b.turns <= 0) { const i = actor.buffs.indexOf(b); if (i >= 0) actor.buffs.splice(i, 1); }
        }
      }
    }

    advance(max_steps) {
      max_steps = max_steps || 800;
      let steps = 0;
      this._plot_marked = false;
      while (!this.over && steps < max_steps) {
        steps += 1;
        this.check_end();
        if (this.over) break;
        const [actor, inserted] = this.next_actor();
        if (!actor) break;
        if (!inserted) this.time = Math.max(this.time, actor.next_time);
        this.action_count += 1;
        this.begin_turn(actor);
        if (actor.side === "enemy" && !this._plot_marked) { this._plot_marked = true; const _m = this.players.find((p) => p.alive && p.profession === "谋士"); if (_m) professions.on_turn_start(this, _m); }
        if (!actor.alive) continue;
        if ((actor.extra.stun || 0) > 0) {
          actor.extra.stun -= 1;
          this.log_text(`${actor.name} 处于昏迷，跳过本次行动`);
          this.end_turn(actor);
          if (!inserted) actor.next_time = this.time + turn_gap(1.0, damage.effective_speed(actor));
          continue;
        }
        if (actor.side === "player") { this._plot_marked = true; this.pending = this.make_pending(actor); return; }
        this.enemy_act(actor, inserted);
      }
      this.pending = null;
    }

    check_end() {
      if (this.over) return true;
      if (!this.players.some((p) => p.alive)) {
        this.over = true; this.victory = false; this.pending = null;
        this.log_text("全员阵亡，战斗失败"); return true;
      }
      if (!this.enemies.some((e) => e.alive)) {
        this.over = true; this.victory = true; this.pending = null;
        this.log_text("敌人全部清除，战斗胜利"); return true;
      }
      return false;
    }

    // ---- 玩家行动 ----
    make_pending(actor) {
      const entries = [];
      const banned = this.pending_banned;
      const skill_ids = actor.skills.slice();
      const damage_specials = ["jianzhen", "jiankaitianmen", "baoyuanshouyi", "xueyuan", "feixian", "xuanyin", "tianjian", "bamen"];
      for (const sid of skill_ids) {
        const skill = catalog.get_skill(sid);
        const [usable, reason] = this.skill_usable(actor, skill);
        const entry = {
          id: sid, name: skill.name, element: skill.element,
          scope: skill.scope, scopeN: skill.scope_n,
          desc: skill.desc, usable,
          cost: skill.cost, gain: skill.gain, timeCost: skill.time_cost,
          special: skill.special || "",
        };
        if (sid === "zhen_bamen") { entry.arrayCount = (actor.extra.arrays || []).length; const rk = Object.keys(actor.resources || {}).find(k => k.includes("阵盘")); entry.discCount = rk ? Math.trunc(actor.resources[rk] || 0) : 0; }
        if (banned.includes(sid)) { entry.usable = false; entry.reason = "额外行动中禁用"; }
        if (skill.special && skill.special.startsWith("attach_")) entry.actionLabel = "设蛊";
        const costLabel = this.cost_label(actor, skill);
        if (costLabel) entry.costLabel = costLabel;
        entry.specialReady = this.special_ready(actor, skill);
        if (usable) {
          const has_damage = (skill.phys_rate + skill.magic_rate > 0) || damage_specials.includes(skill.special);
          if (has_damage && !["ally", "ally_group", "ally_all", "self"].includes(skill.scope)) {
            Object.assign(entry, this.preview_skill(actor, skill));
          }
          Object.assign(entry, this.preview_support(actor, skill));
        }
        entries.push(entry);
      }
      const pending = { actorId: actor.id, actorName: actor.name, actorProfession: actor.profession, skills: entries };
      if (this.pending_extra > 0) { pending.extra = true; pending.remaining = this.pending_extra; }
      return pending;
    }

    skill_usable(actor, skill) {
      for (const key in skill.cost) {
        let amount = skill.cost[key];
        if (actor.passive === "quankai" && key === "拳罡") amount = Math.ceil(amount * 0.5);
        if ((actor.resources[key] || 0) < amount) return [false, `${key}不足`];
      }
      const sp = skill.special;
      if ((sp === "jianzhen" || sp === "jiankaitianmen") && (actor.resources["剑气"] || 0) < 1) return [false, "剑气不足"];
      if (sp === "xueyuan" && (actor.resources["血海"] || 0) < 20) return [false, "血海不足"];
      if ((skill.scope === "ally" || skill.scope === "ally_group") && !this.players_alive().length) return [false, "无友方目标"];
      if (!["self", "ally_all", "ally_group", "ally"].includes(skill.scope) && !this.enemies_alive().length) return [false, "无敌方目标"];
      return [true, ""];
    }

    rates_for(actor, skill, spent) {
      spent = spent || {};
      let p = skill.phys_rate, m = skill.magic_rate;
      const sp = skill.special;
      if (sp === "jianzhen") { p = m = (spent["剑气"] || 0) * 0.0025; }
      else if (sp === "jiankaitianmen") {
        const qi = spent["剑气"] !== undefined ? spent["剑气"] : (actor.resources["剑气"] || 0);
        p = 0.25 + 0.001 * qi; m = 0.50 + 0.001 * qi;
      } else if (sp === "baoyuanshouyi") {
        p = 0.50 + 0.12 * (spent["拳罡"] !== undefined ? spent["拳罡"] : (actor.resources["拳罡"] || 0));
      } else if (sp === "xueyuan") {
        m = Math.min(4.0, (spent["血海"] || 0) / 20.0);
      } else if (sp === "feixian" || sp === "xuanyin") {
        m = ((actor.resources["剑气"] || 0) >= 100 || spent["剑气"]) ? 0.80 : 0.0;
      }
      return [p, m];
    }

    amp_for(actor, skill, spent) {
      let amp = 0.0;
      if (skill.special === "jiankaitianmen") {
        let pct = actor.hp / Math.max(1, actor.max_hp);
        if (actor.extra.huaxue) pct = Math.min(1.0, (actor.resources["血海"] || 0) / Math.max(1, actor.max_hp));
        amp += 0.25 * pct;
      }
      if (actor.profession === "刀客" && actor.passive === "dakai" && skill.cost["刀芒"]) amp += 0.50;
      // 磨刀：下一次消耗刀芒的技能增伤，可叠 2 层，加算
      if (actor.profession === "刀客" && skill.cost && skill.cost["刀芒"]) {
        const stacks = Math.min(2, actor.extra.modao_stacks || 0);
        if (stacks > 0) amp += 0.35 * stacks;
      }
      // 陷阵：按已损失生命获得增伤，最高 +50%
      if (skill.id === "dao_xianzhen") {
        const lost = 1 - actor.hp / Math.max(1, actor.max_hp);
        amp += Math.min(0.50, Math.max(0, lost));
      }
      return amp;
    }

    coeff_override(actor) {
      for (const p of this.players) {
        if (p.profession === "阵师" && p.passive === "hundun") {
          const arrs = (p.extra.arrays || []).length + ((p.extra.zhenji || 0) > 0 ? 1 : 0);
          if (arrs >= 4) return 1.50;
        }
      }
      return null;
    }

    preview_skill(actor, skill) {
      const enemies = this.enemies_alive();
      if (!enemies.length) return { previewDamage: 0 };
      const target = enemies[0];
      const previewSpent = this._preview_spent(actor, skill);
      const [p, m] = this.rates_for(actor, skill, previewSpent);
      // 拳意预览包含本次耗罡即将获得的一层；实际结算仍由 _pay_costs 叠层
      let outExtra = 0.0;
      if (actor.profession === "武夫" && (actor.extra.quanyi_stacks || 0) < 3) {
        let cost = (skill.cost && skill.cost["拳罡"]) || 0;
        if (actor.passive === "quankai") cost = Math.ceil(cost * 0.5);
        if ((previewSpent["拳罡"] || 0) > 0 || (cost > 0 && (actor.resources["拳罡"] || 0) >= cost)) outExtra = 0.20;
      }
      const [amount, info] = damage.damage_of(actor, target, p, m, skill.element,
        this.amp_for(actor, skill, {}), this.coeff_override(actor), outExtra);
      return { previewDamage: amount, previewPhys: info.phys, previewMagic: info.magic, previewCoeff: info.coeff };
    }

    _preview_spent(actor, skill) {
      const sp = skill.special;
      if (sp === "jianzhen") return { "剑气": Math.min(500, actor.resources["剑气"] || 0) };
      if (sp === "jiankaitianmen") return { "剑气": actor.resources["剑气"] || 0 };
      if (sp === "baoyuanshouyi") {
        const amt = actor.resources["拳罡"] || 0;
        return { "拳罡": actor.passive === "quankai" ? Math.ceil(amt * 0.5) : amt };
      }
      if (sp === "xueyuan") return { "血海": Math.trunc((actor.resources["血海"] || 0) * 0.8) };
      return {};
    }

    // 该技能在当前状态下是否会触发职业特殊机制（技能坞下划线提示）
    special_ready(actor, skill) {
      if (actor.side !== "player") return false;
      const res = actor.resources;
      const sp = skill.special;
      const qi = Math.trunc(res["剑气"] || 0);
      if (actor.extra.xushi) return true;
      if (actor.profession === "剑仙") {
        const spendsQi = ["yujian", "feixian", "xuanyin", "jianzhen", "tianjian", "jiankaitianmen"].includes(sp);
        if (spendsQi && qi * 2 >= professions.cap_of(actor, "剑气")) return true;
        if (sp === "feixian" || sp === "xuanyin") return qi >= 100;
        if (sp === "tianjian") return qi > 400;
        if (sp === "jianzhen" || sp === "jiankaitianmen") return qi >= 1;
      }
      if (actor.profession === "武夫") {
        if (skill.id === "wu_die") return !!actor.extra.prev_spent_quangan;
        if (skill.cost && skill.cost["拳罡"]) return (actor.extra.quanyi_stacks || 0) < 3;
      }
      if (actor.profession === "刀客" && skill.cost && skill.cost["刀芒"]) {
        if (actor.buffs.some((b) => b.name === "藏刀")) return true;
        if ((actor.extra.modao_stacks || 0) > 0) return true;
      }
      if (actor.profession === "天师" && skill.cost && skill.cost["符箓"]) {
        if (actor.passive === "wulei") return true;
        if ((actor.extra.fuzhen_stacks || 0) === 4) return true;
      }
      if (sp === "bamen") return (res["阵盘"] || 0) > 0;
      if (sp === "buju") return this.enemies.some((e) => e.alive && e.intent && e.intent.action === "attack");
      return false;
    }

    // 剑仙等按下当前资源实时变化的消耗/获得文案（技能坞用）
    cost_label(actor, skill) {
      const qi = Math.trunc(actor.resources["剑气"] || 0);
      switch (skill.special) {
        case "yujian":
          return qi >= 500 ? "耗 剑气500" : "得 剑气200";
        case "feixian":
        case "xuanyin":
          return qi >= 100 ? "耗 剑气100" : "剑气<100";
        case "jianzhen": {
          const amt = Math.min(500, qi);
          return amt > 0 ? `耗 剑气${amt}` : "剑气不足";
        }
        case "tianjian":
          return qi > 400 ? "耗 剑气150" : "剑气≤400";
        case "jiankaitianmen":
          return `耗 剑气${qi}`;
        default:
          return null;
      }
    }

    // 辅助技能的预计数值：直接治疗、护盾与资源获得
    preview_support(actor, skill) {
      const sp = skill.special;
      const out = {};
      const ling = damage.effective_stat(actor, "ling");
      if (sp === "yi_miao" || sp === "yi_xuan") {
        out.previewHeal = Math.ceil(ling * skill.magic_rate);
      } else if (sp === "yi_nang") {
        out.previewHeal = Math.ceil(ling * skill.magic_rate);
        const cap = this.hulu_cap;
        const cur = actor.resources["悬壶"] || 0;
        let gain = Math.ceil(cap * 0.20 + cur * 0.50);
        if (actor.passive === "jishi") gain = Math.ceil(gain * 1.5);
        out.previewGain = Math.max(0, Math.min(cap, cur + gain) - cur);
      } else if (sp === "renxin") {
        const pool = Math.floor((actor.resources["悬壶"] || 0) / 2);
        const n = Math.max(1, this.players_alive().length);
        out.previewShield = Math.floor(pool / n);
      }
      return out;
    }

    submit(seq, actor_id, skill_id, target_id) {
      if (seq !== this.seq) throw new BattleError(409, "seq 不匹配，请重新拉取状态");
      if (this.over) throw new BattleError(409, "战斗已结束");
      if (!this.pending || this.pending.actorId !== actor_id) throw new BattleError(409, "当前不是该角色的行动回合");
      const actor = this.get(actor_id);
      if (!actor || !actor.alive) throw new BattleError(400, "角色不可行动");
      if (this.pending_banned.includes(skill_id)) throw new BattleError(400, "该技能在额外行动中禁用");
      if (!actor.skills.includes(skill_id))
        throw new BattleError(400, "技能不属于该角色");
      const skill = catalog.get_skill(skill_id);
      const [usable, reason] = this.skill_usable(actor, skill);
      if (!usable) throw new BattleError(400, reason);

      const extra = this.pending_extra;
      if (extra > 0) this.action_count += 1;

      this._resolve(actor, skill, target_id);

      if (this.check_end()) { this.pending = null; return; }

      if (extra > 0) {
        this.pending_extra -= 1;
        if (this.pending_extra > 0) { this.seq += 1; this.pending = this.make_pending(actor); return; }
        this.pending_banned = [];
        this._finish_player_turn(actor, skill);
        return;
      }

      if (this._yujian_extra) {
        this._yujian_extra = false;
        this.pending_extra = 2;
        this.pending_banned = ["sword_yujian"];
        this.seq += 1;
        this.pending = this.make_pending(actor);
        return;
      }

      // 叠浪：上回合消耗过拳罡，本回合追加 1 次行动
      if (this._die_extra) {
        this._die_extra = false;
        this.pending_extra = 1;
        this.pending_banned = ["wu_die"];
        this.seq += 1;
        this.pending = this.make_pending(actor);
        return;
      }

      this._finish_player_turn(actor, skill);
    }

    _finish_player_turn(actor, skill) {
      if (actor.alive) {
        let time_cost = skill.time_cost || Math.max(0.7, Math.min(2.0, skill.phys_rate + skill.magic_rate));
        this.end_turn(actor);
        const spd = damage.effective_speed(actor) * (actor.extra.xushi_spd ? 0.75 : 1);
        delete actor.extra.xushi_spd;
        time_cost = Math.max(0.3, time_cost);
        actor.next_time = this.time + turn_gap(time_cost, spd);
      }
      this.seq += 1;
      this.advance();
    }

    // ---- 技能结算 ----
    _pay_costs(actor, skill, flags) {
      const sp = skill.special;
      const spent = {};
      const res = actor.resources;
      if (sp === "feixian" || sp === "xuanyin") {
        if ((res["剑气"] || 0) >= 100) { res["剑气"] -= 100; spent["剑气"] = 100; }
      } else if (sp === "jianzhen") {
        const amt = Math.min(500, res["剑气"] || 0);
        res["剑气"] = (res["剑气"] || 0) - amt; spent["剑气"] = amt;
      } else if (sp === "jiankaitianmen") {
        const amt = res["剑气"] || 0; res["剑气"] = 0; spent["剑气"] = amt;
      } else if (sp === "tianjian") {
        if ((res["剑气"] || 0) > 400) { res["剑气"] -= 150; spent["剑气"] = 150; flags.tianjian_extra = true; }
      } else if (sp === "baoyuanshouyi") {
        let amt = res["拳罡"] || 0;
        if (actor.passive === "quankai") amt = Math.ceil(amt * 0.5);
        res["拳罡"] = Math.max(0, (res["拳罡"] || 0) - amt); spent["拳罡"] = amt;
      } else if (sp === "xueyuan") {
        const amt = Math.trunc((res["血海"] || 0) * 0.8);
        res["血海"] = (res["血海"] || 0) - amt; spent["血海"] = amt;
      } else {
        for (const key in skill.cost) {
          let amt = skill.cost[key];
          if (actor.passive === "quankai" && key === "拳罡") amt = Math.ceil(amt * 0.5);
          amt = Math.min(amt, res[key] || 0);
          res[key] = (res[key] || 0) - amt; spent[key] = amt;
        }
      }

      if (actor.passive === "jiangu" && spent["剑气"]) {
        res["剑气"] = Math.min(professions.cap_of(actor, "剑气"),
          (res["剑气"] || 0) + Math.ceil(spent["剑气"] * 0.25));
      }
      if (actor.profession === "刀客" && actor.passive === "dakai" && spent["刀芒"]) {
        const extra = Math.ceil(spent["刀芒"] * 0.5);
        if ((res["刀芒"] || 0) >= extra) {
          res["刀芒"] -= extra; spent["刀芒"] += extra; flags.dakai = true;
        }
      }
      if (actor.profession === "血御" && actor.passive === "feixue" && spent["血海"]) {
        if ((res["血海"] || 0) >= 1000) {
          res["血海"] -= 1000; spent["血海"] += 1000; flags.feixue = true;
        }
      }
      // 拳意在本次技能伤害前生效；藏刀与快刀共用本回合的刀芒消耗记录
      if (spent["拳罡"]) {
        actor.extra.spent_quangan = true;
        if (actor.profession === "武夫") {
          const stacks = Math.min(3, (actor.extra.quanyi_stacks || 0) + 1);
          actor.extra.quanyi_stacks = stacks;
          this.add_buff(actor, "拳意", "damage_out", stacks * 0.20, -1);
          this.log_text(`${actor.name} 获得 1 层拳意：当前 ${stacks} 层，伤害 +${stacks * 20}%`);
        }
      }
      if (spent["刀芒"] && actor.profession === "刀客") actor.extra.cangdao_spent = true;
      if (spent["刀芒"] && actor.extra.kuaidao_active) actor.extra.kuaidao_spent = true;
      return spent;
    }

    _resolve(actor, skill, target_id) {
      const flags = {};
      const qi_before = actor.resources["剑气"] || 0;
      const spent = this._pay_costs(actor, skill, flags);
      const cost_txt = Object.keys(spent).filter((k) => spent[k] > 0).map((k) => `${k}${spent[k]}`).join(" ");
      this.log_text(`${actor.name} 施放「${skill.name}」${cost_txt ? "（耗 " + cost_txt + "）" : ""}`);
      if (!skill.special && skill.gain) {
        this.log_text(`${actor.name} 获得 ${Object.entries(skill.gain).map(([k, v]) => `${k}${v}`).join(" ")}`);
      }
      let [p_rate, m_rate] = this.rates_for(actor, skill, spent);
      if ((skill.special === "feixian" || skill.special === "xuanyin") && !spent["剑气"]) {
        p_rate = skill.phys_rate; m_rate = 0.0;
      }
      let amp = this.amp_for(actor, skill, spent);
      if (actor.extra.xushi) {
        amp += 0.30;
        delete actor.extra.xushi;
        actor.extra.xushi_spd = true;
        this.log_text(`${actor.name} 蓄势：本次行动伤害 +30%，速度 −25%`);
      }
      const coeff = this.coeff_override(actor);
      let total = 0;
      const special = skill.special;

      const targets = this._targets(actor, skill, target_id);

      if (special === "yujian") {
        for (const [t, decay] of targets) {
          const [amount] = damage.damage_of(actor, t, p_rate * decay, m_rate * decay, skill.element, amp, coeff);
          total += this.deal_damage(t, amount, actor, skill.element);
        }
        if (qi_before < 500) {
          this.gain_res(actor, "剑气", 200);
          this.add_buff(actor, "御剑加速", "speed", 0.50, 1);
          this.log_text("御剑：获得200剑气，速度提升50%");
        } else {
          actor.resources["剑气"] = Math.max(0, (actor.resources["剑气"] || 0) - 500);
          spent["剑气"] = 500;
          this._yujian_extra = true;
          this.log_text("御剑：消耗500剑气，获得2次额外行动");
        }
      } else if (special === "ningxue") {
        const blood = actor.resources["血海"] || 0;
        const gain = Math.ceil(blood * 0.20);
        actor.resources["血海"] = Math.min(professions.cap_of(actor, "血海"), blood + gain);
        this.log_text(`凝血术：恢复${gain}点血海`);
      } else if (special === "yi_miao" || special === "yi_nang" || special === "yi_xuan") {
        const heal = damage.ceil(damage.effective_stat(actor, "ling") * m_rate);
        for (const [t] of targets) this.heal_unit(t, heal);
        this.log_text(`${skill.name}：为友方各恢复 ${heal} 点生命`);
      } else if (special === "renxin") {
        // 由 professions._medic_skill 处理
      } else {
        for (const [t, decay] of targets) {
          const [amount, info] = damage.damage_of(actor, t, p_rate * decay, m_rate * decay, skill.element, amp, coeff);
          if (amount <= 0) continue;
          this.deal_damage(t, amount, actor, skill.element);
          total += amount;
          let coeff_text = "";
          if (info.coeff !== 1.0 && t.side === "enemy") coeff_text = `（${skill.element}克${t.element} ×${info.coeff}）`;
          this.log_text(`${actor.name} 使用 ${skill.name}，对 ${t.name} 造成 ${amount} 点伤害${coeff_text}`);
        }
      }

      if (flags.tianjian_extra) {
        const enemies = this.enemies_alive();
        if (enemies.length) {
          const tgt = this.get(target_id);
          const main = (tgt && tgt.alive) ? tgt : enemies[0];
          for (const [t, decay] of this.splash_targets(main, 1)) {
            const [amount] = damage.damage_of(actor, t, 0.0, 1.00 * decay, "阳", amp, coeff);
            this.deal_damage(t, amount, actor, "阳");
            total += amount;
          }
          this.log_text("天剑：追加100%阳属性法伤（溅射1）");
        }
      }

      if (skill.special === "chuanxin" && targets.length) {
        for (const [t] of targets) {
          if (t.alive) { this.add_effect(t, "vulnerable", "经脉断裂", 0.15, 1); this.log_text(`透骨崩：${t.name} 获得经脉断裂（受伤+15%）`); }
        }
      }

      if (special === "xueyuan" && (spent["血海"] || 0) > 5000) {
        const shield = Math.ceil((spent["血海"] - 5000) * 0.25);
        actor.shield += shield; actor.extra.temp_shield = true;
        this.log_text(`血渊：超过5000的血海按25%转化，获得${shield}护盾`);
      }

      if (flags.feixue && targets.length) {
        const t = targets[0][0];
        const [amount] = damage.damage_of(actor, t, 0.0, 1.10, "阴", amp, coeff);
        total += this.deal_damage(t, amount, actor, "阴");
        this.log_text(`沸血：追加110%阴属性法伤，造成 ${amount} 点伤害`);
      }

      // 剑气在施放前至少达到上限一半时，耗剑气技能给所有命中目标附加持续伤害
      if (actor.profession === "剑仙" && spent["剑气"] &&
          qi_before * 2 >= professions.cap_of(actor, "剑气")) {
        for (const [t] of targets) {
          if (t.side !== "enemy" || !t.alive) continue;
          this.add_buff(t, "剑过留痕", "dot", 0.60, 2, actor.id);
          this.log_text(`${t.name} 获得剑过留痕：每次行动开始受到 60% 调和属性法伤，持续 2 回合`);
        }
      }

      if (skill.special === "xushi") {
        actor.extra.xushi = true;
        this.log_text(`${actor.name} 蓄势待发：下一次行动伤害 +30%、速度 −25%`);
      }

      professions.on_skill(this, actor, skill, targets.map((x) => x[0]), spent, total);

      for (const key in skill.gain) this.gain_res(actor, key, skill.gain[key]);

      // 叠浪：上回合消耗过拳罡 → 本次追加 1 次行动
      if (skill.id === "wu_die" && actor.extra.prev_spent_quangan) {
        this._die_extra = true;
        this.log_text("叠浪：上一层的拳罡尚未散去，追加一次行动");
      }
      // 磨刀：消耗刀芒后叠层清零
      if (spent["刀芒"] && (actor.extra.modao_stacks || 0) > 0) actor.extra.modao_stacks = 0;

      if (spent["剑气"] && actor.passive === "jianxin") actor.extra.overflow = 0;
    }

    _targets(actor, skill, target_id) {
      const scope = skill.scope;
      if (scope === "self") return [[actor, 1.0]];
      if (scope === "ally_all") return this.players_alive().map((p) => [p, 1.0]);
      if (scope === "ally_group") {
        const allies = this.players_alive();
        let idx = allies.findIndex((p) => p.id === target_id);
        if (idx < 0) idx = 0;
        const n = skill.scope_n;
        const sel = allies.slice(Math.max(0, idx - n), idx + n + 1);
        return (sel.length ? sel : allies.slice(0, 1)).map((p) => [p, 1.0]);
      }
      if (scope === "ally") {
        let ally = this.get(target_id);
        if (!ally || ally.side !== "player" || !ally.alive) {
          const a = this.players_alive(); ally = a.length ? a[0] : actor;
        }
        return [[ally, 1.0]];
      }
      const enemies = this.enemies_alive();
      if (!enemies.length) return [];
      if (scope === "all" || scope === "enemy_all") return enemies.map((e) => [e, 1.0]);
      let main = this.get(target_id);
      if (!main || main.side !== "enemy" || !main.alive) main = enemies[0];
      if (scope === "single") return [[main, 1.0]];
      if (scope === "group") {
        const idx = enemies.indexOf(main);
        const n = skill.scope_n;
        return enemies.slice(Math.max(0, idx - n), idx + n + 1).map((e) => [e, 1.0]);
      }
      if (scope === "splash") return this.splash_targets(main, skill.scope_n);
      return [[main, 1.0]];
    }

    splash_targets(main, n) {
      const enemies = this.enemies_alive();
      if (!enemies.includes(main)) return enemies.slice(0, 1).map((e) => [e, 1.0]);
      const idx = enemies.indexOf(main);
      const out = [];
      for (let i = 0; i < enemies.length; i++) {
        const d = Math.abs(i - idx);
        if (d > n) continue;
        const decay = d === 0 ? 1.0 : (d === 1 ? 0.75 : 0.5);
        out.push([enemies[i], decay]);
      }
      return out;
    }

    extra_hit(actor, main, phys, magic, element, splashes, tag) {
      for (const [t, decay] of this.splash_targets(main, splashes || 0)) {
        const [amount] = damage.damage_of(actor, t, phys * decay, magic * decay, element, null, this.coeff_override(actor));
        this.deal_damage(t, amount, actor, element);
      }
      if (tag) this.log_text(`${tag}：对 ${main.name} 及其周围造成伤害`);
    }

    // 五雷正法：一道天雷命中主目标与相邻目标，按目标记录伤害与克制
    thunder_strike(actor, main) {
      const hits = [];
      for (const [t, decay] of this.splash_targets(main, 1)) {
        const [amount, info] = damage.damage_of(actor, t, 0.0, 0.25 * decay, "阳", 0, this.coeff_override(actor));
        this.deal_damage(t, amount, actor, "阳");
        hits.push({ name: t.name, amount, coeff: info.coeff, element: t.element });
      }
      if (!hits.length) return;
      const names = hits.map((h) => h.name).join("、");
      const same = hits.every((h) => h.amount === hits[0].amount);
      const nums = same ? String(hits[0].amount) : hits.map((h) => h.amount).join("／");
      const c = hits.find((h) => h.coeff !== 1);
      const coeffText = c ? `（阳克${c.element} ×${c.coeff}）` : "";
      this.log_text(`五雷正法：天雷劈下对 ${names} 造成了 ${nums} 点伤害${coeffText}`);
    }

    // ---- 敌人行动 ----
    _enemy_targets(scope, n, main) {
      const players = this.players_alive();
      if (!players.length) return [];
      if (scope === "all") return players.map((p) => [p, 1.0]);
      if (!players.includes(main)) main = players[0];
      const idx = players.indexOf(main);
      if (scope === "single") return [[main, 1.0]];
      if (scope === "group") return players.slice(Math.max(0, idx - n), idx + n + 1).map((p) => [p, 1.0]);
      return [[main, 1.0]];
    }

    enemy_act(actor, inserted) {
      let intent = actor.intent || {};
      if (!intent) { enemy_mod.decide(this, actor); intent = actor.intent || {}; }
      const action = intent.action || "skip";
      const time_cost = intent.timeCost || 1.0;

      if (action === "attack") this._enemy_attack(actor, intent);
      else if (action === "defend") {
        actor.shield += Math.trunc(intent.shield || 0); actor.extra.temp_shield = true;
        this.log_text(`${actor.name} 进入防御，获得 ${intent.shield || 0} 护盾`);
      } else if (action === "charge") {
        actor.shield += Math.trunc(intent.shield || 0); actor.extra.temp_shield = true;
        actor.extra.charging = true; actor.extra.charge_boost = intent.boost || 0.40;
        this.log_text(`${actor.name} 开始蓄力，获得 ${intent.shield || 0} 护盾与+40%增伤`);
      } else if (action === "summon") {
        this.summon_puppets(actor, intent.count || 4, intent.puppetStage || 2);
      } else {
        this.log_text(`${actor.name} ${intent.text || "按兵不动"}`);
      }

      if (this.over) return;
      this.end_turn(actor);
      if (!inserted) actor.next_time = this.time + turn_gap(time_cost, damage.effective_speed(actor));
      if (actor.alive && !this.over) enemy_mod.decide(this, actor);
    }

    _enemy_attack(actor, intent) {
      let main = this.get(intent.targetId);
      const players = this.players_alive();
      if (!players.length) return;
      if (!main || !main.alive) main = players[0];
      // ---- 谋士谋划触发 ----
      const plots = (actor.extra.plots || []).filter((x) => x.turns > 0);
      const owner = plots.length ? this.get(plots[0].owner) : null;
      const hasPlot = (k) => plots.some((x) => x.key === k);
      if (hasPlot("diaohu")) {
        actor.extra.plots = plots.filter((x) => x.key !== "diaohu");
        this.sync_plots(actor);
        actor.buffs = (actor.buffs || []).filter((b) => b.name !== "调虎离山");
        this.log_text(`调虎离山：陷阱发动，${actor.name} 本次攻击落空，谋划消散`);
        intent.damage = 0;
        const _zero = () => 0;
        const _real = damage.enemy_damage_of;
        damage.enemy_damage_of = () => 0;
        try {
          // 诡道也：扑空同样反蚀
          if (owner && owner.alive && owner.passive === "guidao") {
            const r = damage.damage_of(owner, actor, 0.0, 1.00, "阴", 0);
            this.deal_damage(actor, r[0], owner, "阴");
            this.log_text(`诡道也：趁 ${actor.name} 扑空反蚀 ${r[0]} 点阴属性法伤`);
            this.gain_res(owner, "计谋", 5);
          }
          this._enemy_attack_tail(actor, intent, main, players, 0, 1.0);
        } finally { damage.enemy_damage_of = _real; }
        return;
      }
      if (hasPlot("lijian")) {
        const others = players.filter((p) => p !== main && p.alive);
        if (others.length) {
          let nt = others[0];
          for (const p of others) if (p.hp < nt.hp) nt = p;
          main = nt;
          this.log_text(`离间计：陷阱发动，${actor.name} 矛头转向 ${nt.name}，谋划消散`);
        }
        actor.extra.plots = plots.filter((x) => x.key !== "lijian");
        this.sync_plots(actor);
        actor.buffs = (actor.buffs || []).filter((b) => b.name !== "离间计");
      }
      let plotMul = 1.0;
      let triggered = hasPlot("diaohu") || hasPlot("lijian");
      if (hasPlot("weiyu")) {
        plotMul = 0.5;
        actor.extra.plots = plots.filter((x) => x.key !== "weiyu");
        this.sync_plots(actor);
        actor.buffs = (actor.buffs || []).filter((b) => b.name !== "未雨绸缪");
        this.log_text(`未雨绸缪：陷阱发动，${actor.name} 此次攻击威力减半，谋划消散`);
      }
      // 诡道也：谋划触发即反蚀
      if (owner && owner.alive && owner.passive === "guidao" && (plotMul < 1 || triggered)) {
        const r = damage.damage_of(owner, actor, 0.0, 1.00, "阴", 0);
        this.deal_damage(actor, r[0], owner, "阴");
        this.log_text(`诡道也：谋划发动，${owner.name} 对 ${actor.name} 造成 ${r[0]} 点阴属性法伤`);
        this.gain_res(owner, "计谋", 5);
      }
      this._enemy_attack_tail(actor, intent, main, players, 0, plotMul);
    }

    _enemy_attack_tail(actor, intent, main, players, total, plotMul) {
      const boost = actor.extra.charging ? (() => { const b = actor.extra.charge_boost || 0.0; delete actor.extra.charge_boost; return b; })() : 0.0;
      actor.extra.charging = false;
    const targets = this._enemy_targets(intent.scope || "single", intent.n || 0, main);
    for (const [t, decay] of targets) {
      let amount = damage.enemy_damage_of(actor, t, (intent.rate || 1.0) * decay, boost);
      if (plotMul < 1) amount = Math.max(1, Math.trunc(amount * plotMul));
      this.deal_damage(t, amount, actor);
      total += amount;
      this.log_text(`${actor.name} 使用 ${intent.name || "攻击"}，对 ${t.name} 造成 ${amount} 点伤害`);
    }

    const second = intent.secondTargetId;
    if (second) {
      const t2 = this.get(second);
      if (t2 && t2.alive) {
        const amount = damage.enemy_damage_of(actor, t2, intent.rate || 1.0, boost);
        this.deal_damage(t2, amount, actor);
        this.log_text(`${actor.name} 的第二段攻击命中 ${t2.name}，造成 ${amount} 点伤害`);
      }
    }

    const effect = intent.effect;
    if (effect) {
      const kind = effect.kind;
      if (kind === "weaken") this.add_buff(main, "削弱", "damage_out", -(effect.value || 0.10), effect.turns || 2);
      else if (kind === "slow") this.add_buff(main, "减速", "speed", -(effect.value || 0.15), effect.turns || 2);
      else if (kind === "shield") actor.shield += Math.ceil(actor.max_hp * (effect.value || 0.08));
      else if (kind === "drain") this.heal_unit(actor, Math.trunc(total * (effect.value || 0.6)));
    }

    if (actor.template === "合击") {
      for (const m of this.enemies_alive()) {
        if (m === actor || m.extra.puppet) continue;
        if (!m.enemy_skills || !m.enemy_skills.length) continue;
        const rate = m.enemy_skills[0].rate;
        const amount = damage.enemy_damage_of(m, main, rate * 0.6);
        this.deal_damage(main, amount, m);
        this.log_text(`合击：${m.name} 协击 ${main.name}，造成 ${amount} 点伤害`);
        if (!main.alive) break;
      }
    }
    }

    summon_puppets(boss, count, stage) {
      const seq = (boss.extra.puppet_seq || 0) + 1;
      boss.extra.puppet_seq = seq;
      const CN = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
      const base = this.enemies.filter((e) => e.extra.puppet).length;
      const hp = Math.ceil(boss.max_hp * (stage === 2 ? 0.025 : 0.01) * 1.75);
      const atk = Math.ceil(boss.qi * 0.8);
      const made = [];
      for (let i = 0; i < count; i++) {
        const suffix = CN[base + i] || String(base + i + 1);
        const p = makeActor({
          id: `pup${seq}_${i}`, side: "enemy", name: "傀儡" + suffix, element: "调和",
          base_hp: hp, max_hp: hp, hp, qi: atk, ling: 0,
          base_speed: 100, speed: 100, slot: 90 + i,
          extra: {
            puppet: true, puppet_rate: stage === 2 ? 0.5 : 0.2,
            seed: DT.rng.derive(boss.extra.seed, 0x50 + i * 7 + stage), decisions: 0,
          },
        });
        p.next_time = this.time + 400;
        made.push(p);
        enemy_mod.decide_puppet(this, p);
      }
      // 傀儡均分在劫主上下两侧，保持头目被护在中间
      const list = this.enemies.slice();
      const bi = list.indexOf(boss);
      const half = Math.ceil(made.length / 2);
      const left = made.slice(0, half);
      const right = made.slice(half);
      const arranged = bi >= 0
        ? [...list.slice(0, bi), ...left, boss, ...right, ...list.slice(bi + 1)]
        : [...list, ...made];
      const players = this.actors.filter((a) => a.side === "player");
      this.enemies = arranged;
      this.actors = [...players, ...arranged];
      this._sync_puppets();
      this.log_text(`${boss.name} 召唤 ${count} 只傀儡（分列两侧）`);
    }

    // ---- 辅助同步 ----
    attach_gu(host, gtype, owner) {
      if (!host.extra.gu) host.extra.gu = [];
      // 蛊虫上限 8 只（共生蛊不占位、不受限）
      if (gtype !== "共生蛊") {
        let total = 0;
        for (const a of this.actors) total += (a.extra.gu || []).filter((g) => g.type !== "共生蛊").length;
        if (total >= 8) {
          this.log_text(`蛊虫已达上限 8 只，${gtype} 无法附着`);
          return;
        }
      }
      host.extra.gu.push({
        type: gtype, turns: 5, applied: this.action_count,
        ling: damage.effective_stat(owner, "ling"),
        qi: damage.effective_stat(owner, "qi"),
      });
      host.max_hp = damage.max_hp_of(host);
      this.sync_gu(host);
      this.log_text(`${host.name} 被附上${gtype}`);
    }

    sync_gu(host) {
      host.vulnerable = host.vulnerable.filter((e) => !e.key.startsWith("蛊:"));
      host.buffs = host.buffs.filter((b) => b.tag !== "gu");
      for (const g of (host.extra.gu || [])) {
        const t = g.type;
        if (t === "腐血蛊") host.vulnerable.push(makeEffect("蛊:腐血蛊", 0.10, -1, this.action_count));
        else if (t === "缚足蛊") host.buffs.push({ name: "缚足蛊", kind: "speed", value: -0.20, turns: -1, applied: this.action_count, tag: "gu" });
        else if (t === "蚀骨蛊") host.buffs.push({ name: "蚀骨蛊", kind: "attack_down", value: 0.15, turns: -1, applied: this.action_count, tag: "gu" });
      }
      host.max_hp = damage.max_hp_of(host);
    }

    sync_plots(enemy) {
      enemy.vulnerable = enemy.vulnerable.filter((e) => !e.key.startsWith("谋划"));
      const plots = (enemy.extra.plots || []).filter((x) => x.turns > 0);
      // 只有「孙子兵法」的谋士所布谋划才附带易伤
      let vul = 0;
      for (const p of plots) {
        const owner = this.get(p.owner);
        if (owner && owner.passive === "sunzi") vul += 0.10;
      }
      if (vul > 0) enemy.vulnerable.push(makeEffect("谋划·孙子兵法", vul, -1, this.action_count));
    }

    has_array(owner, key) {
      return (owner.extra.arrays || []).some((a) => a.key === key && a.turns > 0);
    }

    add_array(owner, key, name, turns) {
      if (!owner.extra.arrays) owner.extra.arrays = [];
      const old = owner.extra.arrays.find((a) => a.key === key);
      if (old) { this.refresh_arrays(owner); return false; }
      owner.extra.arrays.push({ key, name, turns, applied: this.action_count });
      this.refresh_arrays(owner);
      this.log_text(`${owner.name} 布置 ${name}（${turns} 回合）`);
      return true;
    }

    refresh_arrays(owner) {
      for (const p of this.players) {
        p.buffs = p.buffs.filter((b) => b.tag !== "array");
        for (const key of ["huichun", "douzhuan", "sancai"]) delete p.extra["array_" + key];
      }
      for (const e of this.enemies) e.buffs = e.buffs.filter((b) => b.tag !== "array");
      for (const arr of (owner.extra.arrays || [])) {
        const key = arr.key;
        if (key === "mihun") {
          for (const e of this.enemies_alive()) e.buffs.push({ name: "迷魂阵", kind: "speed", value: -0.10, turns: -1, applied: this.action_count, tag: "array" });
          for (const p of this.players_alive()) p.buffs.push({ name: "迷魂阵", kind: "speed", value: 0.10, turns: -1, applied: this.action_count, tag: "array" });
        } else if (key === "juling") {
          for (const p of this.players_alive()) p.buffs.push({ name: "聚灵阵", kind: "ling_pct", value: 0.25, turns: -1, applied: this.action_count, tag: "array" });
        } else if (key === "shaji") {
          for (const p of this.players_alive()) p.buffs.push({ name: "杀机阵", kind: "damage_out", value: 0.10, turns: -1, applied: this.action_count, tag: "array" });
        } else if (key === "huichun") {
          for (const p of this.players_alive()) p.buffs.push({ name: "回春阵", kind: "heal_lost", value: 0.50, turns: -1, applied: this.action_count, tag: "array" });
        } else if (key === "douzhuan") {
          for (const p of this.players_alive()) p.buffs.push({ name: "斗转星移阵", kind: "lifesteal", value: 0.20, turns: -1, applied: this.action_count, tag: "array" });
        } else if (key === "sancai") {
          for (const p of this.players_alive()) p.buffs.push({ name: "三才阵", kind: "reduce", value: 0.10, turns: -1, applied: this.action_count, tag: "array" });
        }
      }
    }

    // ---- 序列化 ----
    // 资源展示：现有量 / 上限 / 溢出；convert 为将被机制消耗（如「是药三分毒」）的部分
    res_view(a) {
      if (a.side !== "player") return null;
      const name = (catalog.PROFESSIONS[a.profession] || {}).resource;
      if (!name) return null;
      const cap0 = professions.cap_of(a, name);
      if (name === "蛊虫") {
        // 共生蛊不占蛊虫位；数量按全场非共生蛊统计，与附着上限一致
        let n = 0;
        for (const x of this.actors) n += (x.extra.gu || []).filter((g) => g.type !== "共生蛊").length;
        return { name, value: n, cap: cap0 || 8, overflow: 0, convert: 0 };
      }
      const value = Math.trunc(a.resources[name] || 0);
      let cap = cap0;
      let overflow = 0;
      let convert = 0;
      if (name === "悬壶") {
        cap = this.hulu_cap;
        if (a.passive === "sandu") convert = Math.min(Math.trunc(value * 0.40), Math.trunc(this.hulu_cap * 0.40));
      } else if (name === "剑气" && a.passive === "jianxin") {
        overflow = Math.trunc(a.extra.overflow || 0);
      }
      return { name, value, cap, overflow, convert };
    }

    actor_dict(a) {
      return {
        id: a.id, side: a.side, name: a.name, profession: a.profession, element: a.element,
        hp: a.hp, maxHp: a.max_hp, shield: a.shield,
        qi: damage.effective_stat(a, "qi"), ling: damage.effective_stat(a, "ling"),
        speed: round1(damage.effective_speed(a)),
        damageReduce: round3(damage.total_reduce(a)),
        vulnerable: a.vulnerable.map((e) => e.to_dict()),
        amplify: a.amplify.map((e) => e.to_dict()),
        buffs: (() => {
          const list = a.buffs.map((b) => ({ name: b.name, kind: b.kind, value: b.value, turns: b.turns }));
          const w = a.extra && a.extra.yaowu;
          if (w && w.stacks > 0) list.push({ name: "药雾", kind: "yaowu", value: w.stacks, turns: w.turns });
          return list;
        })(),
        resources: Object.assign({}, a.resources),
        res: this.res_view(a),
        detail: this.detail_view(a),
        alive: a.alive, intent: a.intent,
        personality: a.personality, template: a.template,
        skills: a.skills, passive: a.passive, slot: a.slot,
      };
    }

    timeline() {
      const alive = this.actors.filter((a) => a.alive);
      const ordered = alive.slice().sort((a, b) => {
        if (a.next_time !== b.next_time) return a.next_time - b.next_time;
        if (a.speed !== b.speed) return b.speed - a.speed;
        return a.slot - b.slot;
      });
      const out = [];
      for (const a of ordered.slice(0, 8)) out.push({ actorId: a.id, name: a.name, side: a.side, at: Math.round(a.next_time) });
      for (const aid of this.insert_queue) {
        const a = this.get(aid);
        if (a && a.alive) out.unshift({ actorId: a.id, name: a.name, side: a.side, at: Math.round(this.time), inserted: true });
      }
      return out;
    }

    state() {
      return {
        seq: this.seq, time: round4(this.time), wave: this.wave,
        waveLabel: this.plan && (this.plan.name || this.plan.title) ? (this.plan.name || this.plan.title) : "",
        timeline: this.timeline(),
        actors: this.actors.filter((a) => a.alive).map((a) => this.actor_dict(a)),
        pending: this.pending,
        log: this.log.slice(-60),
        hits: this.hit_log.slice(-30),
        over: this.over, victory: this.victory,
        zhen: this.zhen_state(),
        guPanel: this.gu_panel(),
        plotPanel: this.plot_panel(),
      };
    }

    zhen_state() {
      const z = this.players.find((p) => p.profession === "阵师" && p.alive);
      if (!z) return null;
      const skill_by_key = {};
      for (const sid of z.skills) {
        const s = catalog.get_skill(sid);
        if (s && s.special && s.special.startsWith("array_")) skill_by_key[s.special.slice(6)] = s;
      }
      return {
        actorId: z.id,
        res: z.resources["阵盘"] || 0,
        cap: professions.cap_of(z, "阵盘"),
        zhenji: z.extra.zhenji || 0,
        zhenjiDesc: (catalog.get_skill("zhen_zhenji") || {}).desc || "",
        arrays: (z.extra.arrays || []).map((a) => ({
          key: a.key, name: a.name, turns: a.turns,
          desc: (skill_by_key[a.key] || {}).desc || "",
        })),
        allowed: Object.keys(skill_by_key).filter((k) => k !== "zhenji")
          .map((k) => ({ key: k, name: skill_by_key[k].name, desc: skill_by_key[k].desc || "" })),
        hundun: z.passive === "hundun",
      };
    }

    // 蛊巫携带的蛊虫种类（宿主身上的标识由单位状态显示）
    gu_panel() {
      const a = this.players.find((p) => p.profession === "蛊巫" && p.alive);
      if (!a) return null;
      const NAME = {
        attach_shixin: "噬心蛊", attach_fuzu: "缚足蛊", attach_shigu: "蚀骨蛊",
        attach_fuxue: "腐血蛊", attach_huiling: "回灵蛊", attach_yangxue: "养血蛊",
      };
      const list = [];
      for (const sid of a.skills) {
        const s = catalog.get_skill(sid);
        if (s && NAME[s.special]) {
          list.push({ name: NAME[s.special], desc: (catalog.GU_DESC || {})[NAME[s.special]] || "" });
        }
      }
      return list.length ? { actorName: a.name, res: this.res_view(a), list } : null;
    }

    // 谋士携带的陷阱种类（敌人身上的标识由单位状态显示）
    plot_panel() {
      const a = this.players.find((p) => p.profession === "谋士" && p.alive);
      if (!a) return null;
      const KEYS = ["weiyu", "diaohu", "lijian"];
      const list = [];
      for (const sid of a.skills) {
        const s = catalog.get_skill(sid);
        if (s && s.special && s.special.startsWith("plot_") && KEYS.includes(s.special.slice(5))) {
          const key = s.special.slice(5);
          list.push({ name: s.name, desc: (catalog.PLOT_DESC || {})[key] || "" });
        }
      }
      return list.length ? { actorName: a.name, res: this.res_view(a), list } : null;
    }

    detail_view(a) {
      const isPlayer = a.side === "player";
      const skills = [];
      if (isPlayer) {
        for (const sid of a.skills) {
          const s = catalog.get_skill(sid);
          if (!s) continue;
          const meta = [];
          if (s.phys_rate) meta.push(`技 ${Math.round(s.phys_rate * 100)}%`);
          if (s.magic_rate) meta.push(`法 ${Math.round(s.magic_rate * 100)}%`);
          skills.push({ name: s.name, element: s.element, meta: meta.join(" / ") || "辅助", desc: s.desc || "" });
        }
      } else {
        for (const sk of (a.enemy_skills || [])) {
          skills.push({ name: sk.name, element: a.element, meta: enemy_scope_text(sk), desc: enemy_skill_desc(sk) });
        }
      }
      const status = a.buffs.map((b) => ({ name: b.name, desc: buff_desc(b), turns: b.turns }));
      for (const e of a.vulnerable) status.push({ name: e.key, desc: `受到伤害 +${pct_text(e.value)}`, turns: e.turns });
      for (const e of a.amplify) status.push({ name: e.key, desc: `造成伤害 +${pct_text(e.value)}`, turns: e.turns });
      let mechanic = "";
      if (isPlayer) {
        mechanic = (catalog.PROFESSIONS[a.profession] || {}).mechanic || "";
      } else {
        const t = catalog.TEMPLATE_DESC[a.template] || "";
        const p = catalog.PERSONALITY_DESC[a.personality] || "";
        mechanic = [t, p].filter(Boolean).join("；");
      }
      return { mechanic, skills, status };
    }

  }

  DT.Engine = Engine;
})(window.DT = window.DT || {});
