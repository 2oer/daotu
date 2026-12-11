/* 静态配置：职业、技能、被动、妖物、头目、道具。运行时只读。 */
(function (DT) {
  const SK = DT.models.makeSkill;
  const SKILLS = {};
  function S(o) { const s = SK(o); SKILLS[s.id] = s; return s.id; }

  // 剑仙
  //修改了命名,需要更新并统一内部名id类和special类('xiaoqian','renjian')
  S({ id: "sword_yujian", name: "御剑", element: "调和", scope: "single", phys_rate: 0.20, magic_rate: 0.10, time_cost: 0.7, special: "yujian", desc: "剑气<500：获得200剑气并加速50%；≥500：消耗500，获得2次额外行动" });
  S({ id: "sword_feixian", name: "飞仙", element: "阳", scope: "single", phys_rate: 0.60, magic_rate: 0.80, time_cost: 1.3, special: "feixian", desc: "剑气≥100时消耗100，追加80%阳属性法伤" });
  S({ id: "sword_xuanyin", name: "玄阴", element: "阴", scope: "single", phys_rate: 0.60, magic_rate: 0.80, time_cost: 1.3, special: "xuanyin", desc: "剑气≥100时消耗100，追加80%阴属性法伤" });
  S({ id: "sword_jianzhen", name: "剑阵", element: "调和", scope: "splash", time_cost: 2.0, special: "jianzhen", scope_n: 2, desc: "消耗最多500剑气，每点提供0.25%技伤与0.25%法伤，溅射2" });
  S({ id: "sword_tianjian", name: "天剑", element: "阳", scope: "single", phys_rate: 1.00, magic_rate: 1.00, time_cost: 2.0, special: "tianjian", desc: "剑气>400时消耗150，追加100%阳属性法伤，该段溅射1" });
  S({ id: "sword_jiankaitianmen", name: "剑开天门", element: "阴", scope: "single", time_cost: 2.0, special: "jiankaitianmen", desc: "消耗全部剑气，技25%+0.1%×剑气、法50%+0.1%×剑气，伤害×(1+0.25×生命百分比)" });
  S({ id: "sword_liangyi", name: "两仪剑", element: "调和", scope: "splash", phys_rate: 0.20, magic_rate: 0.20, time_cost: 0.7, gain: { "剑气": 150 }, scope_n: 1, desc: "溅射1，获取150剑气" });
  S({ id: "sword_feijian", name: "飞剑", element: "阴", scope: "single", magic_rate: 0.75, time_cost: 0.7, gain: { "剑气": 300 }, desc: "获取300剑气" });

  // 武夫
  S({ id: "wu_beng", name: "崩拳", element: "阳", scope: "single", phys_rate: 0.55, time_cost: 0.7, gain: { "拳罡": 6 }, desc: "技55%，获得6拳罡" });
  S({ id: "wu_yun", name: "云手", element: "调和", scope: "single", phys_rate: 0.60, time_cost: 0.7, gain: { "拳罡": 4 }, desc: "技60%，获得4拳罡" });
  S({ id: "wu_die", name: "叠浪", element: "阴", scope: "single", phys_rate: 0.75, time_cost: 0.75, desc: "若上一次行动回合消耗了 拳罡 则这回合使用 叠浪 可以获得 1 额外回合"});
  S({ id: "wu_xu", name: "蓄势", element: "调和", scope: "self", time_cost: 1.5, gain: { "拳罡": 10 }, special: "xushi", desc: "获得10拳罡；下一次行动伤害+30%、速度−25%" });
  S({ id: "wu_tongbi", name: "通臂拳", element: "阳", scope: "single", phys_rate: 1.20, time_cost: 1.2, cost: { "拳罡": 4 }, desc: "技120%，消耗4拳罡" });
  S({ id: "wu_bengshan", name: "崩山", element: "阴", scope: "single", phys_rate: 1.80, time_cost: 1.8, cost: { "拳罡": 8 }, desc: "技180%，消耗8拳罡" });
  S({ id: "wu_chuanxin", name: "穿心", element: "阴", scope: "single", phys_rate: 0.90, time_cost: 0.9, cost: { "拳罡": 2 }, special: "chuanxin", desc: "消耗2拳罡；附加经脉断裂（受伤+15%，持续到目标下次行动）" });
  S({ id: "wu_baoyuanshouyi", name: "抱元守一", element: "阳", scope: "single", time_cost: 2.0, special: "baoyuanshouyi", desc: "消耗全部拳罡，技50%＋12%×消耗" });

  // 刀客
  S({ id: "dao_modao", name: "磨刀", element: "调和", scope: "single", phys_rate: 0.35, time_cost: 0.5, gain: { "刀芒": 60 }, desc: "技35%，获得60刀芒；为下一次耗刀芒技能叠1层+35%（最多2层，消耗后清零）" });
  S({ id: "dao_kuaidao", name: "快刀", element: "阳", scope: "single", phys_rate: 0.50, time_cost: 0.7, gain: { "刀芒": 30 }, desc: "技50%，获得30刀芒；下一回合未耗刀芒则速度+25%（1回合）" });
  S({ id: "dao_heng", name: "横扫", element: "阴", scope: "group", phys_rate: 0.30, time_cost: 0.7, gain: { "刀芒": 10 }, scope_n: 2, desc: "群体半径2，技30%，获得10刀芒" });
  S({ id: "dao_feng", name: "风卷", element: "调和", scope: "group", phys_rate: 0.25, time_cost: 0.7, gain: { "刀芒": 15 }, scope_n: 2, desc: "群体半径2，技25%，获得15刀芒" });
  S({ id: "dao_duanyue", name: "断岳", element: "阳", scope: "single", phys_rate: 1.60, time_cost: 1.6, cost: { "刀芒": 20 }, desc: "技160%，消耗20刀芒" });
  S({ id: "dao_qianren", name: "千刃", element: "阴", scope: "group", phys_rate: 0.90, time_cost: 0.9, cost: { "刀芒": 25 }, scope_n: 2, desc: "群体半径2，技90%，消耗25刀芒" });
  S({ id: "dao_xianzhen", name: "陷阵", element: "阳", scope: "all", phys_rate: 0.45, time_cost: 0.7, cost: { "刀芒": 15 }, desc: "敌方全体技45%，消耗15刀芒；按已损失生命增伤，封顶+50%" });
  S({ id: "dao_yidao", name: "一刀两断", element: "阴", scope: "group", phys_rate: 2.00, time_cost: 2.0, cost: { "刀芒": 40 }, scope_n: 2, desc: "群体半径2，技200%，消耗40刀芒" });

  // 天师
  S({ id: "tian_daojian", name: "道剑", element: "调和", scope: "single", phys_rate: 0.60, time_cost: 0.7, gain: { "符箓": 5 }, desc: "技60%，获得5符箓" });
  S({ id: "tian_zhangxinlei", name: "掌心雷", element: "阳", scope: "splash", magic_rate: 0.40, time_cost: 0.7, gain: { "符箓": 3 }, scope_n: 1, desc: "法40%，溅射1（相邻75%），获得3符箓" });
  S({ id: "tian_qifu", name: "起符", element: "阴", scope: "splash", magic_rate: 0.45, time_cost: 0.7, gain: { "符箓": 3 }, scope_n: 1, desc: "法45%，溅射1（相邻75%），获得3符箓" });
  S({ id: "tian_yunzhuan", name: "云篆", element: "调和", scope: "group", magic_rate: 0.30, time_cost: 0.7, gain: { "符箓": 3 }, scope_n: 2, desc: "法30%，群体至多5名，获得3符箓" });
  S({ id: "tian_wuleihongding", name: "五雷轰顶", element: "阳", scope: "single", magic_rate: 1.50, time_cost: 1.2, cost: { "符箓": 4 }, desc: "法150%，消耗4符箓" });
  S({ id: "tian_leichi", name: "雷池", element: "阳", scope: "group", magic_rate: 0.80, time_cost: 1.0, cost: { "符箓": 2 }, scope_n: 1, desc: "法80%，群体至多3名，消耗2符箓" });
  S({ id: "tian_tiangang", name: "天罡伏魔", element: "阴", scope: "group", magic_rate: 1.00, time_cost: 0.7, cost: { "符箓": 3 }, scope_n: 2, desc: "法100%，群体至多5名，消耗3符箓" });
  S({ id: "tian_chunyang", name: "纯阳决", element: "阳", scope: "all", magic_rate: 1.20, time_cost: 0.9, cost: { "符箓": 4 }, desc: "法120%，敌方全体，消耗4符箓" });

  // 血御
  S({ id: "xue_yin", name: "血饮", element: "阴", scope: "single", magic_rate: 0.50, time_cost: 0.7, gain: { "血海": 500 }, desc: "法50%，获得500血海" });
  S({ id: "xue_shi", name: "阴蚀", element: "阴", scope: "single", magic_rate: 0.70, time_cost: 0.7, gain: { "血海": 400 }, desc: "法70%，获得400血海" });
  S({ id: "xue_ning", name: "凝血术", element: "调和", scope: "self", time_cost: 0.7, special: "ningxue", desc: "恢复当前血海的20%（不超过血海容量）" });
  S({ id: "xue_zhou", name: "血咒", element: "调和", scope: "group", magic_rate: 0.40, time_cost: 0.7, gain: { "血海": 400 }, scope_n: 1, desc: "法40%，群体至多3名，获得400血海" });
  S({ id: "xue_ren", name: "血刃", element: "阴", scope: "single", magic_rate: 1.30, time_cost: 1.3, cost: { "血海": 800 }, desc: "法130%，消耗800血海" });
  S({ id: "xue_he", name: "血河倒卷", element: "阳", scope: "group", magic_rate: 1.00, time_cost: 0.8, cost: { "血海": 1200 }, scope_n: 2, desc: "法100%，群体至多5名，消耗1200血海" });
  S({ id: "xue_yang", name: "阳血焚身", element: "阳", scope: "single", magic_rate: 1.80, time_cost: 1.8, cost: { "血海": 1500 }, desc: "法180%，消耗1500血海" });
  S({ id: "xue_yuan", name: "血渊", element: "阴", scope: "single", time_cost: 2.0, special: "xueyuan", desc: "消耗当前血海的80%，每20点换1%法伤（上限400%）；超过5000的部分25%转护盾" });

  // 医者
  S({ id: "yi_miao", name: "妙手", element: "调和", scope: "ally", magic_rate: 0.50, time_cost: 0.7, special: "yi_miao", desc: "治疗友方，获得悬壶（生命8%＋灵力25%）" });
  S({ id: "yi_nang", name: "药囊", element: "阴", scope: "ally", magic_rate: 0.10, time_cost: 1.4, special: "yi_nang", desc: "治疗友方，获得20%最大容量＋50%当前悬壶" });
  S({ id: "yi_xuan", name: "悬丝", element: "阳", scope: "ally_group", magic_rate: 0.35, time_cost: 0.7, special: "yi_xuan", scope_n: 1, desc: "治疗全体友方，获得悬壶（生命6%＋灵力20%）" });
  S({ id: "yi_feizhen", name: "飞针", element: "阳", scope: "single", phys_rate: 0.60, time_cost: 0.7, special: "yi_feizhen", desc: "造成伤害的30%转化为悬壶" });
  S({ id: "yi_jin", name: "金针", element: "阴", scope: "single", magic_rate: 1.30, time_cost: 1.3, special: "yi_jin", desc: "造成伤害的30%转化为悬壶" });
  S({ id: "yi_yaoyin", name: "药引", element: "调和", scope: "group", magic_rate: 0.70, time_cost: 0.7, special: "yaowu2", scope_n: 2, desc: "施加2层药雾" });
  S({ id: "yi_changbaicao", name: "尝百草", element: "阳", scope: "all", magic_rate: 0.90, time_cost: 0.9, special: "yaowu3", desc: "施加3层药雾" });
  S({ id: "yi_renxin", name: "仁心", element: "阴", scope: "ally_all", time_cost: 0.7, special: "renxin", desc: "消耗50%当前悬壶，均摊为全队护盾，全队+10%减伤" });

  // 蛊巫
  S({ id: "gu_shixin", name: "蛊:噬心", element: "阴", scope: "single", magic_rate: 0.25, time_cost: 0.7, special: "attach_shixin", desc: "施加1只噬心蛊" });
  S({ id: "gu_fuzu", name: "蛊:缚足", element: "阴", scope: "single", magic_rate: 0.20, time_cost: 0.7, special: "attach_fuzu", desc: "施加1只缚足蛊" });
  S({ id: "gu_shigu", name: "蛊:蚀骨", element: "阴", scope: "single", phys_rate: 0.40, time_cost: 0.7, special: "attach_shigu", desc: "施加1只蚀骨蛊" });
  S({ id: "gu_fuxue", name: "蛊:腐血", element: "阳", scope: "group", magic_rate: 0.20, time_cost: 0.7, special: "attach_fuxue", scope_n: 1, desc: "每个目标施加1只腐血蛊" });
  S({ id: "gu_huiling", name: "蛊:回灵", element: "调和", scope: "ally", time_cost: 0.7, special: "attach_huiling", desc: "施加1只回灵蛊" });
  S({ id: "gu_yangxue", name: "蛊:养血", element: "调和", scope: "ally", time_cost: 0.7, special: "attach_yangxue", desc: "施加1只养血蛊" });
  S({ id: "gu_fusheng", name: "复生蛊", element: "阳", scope: "all", time_cost: 1.0, special: "fusheng", desc: "刷新场上所有蛊虫持续时间至满" });
  S({ id: "gu_gubao", name: "蛊爆", element: "阴", scope: "self", time_cost: 0.7, special: "gubao", desc: "消耗全部蛊虫，每只恢复20%最大生命，溢出均摊队友" });

  // 阵师
  S({ id: "zhen_mihun", name: "迷魂阵", element: "阴", scope: "enemy_all", time_cost: 0.7, cost: { "阵盘": 1 }, special: "array_mihun", desc: "敌方全体速度−10%，我方全体速度+10%，2回合" });
  S({ id: "zhen_juling", name: "聚灵阵", element: "调和", scope: "ally_all", time_cost: 0.7, cost: { "阵盘": 1 }, special: "array_juling", desc: "我方全体灵力+25%，3回合" });
  S({ id: "zhen_shaji", name: "杀机阵", element: "阳", scope: "ally_all", time_cost: 0.7, cost: { "阵盘": 2 }, special: "array_shaji", desc: "我方全体伤害+10%，2回合" });
  S({ id: "zhen_huichun", name: "回春阵", element: "调和", scope: "ally_all", time_cost: 0.7, cost: { "阵盘": 1 }, special: "array_huichun", desc: "回合结束恢复已损失生命的50%，5回合" });
  S({ id: "zhen_bamen", name: "八门齐开", element: "阳", scope: "enemy_all", time_cost: 1.5, special: "bamen", desc: "耗尽所有阵盘（不撤大阵），基础60%+每枚阵盘10%，总倍率最高500%调和法伤" });
  S({ id: "zhen_douzhuan", name: "斗转星移阵", element: "调和", scope: "ally_all", time_cost: 0.7, cost: { "阵盘": 3 }, special: "array_douzhuan", desc: "造成伤害时恢复20%伤害量，1回合" });
  S({ id: "zhen_sancai", name: "三才阵", element: "阴", scope: "ally_all", time_cost: 0.7, cost: { "阵盘": 2 }, special: "array_sancai", desc: "受到伤害均摊给全体，全体减伤10%，1回合" });
  S({ id: "zhen_zhenji", name: "设阵基", element: "阳", scope: "self", time_cost: 1.0, gain: { "阵盘": 2 }, special: "array_zhenji", desc: "获得2阵盘并立起阵基（3回合）：阵基在守时其余大阵不衰减；重复布置额外+3回合，上限12回合" });

  // 谋士
  S({ id: "mou_buju", name: "布局", element: "调和", scope: "single", phys_rate: 0.30, magic_rate: 0.20, time_cost: 0.7, gain: { "计谋": 8 }, special: "buju", desc: "场上每存在攻击意图的敌人时就额外获得2计谋" });
  S({ id: "mou_weiyu", name: "未雨绸缪", element: "阴", scope: "single", time_cost: 0.7, cost: { "计谋": 10 }, special: "plot_weiyu", desc: "布下陷阱3回合：该敌人下次攻击时伤害−50%，触发即消散，未触发则保留至时限自然消散" });
  S({ id: "mou_diaohu", name: "调虎离山", element: "阳", scope: "single", time_cost: 1.0, cost: { "计谋": 20 }, special: "plot_diaohu", desc: "布下陷阱2回合：该敌人下次攻击落空，触发即消散，未触发则保留至时限自然消散" });
  S({ id: "mou_lijian", name: "离间计", element: "阴", scope: "single", time_cost: 1.0, cost: { "计谋": 20 }, special: "plot_lijian", desc: "布下陷阱2回合：该敌人下次攻击改打我方生命最低的另一人，触发即消散，未触发则保留" });
  S({ id: "mou_kongcheng", name: "空城计", element: "阳", scope: "ally_all", time_cost: 1.5, cost: { "计谋": 15 }, special: "plot_kongcheng", desc: "3回合：无护盾的我方成员减伤25%" });
  S({ id: "mou_yihua", name: "移花接木", element: "调和", scope: "ally", time_cost: 1.3, cost: { "计谋": 10 }, special: "plot_yihua", desc: "1回合：该队友受击时伤害转由当前生命最高的队友承受" });
  S({ id: "mou_andu", name: "暗度陈仓", element: "阳", scope: "ally", time_cost: 2.0, cost: { "计谋": 12 }, special: "plot_andu", desc: "该队友下回合轮到行动前若未受攻击，回复已损失生命50%" });
  S({ id: "mou_zhishang", name: "纸上谈兵", element: "阴", scope: "self", time_cost: 0.7, gain: { "计谋": 20 }, special: "zhishang", desc: "立刻获得20计谋；自身下次行动前我方伤害−10%" });

  const PROFESSIONS = {
    "剑仙": { role: "进攻 · 平均 · 混合", resource: "剑气", cap: 1000, hp: 2000, qi: 900, ling: 900, speed: 100,
      mechanic: "剑气达到 500 后，消耗剑气的技能附加「剑过留痕」：60% 灵力调和法伤，持续 2 回合。",
      skills: ["sword_yujian", "sword_feixian", "sword_xuanyin", "sword_jianzhen", "sword_tianjian", "sword_jiankaitianmen", "sword_liangyi", "sword_feijian"], passives: ["jiangu", "jianxin"] },
    "武夫": { role: "进攻 · 对单 · 物理", resource: "拳罡", cap: 20, hp: 2100, qi: 1100, ling: 600, speed: 100,
      mechanic: "每次消耗拳罡获得 1 层「拳意」，增伤 20%，最多 3 层；回合结束仍未耗拳罡则清空。",
      skills: ["wu_beng", "wu_yun", "wu_die", "wu_xu", "wu_tongbi", "wu_bengshan", "wu_chuanxin", "wu_baoyuanshouyi"], passives: ["quankai", "taiji"] },
    "刀客": { role: "进攻 · 对群 · 物理", resource: "刀芒", cap: 100, hp: 2000, qi: 850, ling: 500, speed: 95,
      mechanic: "连续三回合未耗刀芒获得「藏刀」；下次耗刀芒技能返还全部实际消耗。",
      skills: ["dao_modao", "dao_kuaidao", "dao_heng", "dao_feng", "dao_duanyue", "dao_qianren", "dao_xianzhen", "dao_yidao"], passives: ["dakai", "daowu"] },
    "天师": { role: "进攻 · 对群 · 法术", resource: "符箓", cap: 10, hp: 2000, qi: 500, ling: 950, speed: 100,
      mechanic: "每次耗符获得 1 层「符阵」；五层对敌方全体造成 100% 阳法伤后清零。",
      skills: ["tian_daojian", "tian_zhangxinlei", "tian_qifu", "tian_yunzhuan", "tian_wuleihongding", "tian_leichi", "tian_tiangang", "tian_chunyang"], passives: ["wulei", "jinguang"] },
    "血御": { role: "进攻 · 对单 · 法术", resource: "血海", cap: 10000, hp: 2300, qi: 600, ling: 900, speed: 90,
      mechanic: "攻击与技能围绕血海积攒和消耗；化血时血海替代生命，血海归零即阵亡。",
      skills: ["xue_yin", "xue_shi", "xue_ning", "xue_zhou", "xue_ren", "xue_he", "xue_yang", "xue_yuan"], passives: ["huaxue", "feixue"] },
    "医者": { role: "辅助 · 平均 · 法术", resource: "悬壶", cap: 0, hp: 2600, qi: 750, ling: 850, speed: 100,
      mechanic: "常规：回合末悬壶自动灌注受伤队友。济世：获取 +50%，回合末集中治疗生命百分比最低的友方，溢出治疗 100% 转护盾（单次上限 50% 最大生命），剩余悬壶保留。",
      skills: ["yi_miao", "yi_nang", "yi_xuan", "yi_feizhen", "yi_jin", "yi_yaoyin", "yi_changbaicao", "yi_renxin"], passives: ["jishi", "sandu"] },
    "蛊巫": { role: "辅助 · 对单 · 混合", resource: "蛊虫", cap: 8, hp: 2400, qi: 800, ling: 800, speed: 105,
      mechanic: "技能为我方或敌方附蛊，不同蛊持续产生伤害、治疗或控制，蛊爆可统一回收。",
      skills: ["gu_shixin", "gu_fuzu", "gu_shigu", "gu_fuxue", "gu_huiling", "gu_yangxue", "gu_fusheng", "gu_gubao"], passives: ["gongsheng", "wanshi"] },
    "阵师": { role: "辅助 · 平均 · 法术", resource: "阵盘", cap: 8, hp: 2500, qi: 800, ling: 850, speed: 90,
      mechanic: "每回合自生产生阵盘并布置大阵；设阵基期间其余大阵持续时间不减少，重复布置叠加（上限12回合）；同名大阵不叠加。",
      skills: ["zhen_zhenji", "zhen_juling", "zhen_shaji", "zhen_sancai", "zhen_huichun", "zhen_douzhuan", "zhen_mihun", "zhen_bamen"], passives: ["tiandi", "hundun"] },
    "谋士": { role: "辅助 · 平均 · 混合", resource: "计谋", cap: 20, hp: 2500, qi: 800, ling: 800, speed: 105,
      mechanic: "通过布局积攒计谋并布置谋划陷阱，依据敌方行动触发减伤、落空或离间效果。",
      skills: ["mou_buju", "mou_weiyu", "mou_diaohu", "mou_lijian", "mou_kongcheng", "mou_yihua", "mou_andu", "mou_zhishang"], passives: ["guidao", "sunzi"] },
  };

  const PASSIVES = {
    jiangu: { name: "剑骨", desc: "每100剑气+6%减伤（上限60%）；基础速度−25%；返还消耗剑气的25%；战斗开始获得300剑气" },
    jianxin: { name: "剑心通明", desc: "剑气获取+100%；基础速度+25%；溢出剑气上限1000，下一次消耗剑气时每有1点溢出剑气就+0.1%伤害（上限+100%）" },
    quankai: { name: "拳开经脉", desc: "每点拳罡+2%气血（上限40%）；拳罡消耗−50%；消耗拳罡后下一次行动加速25%" },
    taiji: { name: "太极生两仪", desc: "基础减伤10%，每点拳罡+2%减伤（上限40%）；攻击或被攻击时获得4拳罡" },
    dakai: { name: "大开大合", desc: "基础速度−15%；消耗刀芒可额外消耗50%换+50%增伤" },
    daowu: { name: "刀舞", desc: "每次消耗刀芒叠加5%速度（上限50%）；刀芒获取+25%；持续3回合，消耗时刷新" },
    wulei: { name: "五雷正法", desc: "每消耗1点符箓落下一道天雷：25%法伤，溅射1，阳属性" },
    jinguang: { name: "金光咒", desc: "回合结束符箓>5时消耗3：获得25%减伤一回合，被攻击时反伤80%阳属性法伤" },
    huaxue: { name: "化血", desc: "战斗开始生命1:1转化为血海；血海归零即死；友方恢复效率50%" },
    feixue: { name: "沸血", desc: "生命与血海独立；消耗血海的技能额外消耗1000，追加110%阴属性法伤" },
    jishi: { name: "济世", desc: "悬壶获取量+50%；回合末将悬壶投入生命百分比最低的友方（全员满血不治疗）；溢出治疗100%转护盾（单次最多50%最大生命），未用完的悬壶保留" },
    sandu: { name: "是药三分毒", desc: "回合结束时先将悬壶的30%转化为阴属性法伤均摊全体敌人，再用剩余悬壶进行团队治疗" },
    gongsheng: { name: "共生蛊", desc: "战斗开始获得1只共生蛊；最大生命−50%；每只蛊虫+5%灵力、+10%生命" },
    wanshi: { name: "万噬蛊", desc: "敌人被攻击时，其身上每只蛊虫会追加一次20%阴属性法伤但蛊虫持续时间−1" },
    tiandi: { name: "天地为阵基", desc: "阵盘上限+50%（8→12）；每回合开始获得的阵盘数量+100%" },
    hundun: { name: "混沌分化", desc: "场上同时在守4座大阵时（大阵上限8座），我方技能伤害统一按150%克制系数结算" },
    guidao: { name: "诡道也", desc: "敌人踩中谋划时造成100%阴属性法伤并获得 5 计谋；陷阱未触发则继续潜伏" },
    sunzi: { name: "孙子兵法", desc: "敌人每携带一个谋划获得10%易伤；如果布下的谋划在其回合开始时不会被触发则返还50%计谋" },
  };

  const MONSTERS = [
    { key: "huyao", name: "狐妖", element: "阴", role: "脆弱 · 法系干扰", hp: 1650, atk: 290, speed: 112, p: [20, 20, 60] },
    { key: "youhun", name: "幽魂", element: "阴", role: "脆弱 · 法术群攻", hp: 1350, atk: 250, speed: 118, p: [60, 10, 30] },
    { key: "huangpizi", name: "黄皮子", element: "阴", role: "脆弱 · 法系削弱", hp: 1400, atk: 265, speed: 125, p: [30, 10, 60] },
    { key: "mumei", name: "木魅", element: "调和", role: "脆弱 · 法术恢复", hp: 1700, atk: 250, speed: 100, p: [70, 10, 20] },
    { key: "yanshe", name: "炎蛇", element: "阳", role: "敏攻 · 物理爆发", hp: 1900, atk: 360, speed: 118, p: [10, 70, 20] },
    { key: "ligui", name: "厉鬼", element: "阴", role: "敏攻 · 物理爆发", hp: 2100, atk: 345, speed: 100, p: [10, 70, 20] },
    { key: "langyao", name: "狼妖", element: "阳", role: "敏攻 · 物理追击", hp: 2200, atk: 320, speed: 108, p: [10, 50, 40] },
    { key: "yangyao", name: "羊妖", element: "阳", role: "均衡 · 物理", hp: 2300, atk: 305, speed: 92, p: [60, 20, 20] },
    { key: "tianmo", name: "天魔", element: "阳", role: "均衡 · 法术", hp: 2500, atk: 330, speed: 96, p: [10, 70, 20] },
    { key: "bingjiao", name: "冰蛟", element: "阴", role: "重装 · 物理控制", hp: 2900, atk: 330, speed: 104, p: [20, 30, 50] },
    { key: "zhuyao", name: "猪妖", element: "调和", role: "重装 · 物理", hp: 3200, atk: 295, speed: 76, p: [20, 60, 20] },
    { key: "shixiao", name: "石魈", element: "调和", role: "重装 · 物理", hp: 3600, atk: 280, speed: 62, p: [70, 20, 10] },
  ];

  const MONSTERS_BY_KEY = {};
  for (const m of MONSTERS) MONSTERS_BY_KEY[m.key] = m;

  const ENEMY_SKILLS = {
    huyao: [
      { name: "媚音", scope: "single", rate: 0.95, effect: { kind: "weaken", value: 0.10, turns: 2 } },
      { name: "幻影", scope: "group", n: 1, rate: 0.75 },
    ],
    youhun: [
      { name: "阴风", scope: "single", rate: 1.05 },
      { name: "摄魂", scope: "all", rate: 0.50 },
    ],
    huangpizi: [
      { name: "秽气", scope: "group", n: 1, rate: 0.60, effect: { kind: "slow", value: 0.15, turns: 2 } },
      { name: "偷咬", scope: "single", rate: 1.00 },
    ],
    mumei: [
      { name: "缠根", scope: "single", rate: 0.65, effect: { kind: "slow", value: 0.15, turns: 2 } },
      { name: "汲取", scope: "single", rate: 0.70, effect: { kind: "drain", value: 0.60 } },
    ],
    yanshe: [
      { name: "蛇噬", scope: "single", rate: 1.40 },
      { name: "炎爆", scope: "group", n: 1, rate: 0.70 },
    ],
    ligui: [
      { name: "索命", scope: "single", rate: 1.45 },
      { name: "哀嚎", scope: "group", n: 2, rate: 0.60, effect: { kind: "weaken", value: 0.10, turns: 2 } },
    ],
    langyao: [
      { name: "撕咬", scope: "single", rate: 1.30 },
      { name: "群狼扑", scope: "group", n: 2, rate: 0.70 },
    ],
    yangyao: [
      { name: "角撞", scope: "single", rate: 1.15 },
      { name: "冲撞", scope: "group", n: 1, rate: 0.70 },
    ],
    tianmo: [
      { name: "魔爪", scope: "single", rate: 1.30 },
      { name: "魔焰", scope: "all", rate: 0.65 },
    ],
    bingjiao: [
      { name: "冰爪", scope: "single", rate: 1.25, effect: { kind: "slow", value: 0.20, turns: 2 } },
      { name: "霜息", scope: "group", n: 1, rate: 0.80 },
    ],
    zhuyao: [
      { name: "獠牙横扫", scope: "group", n: 2, rate: 0.75 },
      { name: "铁躯撞击", scope: "single", rate: 1.05, effect: { kind: "shield", value: 0.08 } },
    ],
    shixiao: [
      { name: "落石", scope: "single", rate: 1.00 },
      { name: "岩崩", scope: "group", n: 1, rate: 0.80 },
    ],
  };

  const BOSS_GENERIC_SKILLS = [
    { name: "裂空", scope: "single", rate: 1.25 },
    { name: "横扫千军", scope: "group", n: 1, rate: 0.80 },
    { name: "崩天", scope: "all", rate: 0.65 },
  ];

  const BOSSES = {
    "饕餮": { template: "吞噬", hp: 1.10, atk: 1.00 },
    "狻猊": { template: "吞噬", hp: 1.00, atk: 1.00 },
    "螭吻": { template: "吞噬", hp: 1.00, atk: 1.00 },
    "梼杌": { template: "合击", hp: 1.00, atk: 1.00 },
    "蒲牢": { template: "合击", hp: 1.00, atk: 1.00 },
    "混沌": { template: "孤王", hp: 1.05, atk: 0.95 },
    "狴犴": { template: "孤王", hp: 0.90, atk: 1.00, reduce: 0.25 },
    "穷奇": { template: "孤王", hp: 0.90, atk: 1.15 },
    "睚眦": { template: "复仇", hp: 1.00, atk: 1.00 },
  };

  const TEMPLATE_MULT = {
    "合击": { hp: 1.00, atk: 0.95, speed: 1.00, minions: 3 },
    "吞噬": { hp: 1.10, atk: 0.95, speed: 0.95, minions: 3 },
    "孤王": { hp: 1.55, atk: 1.20, speed: 1.05, minions: 0 },
    "复仇": { hp: 1.00, atk: 1.00, speed: 1.00, minions: 3 },
    "普通": { hp: 1.00, atk: 1.00, speed: 1.00, minions: 0 },
  };

  const PERSONALITY = {
    "胆小": { A: 34, D: 30, C: 22, alpha: -0.30, beta: 1.50, gamma: -0.20 },
    "嗜血": { A: 60, D: 14, C: 26, alpha: -0.15, beta: 1.00, gamma: 0.80 },
    "狡诈": { A: 46, D: 24, C: 30, alpha: 0.10, beta: 1.20, gamma: 1.00 },
  };

  const PERSONALITY_DESC = {
    "胆小": "随机选定攻击目标，生命越低越倾向防御",
    "嗜血": "优先攻击累计伤害最高的目标，并倾向蓄力",
    "狡诈": "优先攻击生命比例最低的目标",
  };

  const TEMPLATE_DESC = {
    "普通": "无特殊头目机制",
    "合击": "同场敌人会在其攻击后协击同一目标（60% 系数）",
    "吞噬": "头目被击破时，其余敌人一并溃散",
    "孤王": "独自出战，生命与攻击大幅提高",
    "复仇": "每累计受到自身最大生命 20% 的伤害，插入一次额外行动",
    "最终": "生命降到 50%/20% 时进入下一阶段：转为阳/调和属性，召唤傀儡或引爆傀儡",
  };

  // 蛊虫与陷阱的实际效果（面板展示用，不影响结算）
  const GU_DESC = {
    "噬心蛊": "宿主行动结束时受到蛊巫 15% 灵力的阴属性伤害，持续 5 回合",
    "缚足蛊": "宿主速度 −20%，持续 5 回合",
    "蚀骨蛊": "宿主攻击 −15%，持续 5 回合",
    "腐血蛊": "宿主受到伤害 +10%，持续 5 回合",
    "回灵蛊": "宿主行动结束获得灵力 +6%（2 回合），蛊虫持续 5 回合",
    "养血蛊": "宿主行动结束恢复 8% 最大生命，持续 5 回合",
  };

  const PLOT_DESC = {
    weiyu: "该敌人下次攻击伤害减半，触发即消散；3 回合未触发则自然消散",
    diaohu: "该敌人下次攻击落空，触发即消散；2 回合未触发则自然消散",
    lijian: "该敌人下次攻击改打我方生命最低的另一名角色，触发即消散；2 回合未触发则自然消散",
  };

  const TEMPLATE_WEIGHT = {
    "普通": { atk: 1.00, def: 1.00, chg: 1.00 },
    "合击": { atk: 1.10, def: 1.00, chg: 1.00 },
    "吞噬": { atk: 1.00, def: 1.20, chg: 1.05 },
    "孤王": { atk: 1.00, def: 1.00, chg: 1.20 },
    "复仇": { atk: 1.15, def: 0.85, chg: 1.00 },
  };

  const ITEM_DEFS = {
    artifact: {
      hp: { name: "长生息", values: { 1: 120, 2: 260, 3: 500 }, price: { 1: 3000, 2: 11000, 3: 42000 } },
      qi: { name: "气血宝珠", values: { 1: 30, 2: 65, 3: 125 }, price: { 1: 3000, 2: 11000, 3: 42000 } },
      ling: { name: "灵力法袍", values: { 1: 30, 2: 65, 3: 125 }, price: { 1: 3000, 2: 11000, 3: 42000 } },
    },
    pill: {
      hp: { name: "长春丹", values: { 1: 0.05, 2: 0.10, 3: 0.15 }, waves: { 1: 1, 2: 3, 3: 5 }, price: { 1: 2000, 2: 7000, 3: 26000 } },
      qi: { name: "活血丹", values: { 1: 0.05, 2: 0.10, 3: 0.15 }, waves: { 1: 1, 2: 3, 3: 5 }, price: { 1: 2000, 2: 7000, 3: 26000 } },
      ling: { name: "养灵丹", values: { 1: 0.05, 2: 0.10, 3: 0.15 }, waves: { 1: 1, 2: 3, 3: 5 }, price: { 1: 2000, 2: 7000, 3: 26000 } },
    },
  };

  const AUCTION_TIER = { 1: 1, 2: 2, 3: 3, 4: 3 };
  const STAT_NAME = { hp: "生命值", qi: "气血", ling: "灵力" };

  function get_skill(sid) { return SKILLS[sid]; }
  function profession_skills(prof) { return PROFESSIONS[prof].skills; }

  DT.catalog = {
    SKILLS, PROFESSIONS, PASSIVES, MONSTERS, MONSTERS_BY_KEY, ENEMY_SKILLS,
    BOSS_GENERIC_SKILLS, BOSSES, TEMPLATE_MULT, PERSONALITY, TEMPLATE_WEIGHT,
    PERSONALITY_DESC, TEMPLATE_DESC, GU_DESC, PLOT_DESC,
    ITEM_DEFS, AUCTION_TIER, STAT_NAME, get_skill, profession_skills,
  };
})(window.DT = window.DT || {});
