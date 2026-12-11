/* 肉鸽流程状态机。快照存 localStorage，适配离线单文件。 */
(function (DT) {
  const catalog = DT.catalog, damage = DT.damage, rng = DT.rng;
  const Engine = DT.Engine;
  const makeActor = DT.models.makeActor, makeEffect = DT.models.makeEffect;

  const SNAPSHOT_KEY = "daotu.snapshots";

  const BOSS_ELEMENT = {
    "饕餮": "阴", "狻猊": "阳", "螭吻": "阴", "梼杌": "阴", "蒲牢": "阳",
    "混沌": "阴", "狴犴": "阳", "穷奇": "阳", "睚眦": "阴",
  };

  function difficulty_label(d) {
    if (d <= 1.05) return "轻易";
    if (d <= 1.25) return "普通";
    return "严峻";
  }

  // 同名敌人用甲/乙/丙…区分
  const NAME_SUFFIX = ["甲", "乙", "丙", "丁", "戊", "己", "庚", "辛", "壬", "癸"];
  function disambiguate(list) {
    const groups = new Map();
    for (const e of list) {
      if (!groups.has(e.name)) groups.set(e.name, []);
      groups.get(e.name).push(e);
    }
    for (const [name, arr] of groups) {
      if (arr.length < 2) continue;
      arr.forEach((e, i) => { e.name = name + (NAME_SUFFIX[i] || String(i + 1)); });
    }
  }

  function deepClone(obj) {
    if (typeof structuredClone === "function") return structuredClone(obj);
    return JSON.parse(JSON.stringify(obj));
  }

  class RunError extends Error {
    constructor(code, message) { super(message); this.code = code; this.message = message; }
  }
  DT.RunError = RunError;

  class Run {
    constructor(run_id, mode, seed, income, initial_stones) {
      this.id = run_id;
      this.mode = mode || "normal";
      this.seed = seed !== null && seed !== undefined ? Math.trunc(seed) : rng.randomSeed();
      this.income = income === undefined || income === null ? 3.0 : Number(income);
      this.stones = Math.trunc(initial_stones || 0);
      this.wave = 1;
      this.phase = "team";
      this.team = [];
      this.team_snapshot = [];
      this.plan = null;
      this.route = null;
      this.auction = null;
      this.auction_count = 0;
      this.result = null;
      this.next_kind = null;
      this.last_cleared = 0;
      this.engine = null;
      this.battle_seed = null;
      this.final_wave = null;

      const boss_seed = rng.derive(this.seed, 0x77);
      const pool = Object.keys(catalog.BOSSES);
      this.boss_order = [];
      for (let i = 0; i < 4; i++) {
        const idx = rng.index(boss_seed, i, pool.length);
        this.boss_order.push(pool.splice(idx, 1)[0]);
      }
    }

    // ---- 通用 ----
    is_boss_wave(w) {
      if (this.mode === "normal" && w === 21) return false;
      return w % 5 === 0;
    }
    is_final_wave(w) { return this.mode === "normal" && w === 21; }
    reward_of(wave, difficulty) { return Math.ceil(200 * wave * Math.pow(this.income, difficulty)); }

    // ---- 组队 ----
    set_team(professions) {
      if (professions.length !== 4) throw new RunError(400, "出战队伍固定 4 人");
      if (new Set(professions).size !== 4) throw new RunError(400, "同一职业不可重复");
      for (const prof of professions) {
        if (!catalog.PROFESSIONS[prof]) throw new RunError(400, `未知职业 ${prof}`);
      }
      this.team = professions.map((prof, i) => this._build_player(prof, i));
      this.phase = "loadout";
      return this.team_panels();
    }

    _build_player(prof, slot) {
      const p = catalog.PROFESSIONS[prof];
      return makeActor({
        id: `p${slot + 1}`, side: "player", name: prof, profession: prof,
        base_hp: p.hp, max_hp: p.hp, hp: p.hp, qi: p.qi, ling: p.ling,
        base_speed: p.speed, speed: p.speed, slot,
        resources: { [p.resource]: 0 },
        skills: p.skills.slice(0, 4), passive: p.passives[0],
      });
    }

    set_loadout(loadouts) {
      if (!this.team.length) throw new RunError(400, "尚未组队");
      for (const item of loadouts) {
        const actor = this.team.find((a) => a.id === item.actorId) || null;
        if (!actor) throw new RunError(400, "角色不存在");
        const pool = catalog.PROFESSIONS[actor.profession];
        const actives = item.skills || [];
        if (actives.length !== 4 || new Set(actives).size !== 4) throw new RunError(400, "主动技能需选 4 个且不重复");
        for (const sid of actives) {
          if (!pool.skills.includes(sid)) throw new RunError(400, `${sid} 不属于 ${actor.profession}`);
        }
        const passive = item.passive || pool.passives[0];
        if (!pool.passives.includes(passive)) throw new RunError(400, `${passive} 不属于 ${actor.profession}`);
        actor.skills = actives.slice();
        actor.passive = passive;
      }
      this.phase = "prep";
      return this.team_panels();
    }

    // ---- 波次生成 ----
    _wave_seed(wave) { return rng.derive(this.seed, 0x100 + wave); }

    _monster_info(m, wave, difficulty, personality) {
      const hp = Math.ceil(m.hp * (1 + 0.065 * (wave - 1)) * difficulty);
      const atk = Math.ceil(m.atk * (1 + 0.08 * (wave - 1)) * Math.min(1 + (difficulty - 1) * 0.5, 1.35));
      const spd = Math.ceil(m.speed * (1 + 0.010 * (wave - 1)));
      return {
        key: m.key, name: m.name, element: m.element, hp, atk, speed: spd,
        personality, template: "普通", role: m.role,
      };
    }

    _normal_plan(wave, difficulty, count, salt) {
      salt = salt || 0;
      const seed = rng.derive(this._wave_seed(wave), 0x30 + salt);
      const monsters = [];
      const personalities = ["胆小", "嗜血", "狡诈"];
      for (let i = 0; i < count; i++) {
        const m = catalog.MONSTERS[rng.index(seed, 100 + i, catalog.MONSTERS.length)];
        const pidx = rng.pick(seed, 200 + i, m.p.map((x) => Math.ceil(x * 1000)));
        monsters.push(this._monster_info(m, wave, difficulty, personalities[pidx]));
      }
      disambiguate(monsters);
      return {
        kind: "normal", wave, difficulty: Math.round(difficulty * 100) / 100,
        label: difficulty_label(difficulty), reward: this.reward_of(wave, difficulty), enemies: monsters,
      };
    }

    _boss_plan(wave) {
      const n = Math.floor(wave / 5) - 1;
      const name = this.boss_order[n % 4];
      const info = catalog.BOSSES[name];
      const template = info.template;
      const tm = catalog.TEMPLATE_MULT[template];
      const hp = Math.ceil(14000 * Math.pow(1.15, n) * (1 + 0.08 * n)) * tm.hp * (info.hp !== undefined ? info.hp : 1.0);
      const atk = Math.ceil(640 * Math.pow(1.15, n) * (1 + 0.04 * n)) * tm.atk * (info.atk !== undefined ? info.atk : 1.0);
      const spd = Math.ceil(95 * (1 + 0.02 * n)) * tm.speed;
      const boss = {
        key: `boss_${name}`, name, element: BOSS_ELEMENT[name] || "阴",
        hp: Math.ceil(hp), atk: Math.ceil(atk), speed: Math.ceil(spd),
        personality: "狡诈", template, role: `头目 · ${template}`,
        reduce: info.reduce !== undefined ? info.reduce : 0.0, boss: true,
      };
      const enemies = [boss];
      const count = tm.minions;
      if (count) {
        const seed = rng.derive(this._wave_seed(wave), 0x51);
        const minion_hp = Math.ceil(boss.hp * 0.20);
        const minion_atk = Math.ceil(boss.atk * 0.60);
        for (let i = 0; i < count; i++) {
          const m = catalog.MONSTERS[rng.index(seed, i, catalog.MONSTERS.length)];
          const pidx = rng.pick(seed, 50 + i, m.p.map((x) => Math.ceil(x * 1000)));
          enemies.push({
            key: m.key, name: m.name, element: m.element,
            hp: minion_hp, atk: minion_atk, speed: m.speed,
            personality: ["胆小", "嗜血", "狡诈"][pidx],
            template: "普通", role: "部下",
          });
        }
      }
      disambiguate(enemies);
      return {
        kind: "boss", wave, difficulty: 2.0, label: "头目",
        reward: this.reward_of(wave, 2.0), enemies, bossName: name, template,
      };
    }

    _final_plan() {
      const hp = Math.ceil(15000 * Math.pow(1.15, 4));
      const atk = Math.ceil(1050 * Math.pow(1.15, 4));
      const boss = {
        key: "final", name: "劫主", element: "阴",
        hp, atk, speed: 99, personality: "狡诈",
        template: "最终", role: "最终头目", boss: true, final: true,
      };
      return {
        kind: "final", wave: 21, difficulty: 2.0, label: "最终",
        reward: this.reward_of(21, 2.0), enemies: [boss],
      };
    }

    ensure_plan() {
      if (this.plan !== null) return this.plan;
      if (this.is_final_wave(this.wave)) this.plan = this._final_plan();
      else if (this.is_boss_wave(this.wave)) this.plan = this._boss_plan(this.wave);
      else this.plan = this._normal_plan(this.wave, 1.0, 4);
      return this.plan;
    }

    preview() {
      const plan = this.ensure_plan();
      if (this.phase === "team" || this.phase === "loadout" || this.phase === "title") this.phase = "prep";
      return {
        wave: this.wave, difficulty: plan.difficulty, label: plan.label,
        reward: plan.reward, kind: plan.kind,
        bossName: plan.bossName || null, template: plan.template || null,
        enemies: plan.enemies.map((e) => ({
          name: e.name, element: e.element, hp: e.hp, atk: e.atk,
          speed: e.speed, personality: e.personality, role: e.role,
        })),
        team: this.team_panels(),
      };
    }

    // ---- 战斗 ----
    start_battle() {
      if (!this.team.length) throw new RunError(400, "尚未组队");
      const plan = this.ensure_plan();
      const players = deepClone(this.team);
      for (const p of players) {
        const prof = catalog.PROFESSIONS[p.profession];
        p.resources = { [prof.resource]: 0 };
        p.reduce = []; p.vulnerable = []; p.amplify = []; p.buffs = [];
        p.shield = 0; p.intent = null; p.extra = {}; p.next_time = 0.0;
        p.hp = Math.max(1, p.hp);
        p.alive = true;
        p.max_hp = damage.max_hp_of(p);
        p.hp = Math.min(p.hp, p.max_hp);
      }
      const enemies = plan.enemies.map((info, i) => this._build_enemy(info, i, this._wave_seed(this.wave)));
      this.battle_seed = this._wave_seed(this.wave);
      this.engine = new Engine(players, enemies, this.battle_seed, this.wave, this.mode);
      this.engine.advance();
      this.phase = "battle";
      this.result = null;
      this.next_kind = null;
      this.team_snapshot = deepClone(this.team);
      return this.engine.state();
    }

    _build_enemy(info, idx, wave_seed) {
      const e = makeActor({
        id: `e${idx + 1}`, side: "enemy", name: info.name, element: info.element,
        base_hp: info.hp, max_hp: info.hp, hp: info.hp,
        qi: info.atk, ling: 0, base_speed: info.speed, speed: info.speed,
        slot: idx, personality: info.personality, template: info.template,
        monster_key: info.key,
        reduce: [], extra: { seed: rng.derive(wave_seed, 0x10 + idx), decisions: 0 },
      });
      if (info.reduce) e.reduce.push(makeEffect("天生减伤", info.reduce, -1, 0));
      if (info.final) {
        Object.assign(e.extra, { final: true, boss: true, stage: 1, base_speed: 66, charged: false });
        e.enemy_skills = catalog.BOSS_GENERIC_SKILLS.slice();
      } else if (info.boss) {
        e.extra.boss = true;
        e.enemy_skills = catalog.BOSS_GENERIC_SKILLS.slice();
        if (info.name === "螭吻" || info.name === "混沌") e.extra.element_switch = true;
      } else {
        e.enemy_skills = (catalog.ENEMY_SKILLS[info.key] || []).slice();
      }
      return e;
    }

    submit(seq, actor_id, skill_id, target_id) {
      if (!this.engine || this.phase !== "battle") throw new RunError(400, "当前不在战斗中");
      this.engine.submit(seq, actor_id, skill_id, target_id);
      if (this.engine.over) this._finish_battle();
      return this.battle_payload();
    }

    battle_payload() {
      return { state: this.engine.state(), run: this.summary(), result: this.result };
    }

    _finish_battle() {
      const engine = this.engine;
      if (engine.victory) {
        const cleared = this.wave;
        const reward = this.ensure_plan().reward;
        this.stones += reward;
        this._after_victory(cleared);
        this.last_cleared = cleared;
        this.result = {
          victory: true, wave: cleared, reward, stones: this.stones,
          dead: engine.players.filter((p) => !p.alive).map((p) => p.name),
        };
      } else {
        this.last_cleared = this.wave;
        this.result = { victory: false, wave: this.wave, reward: 0, stones: this.stones };
      }
      this.phase = "result";
    }

    _after_victory(cleared) {
      const engine = this.engine;
      for (const actor of this.team) {
        const source = engine.players.find((p) => p.id === actor.id) || null;
        if (!source) continue;
        if (!source.alive) {
          actor.hp = 1;
          if (source.extra.huaxue) actor.extra.huaxue_hp = 1;
        } else if (source.extra.huaxue) {
          // 化血：波次结束把当前血海 1:1 转回生命，溢出丢弃
          const blood = Math.trunc(source.resources["血海"] || 0);
          actor.hp = Math.max(1, Math.min(damage.max_hp_of(actor), blood));
          delete actor.extra.huaxue_hp;
        } else {
          actor.hp = Math.min(actor.max_hp, doctor_heal(source));
        }
        actor.hp = Math.max(1, actor.hp);
      }
      this._tick_pills();
      if (cleared === 21 && this.mode === "normal") this.next_kind = "snapshot";
      else if ([5, 10, 15, 20].includes(cleared) || (this.mode === "endless" && cleared % 5 === 0)) this.next_kind = "auction";
      else if (this.is_boss_wave(cleared + 1) || this.is_final_wave(cleared + 1)) this.next_kind = "prep";
      else this.next_kind = "route";
    }

    _tick_pills() {
      for (const actor of this.team) {
        const pills = actor.extra.pills || [];
        for (const pill of pills) pill.waves -= 1;
        actor.extra.pills = pills.filter((p) => p.waves > 0);
        this._rebuild_percent(actor);
      }
    }

    _rebuild_percent(actor) {
      actor.percent_bonus = {};
      for (const pill of (actor.extra.pills || [])) {
        actor.percent_bonus[pill.stat] = (actor.percent_bonus[pill.stat] || 0) + pill.value;
      }
    }

    restart_battle() {
      if (!this.team_snapshot.length) throw new RunError(400, "没有可重启的战斗");
      this.team = deepClone(this.team_snapshot);
      this.engine = null;
      this.result = null;
      return this.start_battle();
    }

    abandon() {
      this.final_wave = this.last_cleared ? this.last_cleared : Math.max(0, this.wave - 1);
      this.phase = "snapshot";
      return { finalWave: this.final_wave, team: this.team_panels() };
    }

    // ---- 流程推进 ----
    continue_after_result() {
      if (this.phase !== "result") return this.summary();
      if (!this.result || !this.result.victory) return this.summary();
      const cleared = this.last_cleared;
      if (this.next_kind === "snapshot") {
        this.wave = cleared;
        this.phase = "snapshot";
        return this.summary();
      }
      this.wave = cleared + 1;
      this.plan = null;
      this.route = null;
      if (this.next_kind === "auction") this.open_auction();
      else if (this.next_kind === "route") { this.generate_route(); this.phase = "route"; }
      else this.phase = "prep";
      return this.summary();
    }

    generate_route() {
      const seed = rng.derive(this.seed, 0x01 + this.wave * 131);
      const options = [];
      for (let i = 0; i < 3; i++) {
        const difficulty = 0.90 + rng.uniform(seed, 3 * i) * 0.50;
        const count = 3 + rng.index(seed, 3 * i + 1, 4);
        options.push(this._normal_plan(this.wave, Math.round(difficulty * 100) / 100, count, i + 1));
      }
      this.route = options;
    }

    choose_route(index) {
      if (!this.route) throw new RunError(400, "当前没有可选路线");
      if (!Number.isInteger(index) || index < 0 || index >= this.route.length) throw new RunError(400, "路线序号越界");
      this.plan = this.route[index];
      this.route = null;
      this.phase = "prep";
      return this.preview();
    }

    // ---- 拍卖会 ----
    open_auction() {
      this.auction_count += 1;
      const tier = catalog.AUCTION_TIER[Math.min(this.auction_count, 4)] || 3;
      const seed = rng.derive(this.seed, 0x02 + this.auction_count * 197);
      const goods = [];
      for (let i = 0; i < 8; i++) {
        const stat = ["hp", "qi", "ling"][rng.index(seed, 10 + i, 3)];
        goods.push(this._make_item("pill", stat, tier, i, seed, 10 + i));
      }
      for (let i = 0; i < 8; i++) {
        const stat = ["hp", "qi", "ling"][rng.index(seed, 20 + i, 3)];
        goods.push(this._make_item("artifact", stat, tier, i, seed, 20 + i));
      }
      this.auction = { tier, goods, refreshLeft: 1 };
      this.phase = "auction";
      return this.auction;
    }

    _make_item(kind, stat, tier, idx, seed, salt) {
      const spec = catalog.ITEM_DEFS[kind][stat];
      const r = rng.uniform(seed, 100 + salt);
      const price = Math.ceil(spec.price[tier] * (0.75 + 0.75 * r));
      const item = {
        id: `i${this.auction_count}_${kind}_${idx}`,
        kind, stat, tier, name: spec.name, value: spec.values[tier], price, sold: false,
      };
      if (kind === "pill") item.waves = spec.waves[tier];
      return item;
    }

    buy(item_id, member_id) {
      if (!this.auction) throw new RunError(400, "当前不在拍卖会");
      const item = this.auction.goods.find((g) => g.id === item_id) || null;
      if (!item || item.sold) throw new RunError(400, "商品不存在或已售出");
      if (this.stones < item.price) throw new RunError(400, "灵石不足");
      let member = member_id ? (this.team.find((m) => m.id === member_id) || null) : null;
      if (!member) member = this.team.length ? this.team[0] : null;
      if (!member) throw new RunError(400, "没有可强化的角色");
      if (item.kind === "artifact") {
        member.flat_bonus[item.stat] = (member.flat_bonus[item.stat] || 0) + item.value;
        member.max_hp = damage.max_hp_of(member);
        member.hp = Math.min(member.hp, member.max_hp);
      } else {
        if (!member.extra.pills) member.extra.pills = [];
        member.extra.pills.push({ stat: item.stat, value: item.value, waves: item.waves, name: item.name, tier: item.tier });
        this._rebuild_percent(member);
        member.max_hp = damage.max_hp_of(member);
      }
      this.stones -= item.price;
      item.sold = true;
      return this.auction_payload();
    }

    refresh() {
      if (!this.auction) throw new RunError(400, "当前不在拍卖会");
      if (this.auction.refreshLeft <= 0) throw new RunError(400, "刷新次数已用尽");
      this.auction.refreshLeft -= 1;
      const seed = rng.derive(this.seed, 0x02 + this.auction_count * 197 + 999);
      const goods = [];
      for (const g of this.auction.goods) {
        if (g.sold) goods.push(g);
        else {
          const idx = goods.length;
          goods.push(this._make_item(g.kind, g.stat, g.tier, idx, seed, idx));
        }
      }
      this.auction.goods = goods;
      return this.auction_payload();
    }

    leave_auction() {
      if (!this.auction) throw new RunError(400, "当前不在拍卖会");
      for (const m of this.team) {
        m.hp = m.max_hp;
        delete m.extra.huaxue_hp;
        m.reduce = []; m.vulnerable = []; m.amplify = []; m.buffs = [];
        m.alive = true;
      }
      this.auction = null;
      if (this.is_final_wave(this.wave) || this.is_boss_wave(this.wave)) this.phase = "prep";
      else { this.plan = null; this.generate_route(); this.phase = "route"; }
      return this.summary();
    }

    auction_payload() {
      return { stones: this.stones, auction: this.auction, team: this.team_panels() };
    }

    // ---- 快照 ----
    save_snapshot() {
      const snapshot = {
        id: `${this.id}-${this.last_wave()}`,
        mode: this.mode,
        wave: this.last_wave(),
        team: this.team.map((m) => ({
          profession: m.profession, skills: m.skills.slice(), passive: m.passive,
          flatBonus: m.flat_bonus, panel: this.panel(m),
        })),
        seed: this.seed,
      };
      const items = load_snapshots();
      items.push(snapshot);
      try { localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(items)); } catch (e) { /* 忽略容量错误 */ }
      return snapshot;
    }

    last_wave() {
      if (this.phase === "snapshot") return this.final_wave !== null ? this.final_wave : this.last_cleared;
      return this.last_cleared ? this.last_cleared : this.wave;
    }

    // ---- 面板 ----
    panel(actor) {
      return {
        id: actor.id, name: actor.name, profession: actor.profession,
        hp: actor.hp, maxHp: damage.max_hp_of(actor),
        qi: damage.effective_stat(actor, "qi"),
        ling: damage.effective_stat(actor, "ling"),
        speed: Math.round(damage.effective_speed(actor) * 10) / 10,
        damageReduce: Math.round(damage.total_reduce(actor) * 1000) / 1000,
        resource: catalog.PROFESSIONS[actor.profession].resource,
        skills: actor.skills, passive: actor.passive,
      };
    }

    team_panels() { return this.team.map((a) => this.panel(a)); }

    summary() {
      return {
        runId: this.id, mode: this.mode, seed: this.seed,
        wave: this.wave, stones: this.stones, phase: this.phase,
        income: this.income, auctionCount: this.auction_count,
        team: this.team_panels(),
        route: this.route,
        result: this.result,
        nextKind: this.next_kind,
        finalWave: this.final_wave,
      };
    }
  }

  function doctor_heal(actor) {
    const amount = Math.trunc(actor.max_hp * 0.10);
    return actor.extra.huaxue ? actor.hp : actor.hp + amount;
  }

  function load_snapshots() {
    try {
      const raw = localStorage.getItem(SNAPSHOT_KEY);
      if (!raw) return [];
      const arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr : [];
    } catch (e) { return []; }
  }

  DT.Run = Run;
  DT.runstate = { RunError, load_snapshots, SNAPSHOT_KEY };
})(window.DT = window.DT || {});
