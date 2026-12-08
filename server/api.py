"""REST 接口（thought.md 10.5）。"""
import json
import os
import re
import uuid

from . import catalog, runstate
from .engine import BattleError

RUNS = {}

ROUTES = [
    ("GET", r"^/api/catalog$", "get_catalog"),
    ("GET", r"^/api/snapshots$", "get_snapshots"),
    ("POST", r"^/api/run$", "create_run"),
    ("GET", r"^/api/run/([^/]+)$", "get_run"),
    ("POST", r"^/api/run/([^/]+)/team$", "set_team"),
    ("PUT", r"^/api/run/([^/]+)/loadout$", "set_loadout"),
    ("GET", r"^/api/run/([^/]+)/wave/preview$", "preview"),
    ("POST", r"^/api/run/([^/]+)/battle/start$", "battle_start"),
    ("POST", r"^/api/run/([^/]+)/battle/action$", "battle_action"),
    ("GET", r"^/api/run/([^/]+)/battle$", "battle_state"),
    ("POST", r"^/api/run/([^/]+)/battle/restart$", "battle_restart"),
    ("POST", r"^/api/run/([^/]+)/continue$", "continue_run"),
    ("POST", r"^/api/run/([^/]+)/abandon$", "abandon"),
    ("POST", r"^/api/run/([^/]+)/route$", "route"),
    ("GET", r"^/api/run/([^/]+)/auction$", "auction_get"),
    ("POST", r"^/api/run/([^/]+)/auction/buy$", "auction_buy"),
    ("POST", r"^/api/run/([^/]+)/auction/refresh$", "auction_refresh"),
    ("POST", r"^/api/run/([^/]+)/auction/leave$", "auction_leave"),
    ("POST", r"^/api/run/([^/]+)/snapshot$", "snapshot"),
]


def get_run_obj(run_id):
    run = RUNS.get(run_id)
    if run is None:
        raise runstate.RunError(404, "对局不存在")
    return run


def get_catalog(body):
    professions = {}
    for name, p in catalog.PROFESSIONS.items():
        skills = [catalog.SKILLS[s].to_dict() for s in p["skills"]]
        passives = [{"id": pid, **catalog.PASSIVES[pid]} for pid in p["passives"]]
        professions[name] = {
            "name": name, "role": p["role"], "resource": p["resource"], "cap": p["cap"],
            "hp": p["hp"], "qi": p["qi"], "ling": p["ling"], "speed": p["speed"],
            "skills": skills, "passives": passives,
        }
    professions["阵师"]["skills"].append(catalog.SKILLS["zhen_buzhen"].to_dict())
    return {
        "professions": professions,
        "passives": catalog.PASSIVES,
        "monsters": catalog.MONSTERS,
        "items": catalog.ITEM_DEFS,
        "statName": catalog.STAT_NAME,
    }


def create_run(body):
    mode = body.get("mode", "normal")
    if mode not in ("normal", "endless", "custom"):
        raise runstate.RunError(400, "mode 取值非法")
    run_id = uuid.uuid4().hex[:12]
    run = runstate.Run(
        run_id, mode=mode,
        seed=body.get("seed"),
        income=body.get("incomeExponent", 3.0),
        initial_stones=body.get("initialStones", 0),
    )
    RUNS[run_id] = run
    return {"runId": run_id, "seed": run.seed, "phase": run.phase}


def get_run(run_id, body):
    return get_run_obj(run_id).summary()


def set_team(run_id, body):
    return {"team": get_run_obj(run_id).set_team(body.get("members", []))}


def set_loadout(run_id, body):
    return {"team": get_run_obj(run_id).set_loadout(body.get("loadouts", []))}


def preview(run_id, body):
    return get_run_obj(run_id).preview()


def battle_start(run_id, body):
    run = get_run_obj(run_id)
    state = run.start_battle()
    return {"battleId": f"{run_id}-{run.wave}", "state": state, "run": run.summary()}


def battle_action(run_id, body):
    run = get_run_obj(run_id)
    return run.submit(body.get("seq"), body.get("actorId"),
                      body.get("skillId"), body.get("targetId"))


def battle_state(run_id, body):
    run = get_run_obj(run_id)
    if not run.engine:
        raise runstate.RunError(400, "当前没有战斗")
    return {"state": run.engine.state(), "run": run.summary()}


def battle_restart(run_id, body):
    run = get_run_obj(run_id)
    state = run.restart_battle()
    return {"state": state, "run": run.summary()}


def continue_run(run_id, body):
    return get_run_obj(run_id).continue_after_result()


def abandon(run_id, body):
    return get_run_obj(run_id).abandon()


def route(run_id, body):
    return get_run_obj(run_id).choose_route(body.get("index"))


def auction_get(run_id, body):
    run = get_run_obj(run_id)
    if run.auction is None:
        raise runstate.RunError(400, "当前不在拍卖会")
    return run.auction_payload()


def auction_buy(run_id, body):
    return get_run_obj(run_id).buy(body.get("itemId"), body.get("memberId"))


def auction_refresh(run_id, body):
    return get_run_obj(run_id).refresh()


def auction_leave(run_id, body):
    return get_run_obj(run_id).leave_auction()


def snapshot(run_id, body):
    return get_run_obj(run_id).save_snapshot()


def get_snapshots(body):
    path = runstate.SNAPSHOT_FILE
    if not os.path.exists(path):
        return {"snapshots": []}
    try:
        with open(path, "r", encoding="utf-8") as f:
            return {"snapshots": json.load(f)}
    except Exception:
        return {"snapshots": []}


def dispatch(method, path, body):
    for m, pattern, handler in ROUTES:
        if m != method:
            continue
        match = re.match(pattern, path)
        if not match:
            continue
        fn = globals()[handler]
        args = list(match.groups())
        if handler in ("get_catalog", "get_snapshots", "create_run"):
            data = fn(body)
        elif len(args) == 1:
            data = fn(args[0], body)
        else:
            data = fn(*args, body)
        return 200, {"ok": True, "data": data}
    return 404, {"ok": False, "error": {"code": 404, "message": f"未知接口 {path}"}}


def handle(method, path, body):
    try:
        return dispatch(method, path, body)
    except runstate.RunError as e:
        return e.code, {"ok": False, "error": {"code": e.code, "message": e.message}}
    except BattleError as e:
        return e.code, {"ok": False, "error": {"code": e.code, "message": e.message}}
    except Exception as e:  # 兜底，避免连接被直接断开
        import traceback
        traceback.print_exc()
        return 500, {"ok": False, "error": {"code": 500, "message": str(e)}}
