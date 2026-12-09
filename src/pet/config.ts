export type PetRoute = 'bighead' | 'scene';

export type ToolMode = 'squish' | 'punch' | 'hammer' | 'tomato' | 'fire' | 'heal';

export type SceneActivity = 'coding' | 'gaming' | 'sleeping' | 'hydrate' | 'lifted' | 'dodge';

export type BigHeadIdleAction = 'watch' | 'hum' | 'sleepy' | 'smug' | 'whistle';

export const defaultFaces = {
  base: { src: '/faces/base.webp', mood: '淡定盯梢' },
  l_left: { src: '/faces/l_left.webp', mood: '左瞄右看' },
  l_right: { src: '/faces/l_right.webp', mood: '盯上你了' },
  x_cross: { src: '/faces/x_cross.webp', mood: '斗鸡眼' },
  x_sleepy: { src: '/faces/x_sleepy.webp', mood: '犯困打盹' },
  x_tongue: { src: '/faces/x_tongue.webp', mood: '做鬼脸' },
  x_shock: { src: '/faces/x_shock.webp', mood: '吓我一跳！' },
  x_whistle: { src: '/faces/x_whistle.webp', mood: '哼着小曲' },
  x_smug: { src: '/faces/x_smug.webp', mood: '有点得意' },
  x_dizzy: { src: '/faces/x_dizzy.webp', mood: '眼冒金星' },
  g_grimace: { src: '/faces/g_grimace.webp', mood: '要变形啦' },
  g_ouch: { src: '/faces/g_ouch.webp', mood: '哎哟好痛！' },
  g_squish: { src: '/faces/g_squish.webp', mood: '脸被捏扁了' },
} as const;

export type FaceKey = keyof typeof defaultFaces;

export const defaultSceneSprites: Record<SceneActivity, string> = {
  coding: '/scenes/act_coding.webp',
  gaming: '/scenes/act_gaming.webp',
  sleeping: '/scenes/act_sleeping.webp',
  hydrate: '/scenes/act_hydrate.webp',
  lifted: '/scenes/act_lifted.webp',
  dodge: '/scenes/act_dodge.webp',
};

/** Optional high-FPS native Animated WebP overrides (e.g. from native 24fps video-to-webp). */
export const animatedSceneSprites: Partial<Record<SceneActivity, string>> = {};

export const releaseFaces: FaceKey[] = ['x_tongue', 'x_whistle', 'x_smug', 'x_cross'];

export const rig = {
  disc: { x: 0.5, y: 0.58, r: 0.42 },
  nose: { x: 0.5, y: 0.49, r: 0.048 },
  eyes: [
    { x: 0.41, y: 0.435 },
    { x: 0.59, y: 0.435 },
  ],
  cheeks: [
    { x: 0.365, y: 0.515 },
    { x: 0.635, y: 0.515 },
  ],
  face: { x: 0.5, y: 0.495, rx: 0.195, ry: 0.22 },
  hairLine: 0.25,
  sides: 0.2,
};

export const toolMeta: Record<
  ToolMode,
  { label: string; emoji: string; hint: string; accent: string }
> = {
  squish: { label: '捏脸', emoji: '🤏', hint: '按住任意位置拉扯回弹', accent: '#60a5fa' },
  punch: { label: '捶脸', emoji: '🥊', hint: '点击重拳出击', accent: '#f97316' },
  hammer: { label: '充气锤', emoji: '🔨', hint: '一锤把头压扁再弹起', accent: '#eab308' },
  tomato: { label: '砸番茄', emoji: '🍅', hint: '番茄糊脸，汁水会往下流', accent: '#ef4444' },
  fire: { label: '火烤', emoji: '🔥', hint: '按住持续喷火烤脸', accent: '#f97316' },
  heal: { label: '洗脸回血', emoji: '🧊', hint: '降温冲番茄一键回血', accent: '#38bdf8' },
};

export const sceneMeta: Record<
  SceneActivity,
  { label: string; emoji: string; lines: string[] }
> = {
  coding: {
    label: '敲代码',
    emoji: '💻',
    lines: [
      '陪你一起敲！肩颈别绷太紧，稍微松一松呀~',
      '难啃的活咱们一点点拆，你肯定搞得定！',
      '盯屏幕好久啦，眨眨眼看看远处休息 5 秒吧~',
      '别焦虑，能推进一点就是胜利，我一直在旁边陪你！',
    ],
  },
  gaming: {
    label: '打游戏',
    emoji: '🎮',
    lines: [
      '劳逸结合才能走得更远！先放松两分钟再接着干~',
      '这波稳了！看我操作，帮你把烦恼都打飞！',
      '别碰我差点五杀哈哈！累了就一起摸会儿鱼吧~',
      '丝血反杀！！今天的好运分你一半！',
    ],
  },
  sleeping: {
    label: '睡着了',
    emoji: '😴',
    lines: [
      'Zzz… 要是困了，趴着眯一会儿也没关系的…',
      '呼噜… 梦里没有 DDL，只有睡到自然醒…',
      '电量 1%… 你也别熬太晚，早点休息呀…',
    ],
  },
  hydrate: {
    label: '喝水提醒',
    emoji: '🚰',
    lines: [
      '咕咚咕咚~ 盯屏幕好久啦，顺手喝口温水润润喉吧！',
      '吨吨吨时间到！顺便转转脖子、放松一下肩膀~',
      '喝口水充充电，照顾好自己比什么都重要哦！',
    ],
  },
  lifted: {
    label: '被提溜',
    emoji: '✋',
    lines: [
      '哎呀被拎起来啦！你要把我放哪边陪你呀~',
      '放我下来嘛晕高！不过放哪儿我都乖乖陪着你~',
      '领子要扯歪啦！是不是嫌我挡着你看屏幕啦？',
      '呼咻——高空飞行中！给我挑个视野好的角落哦~',
      '拎着我逛桌面呢？放稳了我继续给你加油打气！',
    ],
  },
  dodge: {
    label: '闪身步',
    emoji: '⚡',
    lines: [
      '闪身步~ 嘻嘻！',
      '闪身步！戳不到我略略略~',
      '嘻嘻，闪身步！溜得快刹得住！',
      '闪身步！手速太慢啦~',
      '又是闪身步，气不气嘻嘻！',
    ],
  },
};

export const speechLines = {
  punch: ['哎哟！别打脸！', '我错了哥！轻点！', '暴击 -999！', '眼镜要飞出去啦！'],
  hammer: ['咚叽！脑袋扁了啦！', '变矮 5 厘米了喂！', '满眼小星星…', '100 吨充气锤太狠了！'],
  tomato: ['噗叽！糊了一脸番茄酱！', '看不见路了喂！！', '快帮我拿纸擦擦！', '这番茄还挺新鲜…'],
  fire: ['好烫好烫！！要熟了！', '滋啦——三分熟了！', '别烤了要糊啦！', '救命着火啦！！'],
  heal: ['呼——洗干净凉快多了！', '满血复活！', '谢谢老板冰敷~', '又是一条好汉！'],
  squishTap: ['别戳啦好痒！', '干嘛戳我！', '再戳我就要哼歌了哦'],
  hum: ['啦啦啦~ 摸鱼真快乐~', '哼哼~ 今天也要加油~', '嘟嘟噜~'],
  wakeFromSleep: ['谁揪我！！吓死我了！', '啊！！我没睡着我在思考！', '鼻涕泡都吓破了！'],
};

export const equipLines: Record<ToolMode, string> = {
  squish: '捏脸模式就绪，轻点捏哈~',
  punch: '喂！！你戴拳击手套干嘛？！',
  hammer: '等等！！把 100 吨充气锤放下！！',
  tomato: '别拿烂番茄对着我！！',
  fire: '救命！有话好好说别点火啊！！',
  heal: '呼… 还好是冰袋和毛巾！',
};

export const faceSpeechLines: Record<FaceKey, string[]> = {
  base: [
    '乖乖坐在这里陪着你，忙完这一段记得喝口水呀~',
    '不管今天顺不顺利，你已经很努力啦，慢慢来没关系~',
    '坐久了记得把肩膀放下来，深呼吸一口气哦！',
    '随时待命！心情烦躁的话就随便捏捏我的脸解压~',
  ],
  l_left: [
    '嗯？鼠标移去左边啦，正在认真看什么呢~',
    '偷偷瞄一眼你在干嘛，累了记得歇两分钟哦👀',
    '眼神跟着你走！不管多忙都要照顾好自己~',
    '盯——看到你这么认真，我都想给你鼓掌了！',
  ],
  l_right: [
    '嘿，右边有什么重要的事呀？我陪你一起看~',
    '我眼睛跟着你的光标跑呢，别忘了眨眨眼护眼哦👀',
    '认真干活的样子超靠谱！加油，离收工又近一步啦~',
    '鼠标别晃太快，我眼珠都要转晕啦哈哈~',
  ],
  x_cross: [
    '离我鼻子太近啦！变斗鸡眼逗你笑一下~',
    '斗鸡眼盯梢模式启动👀 看到你笑我就开心啦！',
    '哈哈哈眼睛对不齐啦，压力是不是小了一点？',
    '别凑鼻子前面，要变成斗鸡眼啦~',
  ],
  x_sleepy: [
    '眼皮有点打架啦… 你要是也累了，眯五分钟好不好？',
    '电量只剩 5% 了，记得看看远处让眼睛歇一歇呀…',
    '哈欠——精力不够时别硬撑，起来接杯水走两步吧~',
    '困困脑袋运转不动啦… 晚上一定早点睡觉哦！',
  ],
  x_tongue: [
    '略略略~ 把不开心的事都吐出去！',
    '做个鬼脸逗你笑一下，今天也要好心情😝',
    '吐个舌头，坏情绪通通退散~',
    '嘿嘿，鬼脸攻击！有没有觉得轻松一点？',
  ],
  x_shock: [
    '哇！！吓我一跳！是不是突然想起什么灵感啦？',
    '突然戳我干嘛呀！好吧，陪你聊两秒放松一下~',
    '魂都快被你吓飞啦！手劲这么大，今天一定元气满满！',
    '哎呀妈呀！戳我一下，烦恼减一分！',
  ],
  x_whistle: [
    '嘟嘟噜~ 放轻松，天大的事慢慢来都能解决~',
    '哼哼小曲，给忙碌的工位加点好心情~',
    '吹个口哨，假装一切都很轻松，心态稳住就赢一半！',
    '啦啦啦~ 累了就听首歌，我在桌面陪着你~',
  ],
  x_smug: [
    '哼哼，这点小困难肯定难不倒屏幕前这么厉害的你！',
    '稳稳拿捏！你比自己想象中还要优秀哦~',
    '看我这自信的小眼神😏 今天一定顺顺利利！',
    '嘴角已经压不住啦，好事正在来的路上~',
  ],
  x_dizzy: [
    '晕乎乎的… 满眼都是小星星，看来你今天压力不小呀~',
    '天旋地转啦，发泄舒服了就深呼吸一口气吧！',
    '脑瓜子嗡嗡的，不过能帮你解压我就超值啦~',
    '转圈圈了😵 休息两秒，咱们一起满血复活！',
  ],
  g_grimace: [
    '别扯啦要变形了！不过能让你开心的话随便扯~',
    '脸皮快被你拉成拉面了！把压力全都拽出来吧！',
    '轻点轻点要回不去啦哈哈，是不是解压多了？',
    '呜呜呜五官移位啦，不开心统统揉碎掉！',
  ],
  g_ouch: [
    '哎哟！别揪我头发，会秃的！你也别熬夜掉头发哦！',
    '耳朵要被扯长啦！好吧好吧，让你捏个够~',
    '发型乱了！赔我发胶哈哈，心情变好了吗？',
    '呜啊！那儿不能揪！要温柔一点嘛~',
  ],
  g_squish: [
    '脸颊随便你捏！只要能帮你把坏情绪捏走就好啦~',
    '被捏扁成小汤圆啦！手感软乎乎的吧，不开心就多捏两下！',
    '再捏要脸红了！记住累的时候我一直都在这儿陪你~',
    '我的苹果肌要被你盘包浆了哈哈，压力清零！',
  ],
};

export function pickRandom<T>(arr: readonly T[], exclude?: T | null): T {
  if (arr.length <= 1) return arr[0];
  const pool = exclude != null ? arr.filter((item) => item !== exclude) : arr;
  const list = pool.length ? pool : arr;
  return list[Math.floor(Math.random() * list.length)];
}
