"""静态配置：职业、技能、被动、妖物、头目、道具。

数值来源 Design/thought.md 第六、七、八章，运行时只读。
"""
from .models import Skill

SKILLS = {}


def S(sid, name, element, scope, phys=0.0, magic=0.0, time=0.7,
      gain=None, cost=None, special="", n=0, desc="", tags=None):
    SKILLS[sid] = Skill(
        id=sid, name=name, element=element, scope=scope,
        phys_rate=phys, magic_rate=magic, time_cost=time,
        gain=gain or {}, cost=cost or {}, special=special,
        scope_n=n, desc=desc, tags=tags or [],
    )
    return sid


# ---------------------------------------------------------------- 剑仙
S("sword_yujian", "御剑", "调和", "single", 0.20, 0.10, 0.7, special="yujian",
  desc="剑气<500：获得200剑气并加速50%；≥500：消耗500，获得2次额外行动")
S("sword_gengjin", "庚金剑诀", "阳", "single", 0.50, 0.80, 1.3, special="gengjin",
  desc="剑气≥100时消耗100，追加80%阳属性法伤")
S("sword_kanshui", "坎水剑诀", "阴", "single", 0.50, 0.80, 1.3, special="kanshui",
  desc="剑气≥100时消耗100，追加80%阴属性法伤")
S("sword_xiaoqian", "小千剑阵", "调和", "splash", 0.0, 0.0, 2.0, special="xiaoqian", n=2,
  desc="消耗最多500剑气，每点提供0.25%技伤与0.25%法伤，溅射2")
S("sword_tianjian", "天剑", "阳", "single", 1.00, 1.00, 2.0, special="tianjian",
  desc="剑气>400时消耗150，追加100%阳属性法伤，该段溅射1")
S("sword_renjian", "人剑合一", "阴", "single", 0.0, 0.0, 2.0, special="renjian",
  desc="消耗全部剑气，技25%+0.1%×剑气、法50%+0.1%×剑气，伤害×(1+0.25×生命百分比)")
S("sword_liangyi", "两仪剑", "调和", "splash", 0.20, 0.20, 0.7, gain={"剑气": 150}, n=1,
  desc="溅射1，获取150剑气")
S("sword_feijian", "飞剑", "阴", "single", 0.0, 0.40, 0.7, gain={"剑气": 200},
  desc="获取200剑气")

# ---------------------------------------------------------------- 武夫
S("wu_beng", "崩拳", "阳", "single", 0.35, 0.0, 0.7, gain={"拳罡": 2})
S("wu_yun", "云手", "调和", "single", 0.60, 0.0, 0.7)
S("wu_die", "叠浪", "阴", "single", 0.75, 0.0, 0.75, desc="三段合并为一次结算")
S("wu_xu", "蓄势", "调和", "self", 0.0, 0.0, 0.7, gain={"拳罡": 3}, special="xushi",
  desc="下一次技能时间系数−0.2")
S("wu_tongbi", "通臂拳", "阳", "single", 1.20, 0.0, 1.2, cost={"拳罡": 5},
  desc="技70%＋50%，消耗5拳罡")
S("wu_bengshan", "崩山劲", "阴", "single", 1.80, 0.0, 1.8, cost={"拳罡": 8},
  desc="技100%＋80%，消耗8拳罡")
S("wu_tougu", "透骨崩", "阴", "single", 0.90, 0.0, 0.9, cost={"拳罡": 6}, special="jingmai",
  desc="附加经脉断裂（受伤+15%，持续到目标下次行动）")
S("wu_baoyuan", "抱元一击", "阳", "single", 0.0, 0.0, 2.0, special="baoyuan",
  desc="消耗全部拳罡，技50%＋12%×消耗")

# ---------------------------------------------------------------- 刀客
S("dao_modao", "磨刀", "调和", "single", 0.35, 0.0, 0.7, gain={"刀芒": 30})
S("dao_kuaidao", "快刀", "阳", "single", 0.50, 0.0, 0.7, gain={"刀芒": 15})
S("dao_heng", "横扫", "阴", "group", 0.30, 0.0, 0.7, gain={"刀芒": 10}, n=2)
S("dao_feng", "风卷", "调和", "group", 0.25, 0.0, 0.7, gain={"刀芒": 15}, n=2)
S("dao_duanyue", "断岳", "阳", "single", 1.60, 0.0, 1.6, cost={"刀芒": 20})
S("dao_qianren", "千刃", "阴", "group", 0.90, 0.0, 0.9, cost={"刀芒": 25}, n=2)
S("dao_liezhen", "裂阵", "阳", "all", 0.45, 0.0, 0.7, cost={"刀芒": 15})
S("dao_yidao", "一刀两断", "阴", "group", 2.00, 0.0, 2.0, cost={"刀芒": 40}, n=2)

# ---------------------------------------------------------------- 天师
S("tian_daojian", "道剑", "调和", "single", 0.60, 0.0, 0.7, gain={"符箓": 3})
S("tian_shenxiao", "神霄雷符", "阳", "group", 0.0, 0.40, 0.7, gain={"符箓": 2}, n=1)
S("tian_xuantan", "玄坛符", "阴", "single", 0.0, 0.45, 0.7, gain={"符箓": 2})
S("tian_yunzhuan", "云篆", "调和", "group", 0.0, 0.30, 0.7, gain={"符箓": 3}, n=2)
S("tian_doutian", "都天大雷", "阳", "single", 0.0, 1.20, 1.2, cost={"符箓": 2})
S("tian_jiutian", "九天雷印", "阳", "group", 0.0, 1.00, 1.0, cost={"符箓": 2}, n=1)
S("tian_tiangang", "天罡伏魔", "阴", "group", 0.0, 0.70, 0.7, cost={"符箓": 3}, n=2)
S("tian_chunyang", "纯阳决", "阳", "all", 0.0, 0.90, 0.9, cost={"符箓": 4})

# ---------------------------------------------------------------- 血御
S("xue_yin", "血饮", "阴", "single", 0.0, 0.50, 0.7, gain={"血海": 500})
S("xue_shi", "阴蚀", "阴", "single", 0.0, 0.60, 0.7, gain={"血海": 450})
S("xue_ning", "凝血术", "调和", "self", 0.0, 0.0, 0.7, special="ningxue",
  desc="恢复当前血海的20%")
S("xue_zhou", "血咒", "调和", "group", 0.0, 0.40, 0.7, gain={"血海": 400}, n=1)
S("xue_ren", "血刃", "阴", "single", 0.0, 1.30, 1.3, cost={"血海": 800})
S("xue_he", "血河倒卷", "阳", "group", 0.0, 0.80, 0.8, cost={"血海": 1200}, n=2)
S("xue_yang", "阳血焚身", "阳", "single", 0.0, 1.80, 1.8, cost={"血海": 1500})
S("xue_yuan", "血渊", "阴", "single", 0.0, 0.0, 2.0, special="xueyuan",
  desc="消耗当前血海的80%，每20点换1%法伤（上限400%）；超过5000的部分25%转护盾")

# ---------------------------------------------------------------- 医者
S("yi_miao", "妙手", "调和", "ally", 0.0, 0.50, 0.7, special="yi_miao",
  desc="治疗友方，获得悬壶（生命8%＋灵力25%）")
S("yi_nang", "药囊", "阴", "ally", 0.0, 0.10, 1.4, special="yi_nang",
  desc="治疗友方，获得20%最大容量＋50%当前悬壶")
S("yi_xuan", "悬丝", "阳", "ally_group", 0.0, 0.35, 0.7, special="yi_xuan", n=1,
  desc="治疗全体友方，获得悬壶（生命6%＋灵力20%）")
S("yi_zhen", "针砭", "阳", "single", 0.60, 0.0, 0.7, special="yi_zhen",
  desc="造成伤害的30%转化为悬壶")
S("yi_jin", "金针", "阴", "single", 0.0, 1.30, 1.3, special="yi_jin",
  desc="造成伤害的30%转化为悬壶")
S("yi_yaoyin", "药引", "调和", "group", 0.0, 0.70, 0.7, special="yaowu2", n=2,
  desc="施加2层药雾")
S("yi_baicao", "百草汤", "阳", "all", 0.0, 0.90, 0.9, special="yaowu3",
  desc="施加3层药雾")
S("yi_renxin", "仁心", "阴", "ally_all", 0.0, 0.0, 0.7, special="renxin",
  desc="消耗50%当前悬壶，均摊为全队护盾，全队+10%减伤")

# ---------------------------------------------------------------- 蛊巫
S("gu_shixin", "噬心", "阴", "single", 0.0, 0.25, 0.7, special="attach_shixin",
  desc="施加1只噬心蛊")
S("gu_fuzu", "缚足", "阴", "single", 0.0, 0.20, 0.7, special="attach_fuzu",
  desc="施加1只缚足蛊")
S("gu_shigu", "蚀骨", "阴", "single", 0.40, 0.0, 0.7, special="attach_shigu",
  desc="施加1只蚀骨蛊")
S("gu_fuxue", "腐血", "阳", "group", 0.0, 0.20, 0.7, special="attach_fuxue", n=1,
  desc="每个目标施加1只腐血蛊")
S("gu_huiling", "回灵", "调和", "ally", 0.0, 0.0, 0.7, special="attach_huiling",
  desc="施加1只回灵蛊")
S("gu_yangxue", "养血", "调和", "ally", 0.0, 0.0, 0.7, special="attach_yangxue",
  desc="施加1只养血蛊")
S("gu_fusheng", "复生蛊", "阳", "all", 0.0, 0.0, 1.0, special="fusheng",
  desc="刷新场上所有蛊虫持续时间至满")
S("gu_gubao", "蛊爆", "阴", "self", 0.0, 0.0, 0.7, special="gubao",
  desc="消耗全部蛊虫，每只恢复20%最大生命，溢出均摊队友")

# ---------------------------------------------------------------- 阵师
S("zhen_buzhen", "布阵", "调和", "single", 0.20, 0.0, 1.3, gain={"阵盘": 4}, special="buzhen",
  desc="唯一的阵盘产出手段，获得4阵盘")
S("zhen_mihun", "迷魂阵", "阴", "enemy_all", 0.0, 0.0, 0.7, cost={"阵盘": 1}, special="array_mihun",
  desc="敌方全体速度−10%，2回合")
S("zhen_juling", "聚灵阵", "调和", "ally_all", 0.0, 0.0, 0.7, cost={"阵盘": 1}, special="array_juling",
  desc="我方全体灵力+25%，3回合")
S("zhen_shaji", "杀机阵", "阳", "ally_all", 0.0, 0.0, 0.7, cost={"阵盘": 1}, special="array_shaji",
  desc="我方全体伤害+10%，2回合")
S("zhen_huichun", "回春阵", "调和", "ally_all", 0.0, 0.0, 0.7, cost={"阵盘": 1}, special="array_huichun",
  desc="回合结束恢复已损失生命的25%，5回合")
S("zhen_bamen", "八门齐开", "阳", "enemy_all", 0.0, 0.0, 2.0, special="bamen",
  desc="消耗场上所有阵法，每座造成20%调和法伤")
S("zhen_douzhuan", "斗转星移阵", "调和", "ally_all", 0.0, 0.0, 0.7, cost={"阵盘": 1}, special="array_douzhuan",
  desc="造成伤害时恢复20%伤害量，1回合")
S("zhen_sancai", "三才阵", "阴", "ally_all", 0.0, 0.0, 0.7, cost={"阵盘": 1}, special="array_sancai",
  desc="受到伤害均摊给全体，全体减伤10%，1回合")
S("zhen_zhenji", "阵基", "阳", "self", 0.0, 0.0, 1.0, cost={"阵盘": 1}, special="array_zhenji",
  desc="其他阵法持续时间+1；每回合获得的阵盘+1")

# ---------------------------------------------------------------- 谋士
S("mou_buju", "布局", "调和", "single", 0.30, 0.20, 0.7, gain={"计谋": 2}, special="buju",
  desc="场上存在攻击意图的敌人时额外获得2计谋")
S("mou_weiyu", "未雨绸缪", "阴", "single", 0.0, 0.0, 0.7, cost={"计谋": 10}, special="plot_weiyu",
  desc="谋划3回合：该敌人攻击时数值−50%")
S("mou_diaohu", "调虎离山", "阳", "single", 0.0, 0.0, 1.0, cost={"计谋": 20}, special="plot_diaohu",
  desc="谋划2回合：该敌人攻击意图被跳过")
S("mou_lijian", "离间计", "阴", "single", 0.0, 0.0, 1.0, cost={"计谋": 20}, special="plot_lijian",
  desc="谋划2回合：该敌人攻击时改打其他敌人")
S("mou_kongcheng", "空城计", "阳", "ally_all", 0.0, 0.0, 2.0, cost={"计谋": 15}, special="plot_kongcheng",
  desc="谋划3回合：无护盾成员获得25%减伤")
S("mou_yihua", "移花接木", "调和", "ally", 0.0, 0.0, 1.3, cost={"计谋": 10}, special="plot_yihua",
  desc="1回合：该队友受到的伤害转移给生命最高的队友")
S("mou_andu", "暗度陈仓", "阳", "ally", 0.0, 0.0, 2.0, cost={"计谋": 12}, special="plot_andu",
  desc="1回合：若该队友未被攻击，恢复已损失生命的50%")
S("mou_zhishang", "纸上谈兵", "阴", "self", 0.0, 0.0, 0.7, gain={"计谋": 20}, special="zhishang",
  desc="立刻获得20计谋；本回合我方伤害−10%")


# ---------------------------------------------------------------- 职业
PROFESSIONS = {
    "剑仙": {
        "role": "进攻 · 平均 · 技法混合", "resource": "剑气", "cap": 1000,
        "hp": 2000, "qi": 900, "ling": 900, "speed": 100,
        "skills": ["sword_yujian", "sword_gengjin", "sword_kanshui", "sword_xiaoqian",
                   "sword_tianjian", "sword_renjian", "sword_liangyi", "sword_feijian"],
        "passives": ["jiangu", "jianxin"],
    },
    "武夫": {
        "role": "进攻 · 对单 · 物理", "resource": "拳罡", "cap": 20,
        "hp": 2100, "qi": 1100, "ling": 600, "speed": 100,
        "skills": ["wu_beng", "wu_yun", "wu_die", "wu_xu",
                   "wu_tongbi", "wu_bengshan", "wu_tougu", "wu_baoyuan"],
        "passives": ["quankai", "taiji"],
    },
    "刀客": {
        "role": "进攻 · 对群 · 物理", "resource": "刀芒", "cap": 100,
        "hp": 2000, "qi": 850, "ling": 500, "speed": 95,
        "skills": ["dao_modao", "dao_kuaidao", "dao_heng", "dao_feng",
                   "dao_duanyue", "dao_qianren", "dao_liezhen", "dao_yidao"],
        "passives": ["dakai", "daowu"],
    },
    "天师": {
        "role": "进攻 · 对群 · 法术", "resource": "符箓", "cap": 10,
        "hp": 2000, "qi": 500, "ling": 950, "speed": 100,
        "skills": ["tian_daojian", "tian_shenxiao", "tian_xuantan", "tian_yunzhuan",
                   "tian_doutian", "tian_jiutian", "tian_tiangang", "tian_chunyang"],
        "passives": ["wulei", "jinguang"],
    },
    "血御": {
        "role": "进攻 · 对单 · 法术", "resource": "血海", "cap": 10000,
        "hp": 2300, "qi": 600, "ling": 900, "speed": 90,
        "skills": ["xue_yin", "xue_shi", "xue_ning", "xue_zhou",
                   "xue_ren", "xue_he", "xue_yang", "xue_yuan"],
        "passives": ["huaxue", "feixue"],
    },
    "医者": {
        "role": "辅助 · 平均 · 法术", "resource": "悬壶", "cap": 0,
        "hp": 2600, "qi": 750, "ling": 850, "speed": 100,
        "skills": ["yi_miao", "yi_nang", "yi_xuan", "yi_zhen",
                   "yi_jin", "yi_yaoyin", "yi_baicao", "yi_renxin"],
        "passives": ["jishi", "sandu"],
    },
    "蛊巫": {
        "role": "辅助 · 对单 · 技法混合", "resource": "蛊虫", "cap": 8,
        "hp": 2400, "qi": 800, "ling": 800, "speed": 105,
        "skills": ["gu_shixin", "gu_fuzu", "gu_shigu", "gu_fuxue",
                   "gu_huiling", "gu_yangxue", "gu_fusheng", "gu_gubao"],
        "passives": ["gongsheng", "wanshi"],
    },
    "阵师": {
        "role": "辅助 · 平均 · 法术", "resource": "阵盘", "cap": 8,
        "hp": 2500, "qi": 800, "ling": 850, "speed": 90,
        "skills": ["zhen_mihun", "zhen_juling", "zhen_shaji", "zhen_huichun",
                   "zhen_bamen", "zhen_douzhuan", "zhen_sancai", "zhen_zhenji"],
        "passives": ["tiandi", "hundun"],
    },
    "谋士": {
        "role": "辅助 · 平均 · 技法混合", "resource": "计谋", "cap": 20,
        "hp": 2500, "qi": 800, "ling": 800, "speed": 105,
        "skills": ["mou_buju", "mou_weiyu", "mou_diaohu", "mou_lijian",
                   "mou_kongcheng", "mou_yihua", "mou_andu", "mou_zhishang"],
        "passives": ["guidao", "sunzi"],
    },
}

PASSIVES = {
    "jiangu": {"name": "剑骨", "desc": "每100剑气+6%减伤（上限60%）；基础速度−25%；消耗返还25%剑气；战斗开始获得300剑气"},
    "jianxin": {"name": "剑心通明", "desc": "剑气获取+100%；基础速度+25%；溢出剑气上限1000，每点使下一次消耗剑气的攻击+0.1%（上限+100%）"},
    "quankai": {"name": "拳开经脉", "desc": "每点拳罡+2%气血（上限40%）；拳罡消耗−50%；消耗拳罡后下一次行动加速25%"},
    "taiji": {"name": "太极拳", "desc": "基础减伤10%，每点拳罡+2%减伤（上限40%）；攻击与被攻击每段+1拳罡"},
    "dakai": {"name": "大开大合", "desc": "基础速度−15%；消耗刀芒可额外消耗50%换+50%增伤"},
    "daowu": {"name": "刀舞", "desc": "每次消耗刀芒叠加5%速度（上限50%）；刀芒获取+25%；持续3回合，消耗时刷新"},
    "wulei": {"name": "五雷正法", "desc": "每消耗1点符箓落下一道天雷：25%法伤，溅射1，阳属性"},
    "jinguang": {"name": "金光咒", "desc": "回合结束符箓>5时消耗3：获得25%减伤一回合，被攻击时反伤80%阳属性法伤"},
    "huaxue": {"name": "化血", "desc": "战斗开始生命1:1转化为血海；血海归零即死；友方恢复效率50%"},
    "feixue": {"name": "沸血", "desc": "生命与血海独立；消耗血海的技能额外消耗1000，追加110%阴属性法伤"},
    "jishi": {"name": "济世", "desc": "悬壶获取量+25%"},
    "sandu": {"name": "是药三分毒", "desc": "回合结束剩余悬壶×40%转化为阴属性法伤，均摊给全体敌人（单次最多容量的40%）"},
    "gongsheng": {"name": "共生蛊", "desc": "战斗开始获得1只共生蛊；最大生命−50%；每只蛊虫+5%灵力、+10%生命"},
    "wanshi": {"name": "万噬蛊", "desc": "敌人被攻击时，其身上每只蛊虫追加一次20%阴属性法伤并−1持续时间"},
    "tiandi": {"name": "天地为阵基", "desc": "阵盘上限+50%（8→12）；所有大阵持续时间+3回合"},
    "hundun": {"name": "混沌分化", "desc": "场上阵法超过6座时，我方技能伤害统一按150%克制系数结算"},
    "guidao": {"name": "诡道也", "desc": "敌人触发谋划时造成100%阴属性法伤，移除谋划并获得5计谋"},
    "sunzi": {"name": "孙子兵法", "desc": "敌人每携带一个谋划获得10%易伤；施加谋划时若本回合不会触发，返还50%计谋"},
}

# ---------------------------------------------------------------- 妖物（第 1 波基准值）
MONSTERS = [
    {"key": "huyao", "name": "狐妖", "element": "阴", "role": "脆弱 · 法系干扰",
     "hp": 1650, "atk": 290, "speed": 112, "p": (20, 20, 60)},
    {"key": "youhun", "name": "幽魂", "element": "阴", "role": "脆弱 · 法术群攻",
     "hp": 1350, "atk": 250, "speed": 118, "p": (60, 10, 30)},
    {"key": "huangpizi", "name": "黄皮子", "element": "阴", "role": "脆弱 · 法系削弱",
     "hp": 1400, "atk": 265, "speed": 125, "p": (30, 10, 60)},
    {"key": "mumei", "name": "木魅", "element": "调和", "role": "脆弱 · 法术恢复",
     "hp": 1700, "atk": 250, "speed": 100, "p": (70, 10, 20)},
    {"key": "yanshe", "name": "炎蛇", "element": "阳", "role": "敏攻 · 物理爆发",
     "hp": 1900, "atk": 360, "speed": 118, "p": (10, 70, 20)},
    {"key": "ligui", "name": "厉鬼", "element": "阴", "role": "敏攻 · 物理爆发",
     "hp": 2100, "atk": 345, "speed": 100, "p": (10, 70, 20)},
    {"key": "langyao", "name": "狼妖", "element": "阳", "role": "敏攻 · 物理追击",
     "hp": 2200, "atk": 320, "speed": 108, "p": (10, 50, 40)},
    {"key": "yangyao", "name": "羊妖", "element": "阳", "role": "均衡 · 物理",
     "hp": 2300, "atk": 305, "speed": 92, "p": (60, 20, 20)},
    {"key": "tianmo", "name": "天魔", "element": "阳", "role": "均衡 · 法术",
     "hp": 2500, "atk": 330, "speed": 96, "p": (10, 70, 20)},
    {"key": "bingjiao", "name": "冰蛟", "element": "阴", "role": "重装 · 物理控制",
     "hp": 2900, "atk": 330, "speed": 104, "p": (20, 30, 50)},
    {"key": "zhuyao", "name": "猪妖", "element": "调和", "role": "重装 · 物理",
     "hp": 3200, "atk": 295, "speed": 76, "p": (20, 60, 20)},
    {"key": "shixiao", "name": "石魈", "element": "调和", "role": "重装 · 物理",
     "hp": 3600, "atk": 280, "speed": 62, "p": (70, 20, 10)},
]

MONSTERS_BY_KEY = {m["key"]: m for m in MONSTERS}

# 敌方技能：不区分技伤／法伤，统一 攻击 × 倍率
ENEMY_SKILLS = {
    "huyao": [
        {"name": "媚音", "scope": "single", "rate": 0.95, "effect": {"kind": "weaken", "value": 0.10, "turns": 2}},
        {"name": "幻狐影", "scope": "group", "n": 1, "rate": 0.75},
    ],
    "youhun": [
        {"name": "阴风", "scope": "single", "rate": 1.05},
        {"name": "摄魂", "scope": "all", "rate": 0.50},
    ],
    "huangpizi": [
        {"name": "秽气", "scope": "group", "n": 1, "rate": 0.60, "effect": {"kind": "slow", "value": 0.15, "turns": 2}},
        {"name": "偷咬", "scope": "single", "rate": 1.00},
    ],
    "mumei": [
        {"name": "缠根", "scope": "single", "rate": 0.65, "effect": {"kind": "slow", "value": 0.15, "turns": 2}},
        {"name": "汲取", "scope": "single", "rate": 0.70, "effect": {"kind": "drain", "value": 0.60}},
    ],
    "yanshe": [
        {"name": "蛇噬", "scope": "single", "rate": 1.40},
        {"name": "炎爆", "scope": "group", "n": 1, "rate": 0.70},
    ],
    "ligui": [
        {"name": "索命", "scope": "single", "rate": 1.45},
        {"name": "哀嚎", "scope": "group", "n": 2, "rate": 0.60, "effect": {"kind": "weaken", "value": 0.10, "turns": 2}},
    ],
    "langyao": [
        {"name": "撕咬", "scope": "single", "rate": 1.30},
        {"name": "群狼扑", "scope": "group", "n": 2, "rate": 0.70},
    ],
    "yangyao": [
        {"name": "角撞", "scope": "single", "rate": 1.15},
        {"name": "冲撞", "scope": "group", "n": 1, "rate": 0.70},
    ],
    "tianmo": [
        {"name": "天魔爪", "scope": "single", "rate": 1.30},
        {"name": "魔焰滔天", "scope": "all", "rate": 0.65},
    ],
    "bingjiao": [
        {"name": "冰爪", "scope": "single", "rate": 1.25, "effect": {"kind": "slow", "value": 0.20, "turns": 2}},
        {"name": "寒霜吐息", "scope": "group", "n": 1, "rate": 0.80},
    ],
    "zhuyao": [
        {"name": "獠牙横扫", "scope": "group", "n": 2, "rate": 0.75},
        {"name": "铁躯撞击", "scope": "single", "rate": 1.05, "effect": {"kind": "shield", "value": 0.08}},
    ],
    "shixiao": [
        {"name": "落石", "scope": "single", "rate": 1.00},
        {"name": "岩崩", "scope": "group", "n": 1, "rate": 0.80},
    ],
}

BOSS_GENERIC_SKILLS = [
    {"name": "裂空", "scope": "single", "rate": 1.25},
    {"name": "横扫千军", "scope": "group", "n": 1, "rate": 0.80},
    {"name": "崩天", "scope": "all", "rate": 0.65},
]

# ---------------------------------------------------------------- 头目（8.10）
BOSSES = {
    "饕餮": {"template": "吞噬", "hp": 1.10, "atk": 1.00},
    "狻猊": {"template": "吞噬", "hp": 1.00, "atk": 1.00},
    "螭吻": {"template": "吞噬", "hp": 1.00, "atk": 1.00},
    "梼杌": {"template": "合击", "hp": 1.00, "atk": 1.00},
    "蒲牢": {"template": "合击", "hp": 1.00, "atk": 1.00},
    "混沌": {"template": "孤王", "hp": 1.05, "atk": 0.95},
    "狴犴": {"template": "孤王", "hp": 0.90, "atk": 1.00, "reduce": 0.25},
    "穷奇": {"template": "孤王", "hp": 0.90, "atk": 1.15},
    "睚眦": {"template": "复仇", "hp": 1.00, "atk": 1.00},
}

TEMPLATE_MULT = {
    "合击": {"hp": 1.00, "atk": 0.95, "speed": 1.00, "minions": 3},
    "吞噬": {"hp": 1.10, "atk": 0.95, "speed": 0.95, "minions": 3},
    "孤王": {"hp": 1.55, "atk": 1.20, "speed": 1.05, "minions": 0},
    "复仇": {"hp": 1.00, "atk": 1.00, "speed": 1.00, "minions": 3},
    "普通": {"hp": 1.00, "atk": 1.00, "speed": 1.00, "minions": 0},
}

PERSONALITY = {
    "胆小": {"A": 34, "D": 30, "C": 22, "alpha": -0.30, "beta": 1.50, "gamma": -0.20},
    "嗜血": {"A": 60, "D": 14, "C": 26, "alpha": -0.15, "beta": 1.00, "gamma": 0.80},
    "狡诈": {"A": 46, "D": 24, "C": 30, "alpha": 0.10, "beta": 1.20, "gamma": 1.00},
}

TEMPLATE_WEIGHT = {
    "普通": {"atk": 1.00, "def": 1.00, "chg": 1.00},
    "合击": {"atk": 1.10, "def": 1.00, "chg": 1.00},
    "吞噬": {"atk": 1.00, "def": 1.20, "chg": 1.05},
    "孤王": {"atk": 1.00, "def": 1.00, "chg": 1.20},
    "复仇": {"atk": 1.15, "def": 0.85, "chg": 1.00},
}

# ---------------------------------------------------------------- 道具（8.5）
ITEM_DEFS = {
    "artifact": {
        "hp": {"name": "乙木长生息", "values": {1: 120, 2: 260, 3: 500}, "price": {1: 3000, 2: 11000, 3: 42000}},
        "qi": {"name": "气血宝珠", "values": {1: 30, 2: 65, 3: 125}, "price": {1: 3000, 2: 11000, 3: 42000}},
        "ling": {"name": "灵力法袍", "values": {1: 30, 2: 65, 3: 125}, "price": {1: 3000, 2: 11000, 3: 42000}},
    },
    "pill": {
        "hp": {"name": "长春丹", "values": {1: 0.05, 2: 0.10, 3: 0.15},
               "waves": {1: 1, 2: 3, 3: 5}, "price": {1: 2000, 2: 7000, 3: 26000}},
        "qi": {"name": "活血丹", "values": {1: 0.05, 2: 0.10, 3: 0.15},
               "waves": {1: 1, 2: 3, 3: 5}, "price": {1: 2000, 2: 7000, 3: 26000}},
        "ling": {"name": "养灵丹", "values": {1: 0.05, 2: 0.10, 3: 0.15},
                 "waves": {1: 1, 2: 3, 3: 5}, "price": {1: 2000, 2: 7000, 3: 26000}},
    },
}

AUCTION_TIER = {1: 1, 2: 2, 3: 3, 4: 3}

STAT_NAME = {"hp": "生命值", "qi": "气血", "ling": "灵力"}


def get_skill(sid):
    return SKILLS[sid]


def profession_skills(prof):
    return PROFESSIONS[prof]["skills"]
