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
  lastHitId: null,
  dockCollapsed: false,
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
      <div class="stat">${scopeLabel(s.scope, s.scopeN)} ｜ 技 ${Math.round(s.physRate * 100)}% ／ 法 ${Math.round(s.magicRate * 100)}% ｜ 时间 ${s.timeCost}</div>
      <div class="desc">${esc(s.desc || "")}</div>
    </div>`).join("");
  const passives = p.passives.map((x) => `<div class="sk"><div class="nm">${esc(x.name)}</div><div class="desc">${esc(x.desc)}</div></div>`).join("");
  $("#modal-content").innerHTML = `
    <h2>${esc(name)} <small>${esc(p.role)}</small></h2>
    <div class="small muted">资源：${esc(p.resource)} ｜ 生命 ${p.hp} ｜ 气血 ${p.qi} ｜ 灵力 ${p.ling} ｜ 速度 ${p.speed}</div>
    <h3>职业基础机制</h3><div class="sk prof-mechanic"><div class="desc">${esc(p.mechanic || "暂无说明")}</div></div>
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
      <div class="stat">${scopeLabel(s.scope, s.scopeN)} ｜ 技 ${Math.round(s.physRate * 100)}% ／ 法 ${Math.round(s.magicRate * 100)}% ｜ 时间 ${s.timeCost}${s.cost && Object.keys(s.cost).length ? " ｜ 消耗 " + Object.entries(s.cost).map(([k, v]) => `${esc(k)}${v}`).join(" ") : ""}</div>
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
      <span>${esc(m.profession)}${m.passive ? ` <span class="tag">${esc(passiveName(m.passive))}</span>` : ""}</span>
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
  S.lastHitId = null;
  go("battle");
  renderBattle();
}

/* ---------------------------------------------------------------- 战斗 */
const INTENT_ICON = { attack: "⚔", defend: "🛡", charge: "✦", summon: "☾", buff: "↑", debuff: "↓" };
const SKILL_TAG = {
  zhen_buzhen: "阵盘+4", array_zhenji: "阵基", bamen: "引爆全部阵",
};
const ARRAY_ICON = { mihun: "迷", juling: "聚", shaji: "杀", huichun: "春", douzhuan: "斗", sancai: "才" };

function intentHtml(a) {
  const it = a.intent;
  if (!it) return "";
  const k = it.action || "attack";
  if (k === "attack") return `<div class="intent k-attack"><span class="ic">${INTENT_ICON.attack}</span>意图 ${esc(it.name || "攻击")} · <span class="dmg">${it.damage}</span></div>`;
  if (k === "defend") return `<div class="intent k-defend"><span class="ic">${INTENT_ICON.defend}</span>防御 · 护盾 ${it.shield}</div>`;
  if (k === "charge") return `<div class="intent k-charge"><span class="ic">${INTENT_ICON.charge}</span>蓄力${it.long ? "（长）" : ""} · 护盾 ${it.shield}</div>`;
  if (k === "summon") return `<div class="intent k-summon"><span class="ic">${INTENT_ICON.summon}</span>意图 召唤傀儡</div>`;
  return "";
}

function passiveName(id) {
  const pool = (S.catalog && S.catalog.passives) || {};
  return (pool[id] && pool[id].name) || "";
}

/* 资源条：现有量/上限，溢出与“将转化为伤害”的部分用绿色标出 */
function resBarHtml(a) {
  const r = a.res;
  if (!r) return "";
  const overflow = Math.max(0, r.overflow || 0);
  const convert = Math.max(0, Math.min(r.convert || 0, r.value));
  const denom = Math.max(1, r.cap || 0, r.value + overflow);
  const baseW = pct(Math.max(0, r.value - convert), denom);
  const convW = pct(convert, denom);
  const overW = pct(overflow, denom);
  const capTick = r.cap > 0 && r.cap < denom ? `<span class="cap-tick" style="left:${pct(r.cap, denom)}%"></span>` : "";
  let txt = `${esc(r.name)} ${r.value}${r.cap ? "/" + r.cap : ""}`;
  if (overflow) txt += `<span class="res-over-n"> ｜溢 ${overflow}</span>`;
  if (convert) txt += `<span class="res-over-n"> ｜${convert} 将转伤</span>`;
  return `<div class="bar small">${capTick}<i class="res" style="width:${baseW}%"></i><i class="res-conv" style="width:${convW}%"></i><i class="res-over" style="width:${overW}%"></i></div>
    <div class="nums"><span class="res-n">${txt}</span><span class="spd-n">速 ${a.speed ?? ""}</span></div>`;
}

/* 汇总敌人意图，给出每名队员的预计承伤与来源 */
function incomingMap(actors) {
  const players = actors.filter((a) => a.side === "player" && a.alive !== false);
  const sancai = players.some((p) => (p.buffs || []).some((b) => b.name === "三才阵"));
  const map = {};
  const add = (t, amount, name) => {
    const rec = map[t.id] || (map[t.id] = { total: 0, from: [] });
    const net = Math.max(0, Math.ceil(amount * (1 - (t.damageReduce || 0))) - (t.shield || 0));
    rec.total += net;
    if (rec.from.indexOf(name) < 0) rec.from.push(name);
  };
  for (const e of actors) {
    if (e.side !== "enemy" || e.alive === false || !e.intent || e.intent.action !== "attack") continue;
    const raw = Math.trunc(e.intent.damage || 0);
    if (sancai) {
      // 三才阵：先汇总再均摊，标注来源
      const share = raw / Math.max(1, players.length);
      for (const p of players) add(p, share, `${e.name}(三才阵)`);
      continue;
    }
    const scope = e.intent.scope || "single";
    let targets;
    if (scope === "all") {
      targets = players.slice();
    } else {
      let idx = players.findIndex((p) => p.id === e.intent.targetId);
      if (idx < 0) idx = 0;
      if (scope === "group") {
        const n = e.intent.n || 0;
        targets = players.slice(Math.max(0, idx - n), idx + n + 1);
      } else {
        targets = players.slice(idx, idx + 1);
      }
      const second = e.intent.secondTargetId ? players.find((p) => p.id === e.intent.secondTargetId) : null;
      if (second && targets.indexOf(second) < 0) targets.push(second);
    }
    for (const t of targets) add(t, raw, e.name);
  }
  return map;
}

function fmtSignedPct(v) {
  const p = Math.round(Number(v || 0) * 100);
  return (p >= 0 ? "+" : "") + p + "%";
}

/* 血条下的状态：通用数值合并，特殊效果保留专名并附 [层数]|[剩余] */
function buffChips(a) {
  const agg = { damage_out: 0, qi_pct: 0, ling_pct: 0, speed: 0 };
  const specials = [];
  (a.buffs || []).forEach((b) => {
    if (b.kind in agg) { agg[b.kind] += Number(b.value || 0); return; }
    const hit = specials.find((x) => x.name === b.name);
    if (hit) {
      hit.stacks += 1;
      hit.turns = Math.max(hit.turns, Number(b.turns));
      return;
    }
    const stacks = b.kind === "fuzhen" || b.kind === "yaowu" ? Math.max(1, Number(b.value || 1)) : 1;
    specials.push({ name: b.name, kind: b.kind, stacks, turns: Number(b.turns) });
  });
  let vul = 0;
  (a.vulnerable || []).forEach((v) => { vul += Number(v.value || 0); });
  const chips = [];
  if (agg.damage_out) chips.push(`<span class="chip agg-buff">增伤 ${fmtSignedPct(agg.damage_out)}</span>`);
  if (agg.qi_pct) chips.push(`<span class="chip agg-buff">气血 ${fmtSignedPct(agg.qi_pct)}</span>`);
  if (agg.ling_pct) chips.push(`<span class="chip agg-buff">灵力 ${fmtSignedPct(agg.ling_pct)}</span>`);
  if (vul) chips.push(`<span class="chip agg-debuff">易伤 ${fmtSignedPct(vul)}</span>`);
  if (agg.speed > 0) chips.push(`<span class="chip agg-buff">加速 ${fmtSignedPct(agg.speed)}</span>`);
  if (agg.speed < 0) chips.push(`<span class="chip agg-debuff">减速 ${fmtSignedPct(agg.speed)}</span>`);
  specials.slice(0, 6).forEach((s) => {
    const t = s.turns > 0 ? s.turns : "∞";
    const cls = s.kind === "reduce" || s.kind === "attack_down" ? "debuff" : "buff";
    chips.push(`<span class="chip ${cls}">${esc(s.name)} [${s.stacks}]|[${t}]</span>`);
  });
  return chips.join("");
}

function showUnitDetail(a) {
  const d = a.detail || {};
  const isPlayer = a.side === "player";
  const rows = [
    ["生命", `${a.hp} / ${a.maxHp}${a.shield ? `（护盾 ${a.shield}）` : ""}`],
    ["气血", a.qi], ["灵力", a.ling], ["速度", a.speed],
    ["减伤", `${Math.round((a.damageReduce || 0) * 100)}%`],
  ];
  if (a.res) rows.push(["资源", `${a.res.name} ${a.res.value}${a.res.cap ? "/" + a.res.cap : ""}`]);
  const stats = rows.map(([k, v]) => `<div class="enemy-line"><span>${esc(k)}</span><span class="mono">${esc(v)}</span></div>`).join("");
  const skills = (d.skills || []).map((s) => `
    <div class="sk">
      <div class="top"><span class="nm">${esc(s.name)}</span>${s.element ? `<span class="el ${esc(s.element)}">${esc(s.element)}</span>` : ""}</div>
      <div class="stat">${esc(s.meta || "")}</div>
      <div class="desc">${esc(s.desc || "")}</div>
    </div>`).join("");
  const status = (d.status || []).map((b) => `
    <div class="enemy-line"><span>${esc(b.name)}<span class="muted small"> ${esc(b.desc || "")}</span></span><span class="mono">${b.turns > 0 ? b.turns + " 回合" : "常驻"}</span></div>`).join("");
  $("#modal-content").innerHTML = `
    <h2>${esc(a.name)} <small>${esc(isPlayer ? a.profession : (a.template || "妖物"))}${a.element ? " · " + esc(a.element) : ""}</small></h2>
    <div class="small muted">${isPlayer ? "我方" : "敌方" + (a.personality ? " ｜ " + esc(a.personality) : "")}</div>
    <h3>当前数值</h3><div class="sk prof-mechanic">${stats}</div>
    <h3>${isPlayer ? "职业基础机制" : "敌方机制"}</h3>
    <div class="sk prof-mechanic"><div class="desc">${esc(d.mechanic || "无")}</div></div>
    <h3>携带技能</h3>${skills || '<div class="small muted">无</div>'}
    <h3>状态</h3>${status || '<div class="small muted">无</div>'}`;
  $("#modal").classList.remove("hidden");
}

function unitNode(a, acting, selectableSide, incoming, picked, inRange) {
  const isPlayer = a.side === "player";
  const node = el("div", "unit" + (acting ? " acting" : "") + (selectableSide ? " targetable" : "") + (picked ? " picked" : "") + (inRange && !picked ? " in-range" : "") + (a.alive === false ? " dead" : ""));
  node.dataset.id = a.id;
  const cls = a.element ? `el ${esc(a.element)}` : "";
  const shieldPct = a.maxHp > 0 ? Math.min(100, (a.shield || 0) / a.maxHp * 100) : 0;
  const chips = buffChips(a);
  const sub = isPlayer ? esc(passiveName(a.passive)) : esc(a.personality || "");
  const incomingHtml = isPlayer && a.alive !== false && incoming && incoming.total > 0
    ? `<div class="incoming">−${incoming.total} <span class="src">← ${incoming.from.map(esc).join("、")}</span></div>`
    : "";
  node.innerHTML = `
    <div class="head">
      <span class="name-line"><span class="name">${esc(a.name)}${a.alive === false ? '<span class="dead-tag">已殁</span>' : ""}</span><button class="detail-btn" type="button">详细</button>${a.element ? `<span class="${cls}" style="font-size:11px">${esc(a.element)}</span>` : ""}</span>
      <span class="sub">${sub}</span>
    </div>
    <div class="bar"><i style="width:${pct(a.hp, a.maxHp)}%"></i><span class="bar-shield" style="width:${shieldPct}%"></span></div>
    <div class="nums"><span class="hp-n"><b>${a.hp}</b> / ${a.maxHp}${a.shield > 0 ? ` ｜ <span style="color:var(--shield)">盾 ${a.shield}</span>` : ""}</span><span>减伤 ${Math.round((a.damageReduce || 0) * 100)}%</span></div>
    ${isPlayer ? resBarHtml(a) : ""}
    ${incomingHtml}
    ${a.alive === false ? "" : intentHtml(a)}
    ${chips ? `<div class="chips">${chips}</div>` : ""}`;
  const db = node.querySelector(".detail-btn");
  if (db) db.onclick = (ev) => { ev.stopPropagation(); showUnitDetail(a); };
  return node;
}

function zhenPanelHtml(zhen) {
  if (!zhen) return "";
  const arrays = zhen.arrays || [];
  const allowed = zhen.allowed || [];
  const activeKeys = arrays.map((x) => x.key);
  const activeRows = arrays.map((x) => `
    <div class="sp-row">
      <span class="sp-nm">${esc(x.name)} <b>${x.turns}</b></span>
      <span class="sp-desc">${esc(x.desc || "")}</span>
    </div>`).join("");
  const inactive = allowed.filter((x) => activeKeys.indexOf(x.key) < 0);
  const zj = zhen.zhenji > 0
    ? `<div class="sp-row zj"><span class="sp-nm">阵基 <b>${zhen.zhenji}</b></span><span class="sp-desc">${esc(zhen.zhenjiDesc || "")}</span></div>`
    : "";
  const idle = inactive.length
    ? `<div class="zh-grid">${inactive.map((x) => `<span class="zh-chip off">${esc(x.name)}</span>`).join("")}</div>`
    : "";
  const arrn = arrays.length + ((zhen.zhenji || 0) > 0 ? 1 : 0);
  const hd = zhen.hundun ? `<span class="zh-chip hundun">混沌 ${arrn}/4</span>` : "";
  return `<div class="zhen-panel side-panel">
    <div class="sp-head"><span class="sp-title">阵盘</span><span><b>${zhen.res}</b> <span class="muted">/ ${zhen.cap}</span> ${hd}</span></div>
    ${zj}${activeRows}${idle}
  </div>`;
}

/* 蛊巫 / 谋士：只列出携带的蛊虫与陷阱，宿主身上的标识在单位血条下 */
function loadoutPanelHtml(p, title) {
  if (!p) return "";
  const res = p.res ? `<span><b>${p.res.value}</b> <span class="muted">/ ${p.res.cap}</span></span>` : "";
  return `<div class="side-panel">
    <div class="sp-head"><span class="sp-title">${esc(title)}</span>${res}</div>
    ${p.list.map((x) => `<div class="sp-row"><span class="sp-nm">${esc(x.name)}</span><span class="sp-desc">${esc(x.desc || "")}</span></div>`).join("")}
  </div>`;
}

function renderBattle() {
  const st = S.battle;
  if (!st) return;
  const actors = st.actors;
  const pending = st.pending;
  const actorId = pending ? pending.actorId : null;
  const sel = S.selection;
  const inc = incomingMap(actors);

  const tl = $("#timeline");
  tl.innerHTML = "";
  (st.timeline || []).forEach((t, i) => {
    const node = el("div", "tl-item " + t.side + (i === 0 ? " now" : "") + (t.inserted ? " inserted" : ""));
    node.innerHTML = `<span class="tl-nm">${esc(t.name)}</span><span class="tl-at">${i === 0 ? "行动中" : t.at + " 后"}</span>`;
    tl.appendChild(node);
  });

  const hint = $("#battle-hint");
  const selSk = sel && pending ? pending.skills.find((s) => s.id === sel.skillId) : null;
  hint.className = "hint" + (selSk ? " acting" : pending ? " acting" : " enemy-turn");
  let hintHtml;
  if (selSk) {
    if (sel.needsTarget && !sel.targetId) hintHtml = `<span class="dot"></span>选择目标 · 「${esc(selSk.name)}」<span class="muted">（点击单位）</span>`;
    else if (sel.needsTarget) hintHtml = `<span class="dot"></span>已选目标 · 再次点击目标或技能确认释放`;
    else hintHtml = `<span class="dot"></span>再次点击技能确认释放 · 「${esc(selSk.name)}」`;
  } else if (pending) {
    hintHtml = `<span class="dot"></span>${esc((actors.find((a) => a.id === actorId) || {}).name || "")} 的行动 · 择术而施`;
  } else {
    hintHtml = `<span class="dot"></span>敌方行动中…`;
  }
  hint.innerHTML = hintHtml;

  const party = $("#party");
  const foes = $("#foes");
  const P = actors.filter((a) => a.side === "player");
  const E = actors.filter((a) => a.side === "enemy");
  const cnt = (list) => { const alive = list.filter((a) => a.alive !== false).length; return `${alive}/${list.length}`; };
  party.innerHTML = `<div class="side-title"><span>我方 · 道途同修</span><span class="cnt">${cnt(P)} 存续</span></div>`;
  foes.innerHTML = `<div class="side-title"><span>敌方 · ${st.wave ? "第" + st.wave + "波" : ""}${esc(st.waveLabel || "")}</span><span class="cnt">${cnt(E)} 尚存</span></div>`;
  const rangeSet = new Set();
  if (sel && sel.targetId && pending) {
    const sk = pending.skills.find((s) => s.id === sel.skillId);
    if (sk) for (const id of rangeIds(sel, sk, sel.side === "enemy" ? E : P)) rangeSet.add(id);
  }
  P.forEach((a) => {
    const picked = !!(sel && sel.targetId === a.id);
    const node = unitNode(a, a.id === actorId, !!(sel && sel.needsTarget && sel.side === "player"), inc[a.id], picked, rangeSet.has(a.id));
    if (sel && sel.needsTarget && sel.side === "player") node.onclick = () => pickTarget(a.id);
    party.appendChild(node);
  });
  E.forEach((a) => {
    const picked = !!(sel && sel.targetId === a.id);
    const node = unitNode(a, a.id === actorId, !!(sel && sel.needsTarget && sel.side === "enemy"), null, picked, rangeSet.has(a.id));
    if (sel && sel.needsTarget && sel.side === "enemy") node.onclick = () => pickTarget(a.id);
    foes.appendChild(node);
  });
  if (sel && rangeSet.size > 1) drawRangeBox(sel.side === "enemy" ? foes : party, rangeSet);
  playHits(st.hits, actors);
  party.insertAdjacentHTML("beforeend", zhenPanelHtml(st.zhen) + loadoutPanelHtml(st.guPanel, "蛊虫") + loadoutPanelHtml(st.plotPanel, "陷阱"));

  const box = $("#battle-actions");
  box.innerHTML = "";
  box.classList.toggle("collapsed", !!S.dockCollapsed);
  box.insertAdjacentHTML("afterbegin",
    `<button class="dock-toggle" id="dock-toggle" type="button">${S.dockCollapsed ? "展开技能坞 ▴" : "收起技能坞 ▾"}</button>`);
  $("#dock-toggle").onclick = () => { S.dockCollapsed = !S.dockCollapsed; renderBattle(); };
  document.body.classList.toggle("dock-collapsed", !!S.dockCollapsed);
  if (!pending) {
    box.innerHTML = `<div class="dock-wait">敌方运筹中…</div>`;
  } else {
    const act = actors.find((a) => a.id === pending.actorId);
    const rr = act && act.res;
    const resTxt = rr
      ? `<span class="dock-res">${esc(rr.name)} <b>${rr.value}</b>${rr.cap ? "/" + rr.cap : ""}` +
        `${rr.overflow ? ` <span class="ov">溢 ${rr.overflow}</span>` : ""}${rr.convert ? ` <span class="ov">${rr.convert} 将转伤</span>` : ""}</span>`
      : "";
    const title = pending.actorName === pending.actorProfession
      ? esc(pending.actorName || "")
      : `${esc(pending.actorName || "")} · ${esc(pending.actorProfession || "")}`;
    const cancel = sel ? `<button class="cancel-pick" id="dock-cancel" type="button" title="取消技能选择">✕</button>` : "";
    box.insertAdjacentHTML("beforeend",
      `<div class="dock-actor"><span class="av">${esc((pending.actorProfession || "敌").slice(0, 1))}</span><span>${title}</span>` +
      resTxt + cancel + (pending.extra ? `<span class="extra-flag">额外行动 ×${pending.remaining}</span>` : "") + `</div>`);
    const cb = $("#dock-cancel");
    if (cb) cb.onclick = () => { S.selection = null; renderBattle(); };
    const grid = el("div", "skills");
    pending.skills.forEach((s) => {
      const btn = el("button", "skill-btn elem-" + esc(s.element) + (sel && sel.skillId === s.id ? " on" : ""));
      let desc = esc(s.desc || "");
      if (s.special === "bamen") { const bc = s.discCount || 0; desc = `耗 ${bc} 阵盘（不撤大阵），倍率 ${Math.min(500, Math.trunc(60 + 10 * bc))}% 调和法伤`; }
      const sup = [];
      if (s.previewHeal) sup.push(`<span class="heal-n">治疗 ${s.previewHeal}</span>`);
      if (s.previewShield) sup.push(`<span class="shield-n">护盾 ${s.previewShield}</span>`);
      if (s.previewGain) sup.push(`<span class="gain-n">悬壶 +${s.previewGain}</span>`);
      const dmg = s.previewDamage
        ? `<span class="num"><span class="phys">${s.previewPhys || 0}</span> 技 + <span class="mag">${s.previewMagic || 0}</span> 法${s.previewCoeff && s.previewCoeff !== 1 ? ` <span style="color:var(--accent)">×${s.previewCoeff}</span>` : ""}</span>`
        : (sup.length ? `<span class="num">${sup.join(" ｜ ")}</span>` : `<span class="num muted">${desc}</span>`);
      const hasCost = !!(s.cost && Object.keys(s.cost).length);
      const hasGain = !!(s.gain && Object.keys(s.gain).length);
      const label = s.costLabel || "";
      const gainish = hasGain || label.startsWith("得");
      const costTxt = hasCost
        ? `耗 ${Object.entries(s.cost).map(([k, v]) => `${esc(k)}${v}`).join(" ")}`
        : (label || (hasGain ? `得 ${Object.entries(s.gain).map(([k, v]) => `${esc(k)}${v}`).join(" ")}` : (s.actionLabel || "无消耗")));
      btn.innerHTML = `
        <div class="row1"><span class="nm${s.specialReady ? " special" : ""}">${esc(s.name)}</span><span class="cost${gainish ? " gain" : ""}">${costTxt}</span></div>
        <div class="row2">${dmg}<span class="meta">${s.usable ? `${scopeLabel(s.scope, s.scopeN)} · ${s.timeCost}时` : esc(s.reason || "不可用")}</span></div>`;
      btn.disabled = !s.usable;
      btn.onclick = () => pickSkill(s);
      grid.appendChild(btn);
    });
    box.appendChild(grid);
  }

  const log = $("#battle-log");
  log.innerHTML = logLines(st.log || []);
  log.scrollTop = log.scrollHeight;
  const zoom = $("#log-zoom");
  if (zoom) zoom.onclick = (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    showLogModal(st.log || []);
  };
}

/* 击杀/伤害/关键行高亮；放大日志复用同一套渲染 */
const KILL_LINE = /击破|阵亡|溃散/;
function logLines(lines) {
  return lines.map((l) => {
    const cls = KILL_LINE.test(l.text) ? "kill-line"
      : (/伤害|斩|击|引爆/.test(l.text) ? "dmg-line" : (/阵|布/.test(l.text) ? "hl" : ""));
    return `<div class="${cls}">${esc(l.text)}</div>`;
  }).join("");
}

function showLogModal(lines) {
  $("#modal-content").innerHTML = `<h2>战斗日志 <small>共 ${lines.length} 条</small></h2>
    <div class="log log-full">${logLines(lines)}</div>`;
  $("#modal").classList.remove("hidden");
  const body = $("#modal-content .log-full");
  if (body) body.scrollTop = body.scrollHeight;
}

function scopeLabel(sc, n = 0) {
  if (sc === "single") return "单体";
  if (sc === "splash") return `溅射${Number(n) || 0}`;
  if (sc === "group") return `群体${Number(n) || 0}`;
  if (sc === "all") return "全体";
  if (sc === "ally_group") return `友方群体${Number(n) || 0}`;
  return ({ self: "自身", ally: "单体友方", ally_all: "我方全体", enemy: "单体敌方", enemy_all: "敌方全体", enemy_group: "敌方群体" })[sc] || sc;
}

function pickSkill(skill) {
  const pending = S.battle.pending;
  if (!pending) return;
  const sel = S.selection;
  if (sel && sel.skillId === skill.id) {
    // 重复点击同一技能 = 确认释放（不再作为取消）
    if (sel.needsTarget && !sel.targetId) { toast("请先选择目标"); return; }
    submitAction(sel.needsTarget ? sel.targetId : pending.actorId, skill.id);
    return;
  }
  const needsTarget = ["single", "splash", "group", "ally", "ally_group"].includes(skill.scope);
  const side = !needsTarget ? null : (skill.scope.startsWith("ally") ? "player" : "enemy");
  S.selection = { skillId: skill.id, side, targetId: null, needsTarget };
  renderBattle();
}

/* 范围目标：群体按半径、溅射按距离 */
function rangeIds(sel, skill, list) {
  if (!sel || !sel.targetId) return [];
  const idx = list.findIndex((a) => a.id === sel.targetId);
  if (idx < 0) return [sel.targetId];
  const n = Number(skill.scopeN || 0);
  if (skill.scope === "group" || skill.scope === "ally_group") {
    return list.slice(Math.max(0, idx - n), idx + n + 1).map((a) => a.id);
  }
  if (skill.scope === "splash") {
    return list.filter((a, i) => Math.abs(i - idx) <= n).map((a) => a.id);
  }
  return [sel.targetId];
}

function drawRangeBox(host, ids) {
  const nodes = Array.from(host.querySelectorAll(".unit")).filter((n) => ids.has(n.dataset.id));
  if (nodes.length < 2) return;
  let top = Infinity, left = Infinity, right = -Infinity, bottom = -Infinity;
  for (const n of nodes) {
    top = Math.min(top, n.offsetTop);
    left = Math.min(left, n.offsetLeft);
    right = Math.max(right, n.offsetLeft + n.offsetWidth);
    bottom = Math.max(bottom, n.offsetTop + n.offsetHeight);
  }
  const box = el("div", "range-box");
  box.style.top = `${top - 5}px`;
  box.style.left = `${left - 5}px`;
  box.style.width = `${right - left + 10}px`;
  box.style.height = `${bottom - top + 10}px`;
  host.appendChild(box);
}

/* 受伤动画：友方闪红，敌方按属性闪金/蓝/棕；伤害数字 1 秒淡出 */
const HIT_CLASS = { "阳": "hit-yang", "阴": "hit-yin", "调和": "hit-harmony" };
const DMG_CLASS = { "阳": "dmg-yang", "阴": "dmg-yin", "调和": "dmg-harmony" };
function playHits(hits, actors) {
  if (!hits || !hits.length) return;
  const maxId = hits[hits.length - 1].id;
  if (S.lastHitId == null) { S.lastHitId = maxId; return; }
  const fresh = hits.filter((h) => h.id > S.lastHitId);
  S.lastHitId = maxId;
  if (!fresh.length) return;
  const units = Array.from(document.querySelectorAll("#party .unit, #foes .unit"));
  for (const h of fresh) {
    const a = (actors || []).find((x) => x.id === h.targetId);
    if (!a) continue;
    const unit = units.find((n) => n.dataset.id === h.targetId);
    if (!unit) continue;
    const isPlayer = a.side === "player";
    const cls = isPlayer ? "hit-friend" : (HIT_CLASS[h.element] || "hit-harmony");
    unit.classList.add(cls);
    const num = el("span", "dmg-float " + (isPlayer ? "dmg-red" : (DMG_CLASS[h.element] || "dmg-harmony")), `-${h.amount}`);
    unit.appendChild(num);
    setTimeout(() => unit.classList.remove(cls), 450);
    setTimeout(() => num.remove(), 1000);
  }
}

/* 点击单位：先选中，再次点击同一单位才释放 */
function pickTarget(id) {
  const sel = S.selection;
  if (!sel || !sel.needsTarget) return;
  if (sel.targetId === id) {
    submitAction(id, sel.skillId);
    return;
  }
  sel.targetId = id;
  renderBattle();
}

async function submitAction(targetId, skillIdOverride) {
  const pending = S.battle.pending;
  if (!pending) return;
  const skillId = skillIdOverride || (S.selection ? S.selection.skillId : null);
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
  S.lastHitId = null;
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
  [["pill", "灵丹"], ["artifact", "法器"]].forEach(([kind, label]) => {
    const list = a.goods.filter((g) => g.kind === kind);
    if (!list.length) return;
    const group = el("div", "auction-group");
    group.innerHTML = `<h3>${label} <span class="tag">${list.length} 件</span></h3>`;
    const grid = el("div", "auction-grid");
    list.forEach((g) => {
      const node = el("div", "item" + (g.sold ? " sold" : ""));
      const statName = (S.catalog.statName || {})[g.stat] || g.stat;
      const value = g.kind === "pill" ? `+${Math.round(g.value * 100)}%（${g.waves}波）` : `+${g.value}`;
      node.innerHTML = `
        <div class="nm">${esc(g.name)}</div>
        <div class="sub">${esc(statName)} ${value}</div>
        <div class="foot"><span class="price">${g.price}</span></div>`;
      const btn = el("button", "btn small", g.sold ? "已售" : "购买");
      btn.disabled = g.sold || data.stones < g.price;
      btn.onclick = () => buyItem(g.id);
      node.querySelector(".foot").appendChild(btn);
      grid.appendChild(node);
    });
    group.appendChild(grid);
    body.appendChild(group);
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

/* ---------------------------------------------------------------- 界面预览（调试） */
const UI_PAGES = [
  ["title", "标题"], ["team", "组队"], ["loadout", "技能"], ["prep", "备战"], ["battle", "战斗"],
  ["result", "结算"], ["route", "路线"], ["auction", "拍卖"], ["snapshot", "快照"], ["saves", "选档"],
];
const UI_PREVIEW = { ready: false, page: "title" };

async function openUiPreview() {
  try {
    if (!S.catalog) S.catalog = await api("/api/catalog");
    if (!UI_PREVIEW.ready) {
      toast("正在准备预览数据…");
      await buildUiPreviewData();
      buildPreviewBar();
    }
    document.body.classList.add("previewing");
    $("#ui-preview-bar").classList.remove("hidden");
    showUiPage(UI_PREVIEW.page || "title");
  } catch (e) {
    toast("预览准备失败：" + e.message);
  }
}

async function buildUiPreviewData() {
  const names = ["剑仙", "阵师", "蛊巫", "谋士"];
  const created = await api("/api/run", "POST", { mode: "normal", seed: 20261210, incomeExponent: 3, initialStones: 0 });
  S.runId = created.runId;
  S.run = await api(`/api/run/${S.runId}`);
  S.selected = names;
  renderTeam();
  const teamData = await api(`/api/run/${S.runId}/team`, "POST", { members: names });
  S.run.team = teamData.team;
  initLoadout();
  renderLoadout();
  const loadouts = S.run.team.map((m) => ({
    actorId: m.id, skills: S.loadout[m.id].skills, passive: S.loadout[m.id].passive,
  }));
  const lo = await api(`/api/run/${S.runId}/loadout`, "PUT", { loadouts });
  S.run.team = lo.team;
  S.run.phase = "prep";
  S.preview = await api(`/api/run/${S.runId}/wave/preview`);
  renderPrep();
  const started = await api(`/api/run/${S.runId}/battle/start`, "POST", {});
  S.battle = started.state;
  S.run = started.run;
  S.lastHitId = null;
  // 预览用示例数据：路线、拍卖会与终章
  S.run.route = [
    { label: "稳妥", difficulty: 1, reward: 120, enemies: [{ name: "山魈", element: "阴" }, { name: "石傀", element: "土" }] },
    { label: "险途", difficulty: 2, reward: 210, enemies: [{ name: "焰鸦", element: "阳" }, { name: "焰鸦", element: "阳" }, { name: "蚀影", element: "阴" }] },
    { label: "死地", difficulty: 3, reward: 320, enemies: [{ name: "傀儡·甲", element: "调和" }, { name: "傀儡·乙", element: "调和" }, { name: "傀儡·丙", element: "调和" }, { name: "执棋者", element: "调和" }] },
  ];
  S.run.finalWave = 12;
  const stats = ["hp", "qi", "ling"];
  const PILL = { hp: ["长春丹", 0.10], qi: ["活血丹", 0.10], ling: ["养灵丹", 0.10] };
  const ART = { hp: ["长生息", 260], qi: ["气血宝珠", 65], ling: ["灵力法袍", 65] };
  const mockGoods = [];
  for (let i = 0; i < 8; i++) {
    const st = stats[i % 3];
    mockGoods.push({ id: `gp${i}`, name: PILL[st][0], kind: "pill", stat: st, value: PILL[st][1], waves: 3, price: 6800 + i * 420, sold: i === 3 });
  }
  for (let i = 0; i < 8; i++) {
    const st = stats[(i + 1) % 3];
    mockGoods.push({ id: `ga${i}`, name: ART[st][0], kind: "artifact", stat: st, value: ART[st][1], price: 10500 + i * 560, sold: i === 6 });
  }
  S.auction = { stones: 32000, auction: { tier: 2, refreshLeft: 1, goods: mockGoods } };
  UI_PREVIEW.ready = true;
}

function buildPreviewBar() {
  const bar = $("#ui-preview-bar");
  bar.innerHTML = `<span class="pv-title">界面预览</span>` +
    UI_PAGES.map(([k, n]) => `<button class="pv-btn" data-page="${k}">${n}</button>`).join("") +
    `<button class="pv-btn pv-exit" id="pv-exit">退出</button>`;
  bar.querySelectorAll(".pv-btn[data-page]").forEach((b) => {
    b.onclick = () => showUiPage(b.dataset.page);
  });
  $("#pv-exit").onclick = () => {
    document.body.classList.remove("previewing");
    bar.classList.add("hidden");
    go("title");
  };
}

function renderPreviewSaves() {
  const mock = [{ wave: 9, mode: "normal", team: [{ profession: "剑仙" }, { profession: "医者" }, { profession: "阵师" }, { profession: "谋士" }] }];
  $("#saves-body").innerHTML = mock.map((s) => `
    <div class="route-card"><h3>第 ${s.wave} 波 <span class="tag">${esc(s.mode)}</span></h3>
      <div class="line">${s.team.map((t) => esc(t.profession)).join(" / ")}</div></div>`).join("");
}

function showUiPage(page) {
  UI_PREVIEW.page = page;
  document.querySelectorAll("#ui-preview-bar .pv-btn[data-page]").forEach((b) => {
    b.classList.toggle("on", b.dataset.page === page);
  });
  if (page === "team") renderTeam();
  else if (page === "loadout") renderLoadout();
  else if (page === "prep") renderPrep();
  else if (page === "battle") renderBattle();
  else if (page === "result") renderResult({ victory: true, wave: 5, reward: 180, stones: 320, dead: ["刀客"] });
  else if (page === "route") renderRoute();
  else if (page === "auction") renderAuction();
  else if (page === "snapshot") renderSnapshot();
  else if (page === "saves") renderPreviewSaves();
  go(page);
}

/* ---------------------------------------------------------------- 事件 */
function bind() {
  $("#btn-start").onclick = () => newRun({ mode: "normal" });
  $("#btn-endless").onclick = () => showSaves();
  $("#btn-custom").onclick = () => $("#custom-form").classList.toggle("hidden");
  $("#btn-preview").onclick = () => openUiPreview();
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
