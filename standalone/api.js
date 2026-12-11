/* 本地接口层：在浏览器内直接分发，无需后端服务。 */
(function (DT) {
  const catalog = DT.catalog, runstate = DT.runstate;
  const RunError = DT.RunError, BattleError = DT.BattleError;

  const RUNS = {};

  const ROUTES = [
    ["GET", /^\/api\/catalog$/, "get_catalog"],
    ["GET", /^\/api\/snapshots$/, "get_snapshots"],
    ["POST", /^\/api\/run$/, "create_run"],
    ["GET", /^\/api\/run\/([^/]+)$/, "get_run"],
    ["POST", /^\/api\/run\/([^/]+)\/team$/, "set_team"],
    ["PUT", /^\/api\/run\/([^/]+)\/loadout$/, "set_loadout"],
    ["GET", /^\/api\/run\/([^/]+)\/wave\/preview$/, "preview"],
    ["POST", /^\/api\/run\/([^/]+)\/battle\/start$/, "battle_start"],
    ["POST", /^\/api\/run\/([^/]+)\/battle\/action$/, "battle_action"],
    ["GET", /^\/api\/run\/([^/]+)\/battle$/, "battle_state"],
    ["POST", /^\/api\/run\/([^/]+)\/battle\/restart$/, "battle_restart"],
    ["POST", /^\/api\/run\/([^/]+)\/continue$/, "continue_run"],
    ["POST", /^\/api\/run\/([^/]+)\/abandon$/, "abandon"],
    ["POST", /^\/api\/run\/([^/]+)\/route$/, "route"],
    ["GET", /^\/api\/run\/([^/]+)\/auction$/, "auction_get"],
    ["POST", /^\/api\/run\/([^/]+)\/auction\/buy$/, "auction_buy"],
    ["POST", /^\/api\/run\/([^/]+)\/auction\/refresh$/, "auction_refresh"],
    ["POST", /^\/api\/run\/([^/]+)\/auction\/leave$/, "auction_leave"],
    ["POST", /^\/api\/run\/([^/]+)\/snapshot$/, "snapshot"],
  ];

  function get_run_obj(run_id) {
    const run = RUNS[run_id];
    if (!run) throw new RunError(404, "对局不存在");
    return run;
  }

  function get_catalog() {
    const professions = {};
    for (const name in catalog.PROFESSIONS) {
      const p = catalog.PROFESSIONS[name];
      const skills = p.skills.map((s) => catalog.SKILLS[s].to_dict());
      const passives = p.passives.map((pid) => Object.assign({ id: pid }, catalog.PASSIVES[pid]));
      professions[name] = {
        name, role: p.role, resource: p.resource, cap: p.cap,
        hp: p.hp, qi: p.qi, ling: p.ling, speed: p.speed,
        mechanic: p.mechanic || "",
        skills, passives,
      };
    }
    return {
      professions,
      passives: catalog.PASSIVES,
      monsters: catalog.MONSTERS,
      items: catalog.ITEM_DEFS,
      statName: catalog.STAT_NAME,
    };
  }

  function new_run_id() {
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      const arr = new Uint8Array(6);
      crypto.getRandomValues(arr);
      return Array.from(arr).map((b) => b.toString(16).padStart(2, "0")).join("");
    }
    return Math.random().toString(16).slice(2, 14);
  }

  function create_run(body) {
    const mode = body.mode || "normal";
    if (!["normal", "endless", "custom"].includes(mode)) throw new RunError(400, "mode 取值非法");
    const run_id = new_run_id();
    const run = new DT.Run(
      run_id, mode, body.seed,
      body.incomeExponent !== undefined ? body.incomeExponent : 3.0,
      body.initialStones !== undefined ? body.initialStones : 0,
    );
    RUNS[run_id] = run;
    return { runId: run_id, seed: run.seed, phase: run.phase };
  }

  const HANDLERS = {
    get_catalog: () => get_catalog(),
    get_snapshots: () => ({ snapshots: runstate.load_snapshots() }),
    create_run: (body) => create_run(body),
    get_run: (id) => get_run_obj(id).summary(),
    set_team: (id, body) => ({ team: get_run_obj(id).set_team(body.members || []) }),
    set_loadout: (id, body) => ({ team: get_run_obj(id).set_loadout(body.loadouts || []) }),
    preview: (id) => get_run_obj(id).preview(),
    battle_start: (id) => {
      const run = get_run_obj(id);
      const state = run.start_battle();
      return { battleId: `${id}-${run.wave}`, state, run: run.summary() };
    },
    battle_action: (id, body) => get_run_obj(id).submit(body.seq, body.actorId, body.skillId, body.targetId),
    battle_state: (id) => {
      const run = get_run_obj(id);
      if (!run.engine) throw new RunError(400, "当前没有战斗");
      return { state: run.engine.state(), run: run.summary() };
    },
    battle_restart: (id) => {
      const run = get_run_obj(id);
      const state = run.restart_battle();
      return { state, run: run.summary() };
    },
    continue_run: (id) => get_run_obj(id).continue_after_result(),
    abandon: (id) => get_run_obj(id).abandon(),
    route: (id, body) => get_run_obj(id).choose_route(body.index),
    auction_get: (id) => {
      const run = get_run_obj(id);
      if (run.auction === null) throw new RunError(400, "当前不在拍卖会");
      return run.auction_payload();
    },
    auction_buy: (id, body) => get_run_obj(id).buy(body.itemId, body.memberId),
    auction_refresh: (id) => get_run_obj(id).refresh(),
    auction_leave: (id) => get_run_obj(id).leave_auction(),
    snapshot: (id) => get_run_obj(id).save_snapshot(),
  };

  function dispatch(method, path, body) {
    for (const [m, pattern, handler] of ROUTES) {
      if (m !== method) continue;
      const match = pattern.exec(path);
      if (!match) continue;
      const fn = HANDLERS[handler];
      const args = match.slice(1);
      const data = args.length === 0 ? fn(body || {}) : fn(args[0], body || {});
      return [200, { ok: true, data }];
    }
    return [404, { ok: false, error: { code: 404, message: `未知接口 ${path}` } }];
  }

  function handle(method, path, body) {
    try {
      return dispatch(method, path, body);
    } catch (e) {
      if (e instanceof RunError || e instanceof BattleError) {
        return [e.code, { ok: false, error: { code: e.code, message: e.message } }];
      }
      console.error(e);
      return [500, { ok: false, error: { code: 500, message: String((e && e.message) || e) } }];
    }
  }

  DT.api = { handle, RUNS };
})(window.DT = window.DT || {});
