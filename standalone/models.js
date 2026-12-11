/* 战斗数据模型：纯数据结构 + 工厂。 */
(function (DT) {
  function round4(v) {
    return Math.round(Number(v) * 10000) / 10000;
  }

  function makeEffect(key, value, turns, applied) {
    return {
      key,
      value: Number(value),
      turns: turns === undefined ? -1 : turns,
      applied: applied || 0,
      to_dict() {
        return { source: this.key, value: round4(this.value), turns: this.turns };
      },
    };
  }

  function makeSkill(s) {
    const sk = {
      id: s.id, name: s.name, element: s.element, scope: s.scope,
      scope_n: s.scope_n || 0,
      phys_rate: s.phys_rate || 0, magic_rate: s.magic_rate || 0,
      time_cost: s.time_cost || 0,
      gain: s.gain ? { ...s.gain } : {},
      cost: s.cost ? { ...s.cost } : {},
      special: s.special || "",
      desc: s.desc || "",
      tags: s.tags ? [...s.tags] : [],
      to_dict() {
        return {
          id: this.id, name: this.name, element: this.element, scope: this.scope,
          scopeN: this.scope_n, physRate: this.phys_rate, magicRate: this.magic_rate,
          timeCost: this.time_cost, gain: this.gain, cost: this.cost,
          special: this.special, desc: this.desc, tags: this.tags,
        };
      },
    };
    return sk;
  }

  function makeActor(o) {
    return {
      id: "", side: "", name: "", profession: "", element: "",
      base_hp: 0, max_hp: 0, hp: 0, shield: 0, qi: 0, ling: 0,
      base_speed: 100, speed: 100,
      reduce: [], vulnerable: [], amplify: [], buffs: [],
      resources: {}, skills: [], passive: "",
      alive: true, next_time: 0, intent: null, slot: 0,
      flat_bonus: {}, percent_bonus: {},
      personality: "", template: "", monster_key: "", enemy_skills: [], extra: {},
      ...o,
    };
  }

  DT.models = { makeEffect, makeSkill, makeActor };
})(window.DT = window.DT || {});
