/* 道途 · 前端（无框架） */
const S = {
  runId: null,
  catalog: null,
  run: null,
  battle: null,
  preview: null,
  auction: null,
  loadout: {},
  tab: 0,
  selected: [],
  selection: null,
  snapshotSeed: null,
  snapshotTeam: null,
};

const $ = (sel) => document.querySelector(sel);
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const pct = (a, b) => Math.max(0, Math.min(100, (a / Math.max(1, b)) * 100));

function el(tag, cls, html) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (html != null) node.innerHTML = html;
  return node;
}

function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.classList.remove("hidden");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.add("hidden"), 1800);
}

async function api(path, method = "GET", body) {
  const res = await fetch(path, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  let json = null;
  try {
    json = await res.json();
  } catch (e) {
    throw new Error("响应解析失败");
  }
  if (!json.ok) throw new Error((json.error && json.error.message) || "请求失败");
  return json.data;
}

function go(page) {
  document.querySelectorAll(".page").forEach((p) => {
    p.classList.toggle("active", p.dataset.page === page);
  });
  window.scrollTo({ top: 0, behavior: "instant" });
  const meta = $("#meta");
  if (S.run && S.run.phase !== undefined) {
    meta.textContent = `第 ${S.run.wave} 波 · 灵石 ${S.run.stones}`;
  } else {
    meta.textContent = "";
  }
}

/* ---------------------------------------------------------------- 标题 */
async function newRun(opts) {
  const body = {
    mode: opts.mode || "normal",
    seed: opts.seed === "" || opts.seed == null ? null : Number(opts.seed),
    incomeExponent: Number(opts.income ?? 3),
    initialStones: Number(opts.stones ?? 0),
  };
  const data = await api("/api/run", "POST", body);
  S.runId = data.runId;
  S.run = await api(`/api/run/${S.runId}`);
  S.selected = [];
  S.loadout = {};
  S.battle = null;
  S.snapshotTeam = opts.snapshotTeam || null;
  go("team");
  renderTeam();
}

function renderTeam() {
  const slots = $("#team-slots");
  slots.innerHTML = "";
  for (let i = 0; i < 4; i++) {
    const prof = S.selected[i];
    const slot = el("div", "slot" + (prof ? " filled" : ""), prof || `空位 ${i + 1}`);
    slot.onclick = () => {
      if (prof) {
        S.selected.splice(i, 1);
        renderTeam();
      }
    };
    slots.appendChild(slot);
  }

  const grid = $("#team-grid");
  grid.innerHTML = "";
  const profs = S.catalog.professions;
  Object.keys(profs).forEach((name) => {
    const p = profs[name];
    const card = el("div", "prof" + (S.selected.includes(name) ? " on" : ""));
    card.innerHTML = `
      <h3>${esc(name)}</h3>
      <div class="role">${esc(p.role)}</div>
      <div class="nums">生命 ${p.hp} ｜ 气血 ${p.qi} ｜ 灵力 ${p.ling}<br>速度 ${p.speed} ｜ 资源 ${esc(p.resource)}</div>
      <div class="detail">查看技能 ›</div>`;
    card.onclick = (ev) => {
      if (ev.target.classList.contains("detail")) {
        showProfession(name);
        return;
      }
      const idx = S.selected.indexOf(name);
      if (idx >= 0) {
        S.selected.splice(idx, 1);
      } else {
        if (S.selected.length >= 4) {
          toast("最多 4 人");
          return;
        }
        S.selected.push(name);
      }
      renderTeam();
    };
    grid.appendChild(card);
  });
}

function showProfession(name) {
  const p = S.catalog.professions[name];
  const skills = p.skills.map((s) => `
    <div class="sk">
      <div class="top"><span class="nm">${esc(s.name)}</span>
        <span class="el ${esc(s.element)}">${esc(s.element)}</span></div>
      <div class="stat">${esc(s.scope)} ｜ 技 ${Math.round(s.physRate * 100)}% ／ 法 ${Math.round(s.magicRate * 100)}% ｜ 时间 ${s.timeCost}</div>
      <div class="desc">${esc(s.desc || "")}</div>
    </div>`).join("");
  const passives = p.passives.map((x) => `<div class="sk"><div class="nm">${esc(x.name)}</div><div class="desc">${esc(x.desc)}</div></div>`).join("");
  $("#modal-content").innerHTML = `
    <h2>${esc(name)} <small>${esc(p.role)}</small></h2>
    <div class="small muted">资源：${esc(p.resource)} ｜ 生命 ${p.hp} ｜ 气血 ${p.qi} ｜ 灵力 ${p.ling} ｜ 速度 ${p.speed}</div>
    <h3>主动技能</h3>${skills}<h3>被动</h3>${passives}`;
  $("#modal").classList.remove("hidden");
}

/* ---------------------------------------------------------------- 组队 → 技能 */
async function confirmTeam() {
  if (S.selected.length !== 4) {
    toast("请选择 4 名角色");
    return;
  }
  const data = await api(`/api/run/${S.runId}/team`, "POST", { members: S.selected });
  S.run.team = data.team;
  initLoadout();
  go("loadout");
  renderLoadout();
}

function initLoadout() {
  S.loadout = {};
  S.run.team.forEach((m) => {
    const p = S.catalog.professions[m.profession];
    S.loadout[m.id] = {
      skills: m.skills && m.skills.length === 4 ? m.skills.slice() : p.skills.slice(0, 4).map((s) => s.id),
      passive: m.passive || p.passives[0].id,
    };
  });
  S.tab = 0;
}

function renderLoadout() {
  const tabs = $("#loadout-tabs");
  tabs.innerHTML = "";
  S.run.team.forEach((m, i) => {
    const t = el("button", "tab" + (i === S.tab ? " on" : ""), esc(m.profession));
    t.onclick = () => {
      S.tab = i;
      renderLoadout();
    };
    tabs.appendChild(t);
  });

  const m = S.run.team[S.tab];
  const p = S.catalog.professions[m.profession];
  const chosen = S.loadout[m.id];
  const body = $("#loadout-body");
  body.innerHTML = "";

  body.appendChild(el("div", "small muted", `已选 ${chosen.skills.length} / 4 主动，被动 ${esc((p.passives.find((x) => x.id === chosen.passive) || {}).name || "")}`));

  p.skills.forEach((s) => {
    const on = chosen.skills.includes(s.id);
    const node = el("div", "sk" + (on ? " on" : ""));
    node.innerHTML = `
      <div class="top"><span class="nm">${esc(s.name)}</span>
        <span class="el ${esc(s.element)}">${esc(s.element)}</span></div>
      <div class="stat">${esc(s.scope)} ｜ 技 ${Math.round(s.physRate * 100)}% ／ 法 ${Math.round(s.magicRate * 100)}% ｜ 时间 ${s.timeCost}${s.cost && Object.keys(s.cost).length ? " ｜ 消耗 " + Object.entries(s.cost).map(([k, v]) => `${esc(k)}${v}`).join(" ") : ""}</div>
      <div class="desc">${esc(s.desc || "")}</div>`;
    node.onclick = () => {
      const idx = chosen.skills.indexOf(s.id);
      if (idx >= 0) chosen.skills.splice(idx, 1);
      else if (chosen.skills.length >= 4) toast("主动技能最多 4 个");
      else chosen.skills.push(s.id);
      renderLoadout();
    };
    body.appendChild(node);
  });

  body.appendChild(el("h3", "", "被动（二选一）"));
  p.passives.forEach((x) => {
    const on = chosen.passive === x.id;
    const node = el("div", "sk" + (on ? " on" : ""));
    node.innerHTML = `<div class="nm">${esc(x.name)}</div><div class="desc">${esc(x.desc)}</div>`;
    node.onclick = () => {
      chosen.passive = x.id;
      renderLoadout();
    };
    body.appendChild(node);
  });
}

async function saveLoadout() {
  const loadouts = S.run.team.map((m) => ({
    actorId: m.id,
    skills: S.loadout[m.id].skills,
    passive: S.loadout[m.id].passive,
  }));
  for (const l of loadouts) {
    if (l.skills.length !== 4) {
      toast("每人需要 4 个主动技能");
      return;
    }
  }
  const data = await api(`/api/run/${S.runId}/loadout`, "PUT", { loadouts });
  S.run.team = data.team;
  S.run.phase = "prep";
  await loadPreview();
  go("prep");
}

/* ---------------------------------------------------------------- 备战 */
async function loadPreview() {
  S.preview = await api(`/api/run/${S.runId}/wave/preview`);
  renderPrep();
}

function renderPrep() {
  const p = S.preview;
  if (!p) return;
  $("#prep-title").innerHTML = `第 ${p.wave} 波 <small>${esc(p.label)} ｜ 预期灵石 ${p.reward}</small>`;
  const body = $("#prep-body");

  const enemies = p.enemies.map((e) => `
    <div class="enemy-line">
      <span>${esc(e.name)} <span class="el ${esc(e.element)}" style="font-size:10px">${esc(e.element)}</span>
        <span class="tag">${esc(e.personality)}</span></span>
      <span class="mono">生命 ${e.hp} ｜ 攻 ${e.atk} ｜ 速 ${e.speed}</span>
    </div>`).join("");

  const team = p.team.map((m) => `
    <div class="enemy-line">
      <span>${esc(m.profession)}${m.passive ? ` <span class="tag">${esc(m.passive)}</span>` : ""}</span>
      <span class="mono">生命 ${m.hp}/${m.maxHp} ｜ 气血 ${m.qi} ｜ 灵力 ${m.ling} ｜ 减伤 ${Math.round(m.damageReduce * 100)}%</span>
    </div>`).join("");

  body.innerHTML = `
    <div class="block">
      <h3>敌方 <span class="tag">${p.kind === "boss" || p.kind === "final" ? "头目" : "小怪"}</span></h3>
      ${p.bossName ? `<div class="small muted">${esc(p.bossName)} · ${esc(p.template)}</div>` : ""}
      ${enemies}
    </div>
    <div class="block"><h3>我方</h3>${team}</div>`;
}

async function startBattle() {
  const res = await api(`/api/run/${S.runId}/battle/start`, "POST", {});
  S.battle = res.state;
  S.run = res.run;
  S.selection = null;
  go("battle");
  renderBattle();
}

/* ---------------------------------------------------------------- 战斗 */
function unitNode(a, acting, selectableSide) {
  const isPlayer = a.side === "player";
  const node = el("div", "unit" + (acting ? " acting" : "") + (selectableSide ? " targetable" : ""));
  const cls = a.element ? `el ${esc(a.element)}` : "";
  const intent = a.intent && a.intent.action === "attack"
    ? `<div class="intent">意图 ${esc(a.intent.name || "攻击")} · <span class="dmg">${a.intent.damage}</span></div>`
    : a.intent && a.intent.action === "defend"
      ? `<div class="intent">意图 防御 · 护盾 ${a.intent.shield}</div>`
      : a.intent && a.intent.action === "charge"
        ? `<div class="intent">意图 蓄力${a.intent.long ? "（长）" : ""} · 护盾 ${a.intent.shield}</div>`
        : a.intent && a.intent.action === "summon"
          ? `<div class="intent">意图 召唤傀儡</div>`
          : "";
  let resHtml = "";
  if (isPlayer) {
    const resName = (S.catalog.professions[a.profession] || {}).resource || "";
    const val = resName && a.resources ? a.resources[resName] : undefined;
    if (val !== undefined) {
      resHtml = `<div class="bar small"><i class="res" style="width:${pct(val, 1000)}%"></i></div>
        <div class="nums"><span>${esc(resName)}</span><span>${val}</span></div>`;
    }
  }
  node.innerHTML = `
    <div class="head">
      <span><span class="name">${esc(a.name)}</span>${a.element ? ` <span class="${cls}" style="font-size:11px">${esc(a.element)}</span>` : ""}</span>
      <span class="sub">${isPlayer ? esc(a.profession) : esc(a.personality || "")}${a.passive ? `<span class="badge">${esc(a.passive)}</span>` : ""}</span>
    </div>
    <div class="bar"><i style="width:${pct(a.hp, a.maxHp)}%"></i></div>
    <div class="nums"><span>${a.hp} / ${a.maxHp}</span><span>${a.shield > 0 ? "盾 " + a.shield : ""} 减伤 ${Math.round((a.damageReduce || 0) * 100)}%</span></div>
    ${resHtml}
    ${intent}`;
  return node;
}

function renderBattle() {
  const st = S.battle;
  if (!st) return;
  const actors = st.actors;
  const pending = st.pending;
  const actorId = pending ? pending.actorId : null;
  const sel = S.selection;

  const tl = $("#timeline");
  tl.innerHTML = "";
  (st.timeline || []).forEach((t, i) => {
    const node = el("div", "tl-item " + t.side + (i === 0 ? " now" : "") + (t.inserted ? " inserted" : ""),
      `${esc(t.name)}<br>${t.at}`);
    tl.appendChild(node);
  });

  $("#battle-hint").textContent = sel
    ? "选择目标以释放「" + ((pending.skills.find((s) => s.id === sel.skillId) || {}).name || "") + "」"
    : pending ? "轮到你行动" : "结算中…";

  const party = $("#party");
  party.innerHTML = "<h3>我方</h3>";
  const foes = $("#foes");
  foes.innerHTML = "<h3>敌方</h3>";

  actors.filter((a) => a.side === "player").forEach((a) => {
    const node = unitNode(a, a.id === actorId, sel && sel.side === "player");
    if (sel && sel.side === "player") node.onclick = () => submitAction(a.id);
    party.appendChild(node);
  });
  actors.filter((a) => a.side === "enemy").forEach((a) => {
    const node = unitNode(a, a.id === actorId, sel && sel.side === "enemy");
    if (sel && sel.side === "enemy") node.onclick = () => submitAction(a.id);
    foes.appendChild(node);
  });

  const box = $("#battle-actions");
  box.innerHTML = "";
  if (!pending) {
    box.appendChild(el("div", "small muted", "敌方行动中…"));
  } else {
    pending.skills.forEach((s) => {
      const btn = el("button", "skill-btn" + (sel && sel.skillId === s.id ? " on" : ""));
      const dmg = s.previewDamage
        ? `<span class="num"><b style="color:var(--hp)">${s.previewPhys || 0}</b> + <b style="color:var(--shen)">${s.previewMagic || 0}</b></span>`
        : "";
      btn.innerHTML = `
        <div class="top"><span>${esc(s.name)}</span><span class="el ${esc(s.element)}">${esc(s.element)}</span></div>
        <div>${dmg} ${s.usable ? "" : `<span class="meta">${esc(s.reason || "不可用")}</span>`}</div>
        <div class="meta">${esc(s.scope)} · 时间 ${s.timeCost}${s.previewCoeff && s.previewCoeff !== 1 ? " · 克制×" + s.previewCoeff : ""}</div>`;
      btn.disabled = !s.usable;
      btn.onclick = () => pickSkill(s);
      box.appendChild(btn);
    });
  }

  const log = $("#battle-log");
  log.innerHTML = (st.log || []).map((l) => `<div>${esc(l.text)}</div>`).join("");
  log.scrollTop = log.scrollHeight;
}

function pickSkill(skill) {
  const pending = S.battle.pending;
  if (!pending) return;
  if (["self", "ally_all", "ally_group"].includes(skill.scope)) {
    submitAction(pending.actorId);
    return;
  }
  S.selection = { skillId: skill.id, side: skill.scope === "ally" ? "player" : "enemy" };
  renderBattle();
}

async function submitAction(targetId) {
  const pending = S.battle.pending;
  if (!pending) return;
  const skillId = S.selection ? S.selection.skillId : null;
  if (!skillId) return;
  try {
    const res = await api(`/api/run/${S.runId}/battle/action`, "POST", {
      seq: S.battle.seq,
      actorId: pending.actorId,
      skillId,
      targetId,
    });
    S.battle = res.state;
    S.run = res.run;
    S.selection = null;
    if (res.result) {
      renderResult(res.result);
      go("result");
    } else {
      renderBattle();
    }
  } catch (e) {
    toast(e.message);
    refreshBattle();
  }
}

async function refreshBattle() {
  try {
    const res = await api(`/api/run/${S.runId}/battle`);
    S.battle = res.state;
    S.run = res.run;
    S.selection = null;
    renderBattle();
  } catch (e) {
    toast(e.message);
  }
}

/* ---------------------------------------------------------------- 结算 */
function renderResult(result) {
  const win = result && result.victory;
  $("#result-title").textContent = win ? "战斗胜利" : "战斗失败";
  const body = $("#result-body");
  if (win) {
    body.innerHTML = `
      <div class="result-big win">胜</div>
      <div class="block">
        <div class="enemy-line"><span>通过波次</span><span class="mono">第 ${result.wave} 波</span></div>
        <div class="enemy-line"><span>获得灵石</span><span class="mono">+${result.reward}</span></div>
        <div class="enemy-line"><span>当前灵石</span><span class="mono">${result.stones}</span></div>
        ${result.dead && result.dead.length ? `<div class="enemy-line"><span>阵亡</span><span>${result.dead.map(esc).join("、")}</span></div>` : ""}
      </div>`;
    const actions = $("#result-actions");
    actions.innerHTML = "";
    const btn = el("button", "btn primary", "继续");
    btn.onclick = () => continueRun();
    actions.appendChild(btn);
  } else {
    body.innerHTML = `
      <div class="result-big lose">败</div>
      <p class="muted small" style="text-align:center">全员阵亡。队伍将回到进入本波前的状态。</p>`;
    const actions = $("#result-actions");
    actions.innerHTML = "";
    const again = el("button", "btn primary", "重新开始本次战斗");
    again.onclick = () => restartBattle();
    const quit = el("button", "btn", "放弃这局游戏");
    quit.onclick = () => abandonRun();
    actions.appendChild(again);
    actions.appendChild(quit);
  }
}

async function continueRun() {
  const run = await api(`/api/run/${S.runId}/continue`, "POST", {});
  S.run = run;
  await routeByPhase();
}

async function routeByPhase() {
  const phase = S.run.phase;
  if (phase === "route") {
    renderRoute();
    go("route");
  } else if (phase === "auction") {
    await loadAuction();
    go("auction");
  } else if (phase === "snapshot") {
    renderSnapshot();
    go("snapshot");
  } else {
    await loadPreview();
    go("prep");
  }
}

async function restartBattle() {
  const res = await api(`/api/run/${S.runId}/battle/restart`, "POST", {});
  S.battle = res.state;
  S.run = res.run;
  S.selection = null;
  go("battle");
  renderBattle();
}

async function abandonRun() {
  const data = await api(`/api/run/${S.runId}/abandon`, "POST", {});
  S.run.finalWave = data.finalWave;
  S.run.phase = "snapshot";
  S.run.team = data.team;
  renderSnapshot();
  go("snapshot");
}

/* ---------------------------------------------------------------- 路线 */
function renderRoute() {
  const list = $("#route-list");
  list.innerHTML = "";
  (S.run.route || []).forEach((opt, i) => {
    const card = el("div", "route-card");
    const elements = {};
    opt.enemies.forEach((e) => (elements[e.element] = (elements[e.element] || 0) + 1));
    const dist = Object.entries(elements).map(([k, v]) => `${k}×${v}`).join(" ");
    card.innerHTML = `
      <h3>路线 ${i + 1} <span class="tag">${esc(opt.label)}</span></h3>
      <div class="line">敌人 ${opt.enemies.length} 名 ｜ ${esc(dist)} ｜ 难度 ${opt.difficulty}</div>
      <div class="line">预期灵石 <b>${opt.reward}</b></div>
      <div class="line">${opt.enemies.map((e) => esc(e.name)).join("、")}</div>`;
    card.onclick = async () => {
      try {
        await api(`/api/run/${S.runId}/route`, "POST", { index: i });
        S.run.phase = "prep";
        S.run.route = null;
        await loadPreview();
        go("prep");
      } catch (e) {
        toast(e.message);
      }
    };
    list.appendChild(card);
  });
}

/* ---------------------------------------------------------------- 拍卖会 */
async function loadAuction() {
  const data = await api(`/api/run/${S.runId}/auction`);
  S.auction = data;
  S.run.stones = data.stones;
  S.run.team = data.team;
  renderAuction();
}

function renderAuction() {
  const data = S.auction;
  if (!data) return;
  const a = data.auction;
  $("#auction-stones").textContent = `灵石 ${data.stones} ｜ 品阶 ${a.tier} ｜ 刷新 ${a.refreshLeft}`;
  const sel = $("#auction-member");
  sel.innerHTML = (S.run.team || []).map((m) => `<option value="${m.id}">${esc(m.profession)}</option>`).join("");

  const body = $("#auction-body");
  body.innerHTML = "";
  a.goods.forEach((g) => {
    const node = el("div", "item" + (g.sold ? " sold" : ""));
    const statName = (S.catalog.statName || {})[g.stat] || g.stat;
    const value = g.kind === "pill" ? `+${Math.round(g.value * 100)}%（${g.waves} 波）` : `+${g.value}`;
    node.innerHTML = `
      <div>
        <div class="nm">${esc(g.name)} <span class="tag">${g.kind === "pill" ? "灵丹" : "法器"}</span></div>
        <div class="sub">${esc(statName)} ${value}</div>
      </div>
      <div class="price">${g.price}</div>`;
    const btn = el("button", "btn small", g.sold ? "已售" : "购买");
    btn.disabled = g.sold || data.stones < g.price;
    btn.onclick = () => buyItem(g.id);
    node.appendChild(btn);
    body.appendChild(node);
  });
}

async function buyItem(itemId) {
  try {
    const data = await api(`/api/run/${S.runId}/auction/buy`, "POST", {
      itemId,
      memberId: $("#auction-member").value,
    });
    S.auction = data;
    S.run.stones = data.stones;
    S.run.team = data.team;
    renderAuction();
    toast("已购入");
  } catch (e) {
    toast(e.message);
  }
}

async function refreshAuction() {
  try {
    const data = await api(`/api/run/${S.runId}/auction/refresh`, "POST", {});
    S.auction = data;
    S.run.stones = data.stones;
    renderAuction();
    toast("货架已刷新");
  } catch (e) {
    toast(e.message);
  }
}

async function leaveAuction() {
  const run = await api(`/api/run/${S.runId}/auction/leave`, "POST", {});
  S.run = run;
  await routeByPhase();
}

/* ---------------------------------------------------------------- 快照 */
function renderSnapshot() {
  const body = $("#snapshot-body");
  const wave = S.run.finalWave != null ? S.run.finalWave : (S.run.wave || 0);
  const team = S.run.team || [];
  body.innerHTML = `
    <div class="result-big">第 ${wave} 波</div>
    <div class="block snap-team">
      ${team.map((m) => `<div class="enemy-line"><span>${esc(m.profession)}</span><span class="mono">生命 ${m.maxHp} ｜ 气血 ${m.qi} ｜ 灵力 ${m.ling}</span></div>`).join("")}
    </div>
    <p class="small muted">快照只保留永久部分：职业、技能配置、基础属性与法器增幅。</p>`;
}

async function saveSnapshot() {
  try {
    const snap = await api(`/api/run/${S.runId}/snapshot`, "POST", {});
    toast("快照已保存：" + snap.id);
  } catch (e) {
    toast(e.message);
  }
}

async function showSaves() {
  const data = await api("/api/snapshots");
  const body = $("#saves-body");
  body.innerHTML = "";
  if (!data.snapshots.length) {
    body.appendChild(el("p", "muted small", "暂无快照。通关或放弃一局后可保存。"));
  }
  data.snapshots.forEach((s) => {
    const card = el("div", "route-card");
    card.innerHTML = `<h3>第 ${s.wave} 波 <span class="tag">${esc(s.mode)}</span></h3>
      <div class="line">${s.team.map((t) => esc(t.profession)).join(" / ")}</div>`;
    card.onclick = () => startFromSnapshot(s);
    body.appendChild(card);
  });
  go("saves");
}

async function startFromSnapshot(snap) {
  await newRun({ mode: "endless", seed: snap.seed });
  const members = snap.team.map((t) => t.profession);
  const teamData = await api(`/api/run/${S.runId}/team`, "POST", { members });
  S.run.team = teamData.team;
  const loadouts = snap.team.map((t, i) => ({
    actorId: teamData.team[i].id,
    skills: t.skills,
    passive: t.passive,
  }));
  const data = await api(`/api/run/${S.runId}/loadout`, "PUT", { loadouts });
  S.run.team = data.team;
  S.run.phase = "prep";
  await loadPreview();
  go("prep");
}

/* ---------------------------------------------------------------- 事件 */
function bind() {
  $("#btn-start").onclick = () => newRun({ mode: "normal" });
  $("#btn-endless").onclick = () => showSaves();
  $("#btn-custom").onclick = () => $("#custom-form").classList.toggle("hidden");
  $("#custom-form").onsubmit = (ev) => {
    ev.preventDefault();
    newRun({
      mode: "custom",
      income: $("#f-income").value,
      seed: $("#f-seed").value,
      stones: $("#f-stones").value,
    });
  };
  $("#btn-team-confirm").onclick = () => confirmTeam();
  $("#btn-team-back").onclick = () => go("title");
  $("#btn-loadout-save").onclick = () => saveLoadout();
  $("#btn-loadout-back").onclick = () => {
    if (S.run && S.run.team && S.run.team.length) {
      if (S.preview) {
        renderPrep();
        go("prep");
      } else {
        renderTeam();
        go("team");
      }
    } else {
      go("team");
    }
  };
  $("#btn-battle-start").onclick = () => startBattle();
  $("#btn-prep-loadout").onclick = () => {
    initLoadout();
    renderLoadout();
    go("loadout");
  };
  $("#btn-auction-refresh").onclick = () => refreshAuction();
  $("#btn-auction-leave").onclick = () => leaveAuction();
  $("#btn-snapshot-save").onclick = () => saveSnapshot();
  $("#btn-snapshot-home").onclick = () => {
    S.runId = null;
    S.run = null;
    S.battle = null;
    S.preview = null;
    go("title");
  };
  $("#btn-saves-back").onclick = () => go("title");
  $("#modal-close").onclick = () => $("#modal").classList.add("hidden");
  $("#modal").onclick = (ev) => {
    if (ev.target.id === "modal") $("#modal").classList.add("hidden");
  };
}

async function init() {
  bind();
  try {
    S.catalog = await api("/api/catalog");
  } catch (e) {
    toast("静态数据加载失败：" + e.message);
  }
  go("title");
}

document.addEventListener("DOMContentLoaded", init);
