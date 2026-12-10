export type PersonaId =
  | 'work'
  | 'toxic'
  | 'study'
  | 'chatter'
  | 'lover'
  | 'hype'
  | 'quiet';

export type SpeechFreqId = '1m' | '5m' | '15m' | '60m' | 'manual';

export const speechFreqMeta: Record<SpeechFreqId, { label: string; short: string; ms: number }> = {
  '1m': { label: '活跃 (1分钟)', short: '1分钟', ms: 60_000 },
  '5m': { label: '舒缓 (5分钟)', short: '5分钟', ms: 300_000 },
  '15m': { label: '偶尔 (15分钟)', short: '15分钟', ms: 900_000 },
  '60m': { label: '极简 (1小时)', short: '1小时', ms: 3_600_000 },
  manual: { label: '仅互动说话', short: '仅互动', ms: 0 },
};

export type AuthorPetConfig = {
  packId?: string;
  petName: string;
  ownerName: string;
  version: string;
  defaultPersona: PersonaId;
  welcomeMessage: string;
  authorSignature: string;
  authorName: string;
  authorHomepage: string;
  authorBio: string;
  feedbackFormUrl: string;
  requireActivation: boolean;
  updateCheckUrl: string;
  customLines: string[];
};

export const defaultAuthorConfig: AuthorPetConfig = {
  packId: 'default',
  petName: '捏捏宠 MoPet',
  ownerName: '你',
  version: '0.1.11',
  defaultPersona: 'work',
  welcomeMessage: '嗨！今天也在工位陪你，累了就捏捏我的脸~',
  authorSignature: '定制自 · 小红书 @Ethan桌宠工坊',
  authorName: 'Ethan',
  authorHomepage: 'https://yinqijun.com',
  authorBio:
    '很高兴这个小桌宠能陪在你屏幕的一角，帮你在忙碌间隙顺手解解压。\n如果你觉得它还不错，或者脑海里蹦出了更好玩的点子，非常欢迎随时联系我一起折腾——希望我们都能保持热爱、无限进步，一起共同拥抱 AGI，做出更多有意思的作品！\n如果你对我感兴趣，也可以点下面逛逛我的个人主页，里面还有我做的其他好玩项目和开源工具~',
  feedbackFormUrl: 'https://my.feishu.cn/share/base/shrcnOwpUFzG3vj7Tk6HNZgesbI',
  requireActivation: false,
  updateCheckUrl: '',
  customLines: [],
};

export const personaMeta: Record<
  PersonaId,
  {
    emoji: string;
    label: string;
    desc: string;
    intervalMs: number;
    ambientEffect?: 'hearts' | 'sparkles' | 'bolt' | 'none';
    lines: string[];
  }
> = {
  work: {
    emoji: '💼',
    label: '职场打气',
    desc: '温柔鼓励、护腰喝水、按时下班',
    intervalMs: 45000,
    ambientEffect: 'sparkles',
    lines: [
      '这页做完就站起来伸个懒腰吧！',
      '你已经比昨天多推进了一大步，超稳的！',
      '记得挺直背、喝口水，身体比需求重要~',
      '深呼吸，一件一件拆开做，完全搞得定！',
      '卡壳了就捏我两下换换脑子，灵感马上来！',
      '今天也要高效干完，准点下班不内耗！',
    ],
  },
  toxic: {
    emoji: '🔥',
    label: '毒舌催更',
    desc: '治拖延症、专怼摸鱼、DDL 鞭策',
    intervalMs: 40000,
    ambientEffect: 'bolt',
    lines: [
      '又切出去刷手机了是吧？我都看见了！',
      'DDL 已经在门口敲门了，你还在发呆？',
      '别光盯着屏幕假装思考，快敲两行啊！',
      '摸鱼一时爽，晚上加班火葬场哦~',
      '再拖 5 分钟今天又得熬夜了，快动起来！',
      '手别停！写完这一段再奖励自己捏我！',
    ],
  },
  study: {
    emoji: '📚',
    label: '考研考公',
    desc: '专注打卡、防走神、上岸监督',
    intervalMs: 45000,
    ambientEffect: 'sparkles',
    lines: [
      '把手机扣过去！专注吃透这一道题！',
      '别人刷短视频的时候，你正在悄悄拉分！',
      '每多背一个知识点，离上岸就近一步！',
      '来开个 45 分钟番茄钟，我陪你一起熬！',
      '错题不可怕，现在搞懂考场就不丢分！',
      '稳住心态，今年一定一战成硕 / 成功上岸！',
    ],
  },
  chatter: {
    emoji: '🗣️',
    label: '话痨摸鱼',
    desc: '按真实时间碎碎念，催干饭催下班',
    intervalMs: 22000,
    ambientEffect: 'none',
    lines: [
      '喂喂喂，你在看啥呢，带我一起看看嘛~',
      '突然想吃炸鸡配冰可乐了，你呢？',
      '我刚刚好像打了个盹，嘘，别告诉老板！',
      '好无聊呀，你戳我一下或者拿充气锤敲我嘛！',
      '讲个冷笑话：为什么程序员分不清万圣节和圣诞节？',
      '感觉我的眼睛跟着你的鼠标转得快晕了~',
    ],
  },
  lover: {
    emoji: '💘',
    label: '表白撒娇',
    desc: '甜言蜜语 + 脸红飘爱心，送对象神器',
    intervalMs: 36000,
    ambientEffect: 'hearts',
    lines: [
      '偷偷看你认真工作的样子，怎么这么好看呀~',
      '累了就靠过来捏捏我的脸，不许委屈自己！',
      '今天也很喜欢你，比昨天还要多一点点❤️',
      '不管多忙都要记得按时吃饭，我会心疼的！',
      '向你发射一堆小爱心，快接住！！',
      '世界这么大，能天天待在你桌面上真好呀~',
    ],
  },
  hype: {
    emoji: '🤩',
    label: '花痴夸夸',
    desc: '顶级彩虹屁，情绪价值直接拉满',
    intervalMs: 35000,
    ambientEffect: 'sparkles',
    lines: [
      '天呐！！你怎么连敲键盘的姿势都这么迷人！',
      '这个思路简直天才好吗，给你疯狂鼓掌！！',
      '全宇宙最厉害最靠谱的人就是屏幕前这位！',
      '绝了绝了，别人做不出来的你分分钟搞定！',
      '今天的气色也太好了吧，闪闪发光！！',
      '不允许你怀疑自己，你就是最棒的没有之一！',
    ],
  },
  quiet: {
    emoji: '🤫',
    label: '安静陪伴',
    desc: '零主动打扰，开会与深度心流专用',
    intervalMs: 0,
    ambientEffect: 'none',
    lines: [],
  },
};

/** Returns a contextual time-of-day remark (used especially by chatter & work personas). */
export function getTimeAwareLine(): string | null {
  const h = new Date().getHours();
  if (h >= 8 && h <= 10) return '早安打工人！喝杯水开启元气满满的一天~';
  if (h === 11 || h === 12) return '饭点快到啦！今天中午准备吃点什么好吃的？';
  if (h === 13) return '午休时间，眯 15 分钟下午效率翻倍哦~';
  if (h >= 15 && h <= 16) return '下午三点电量告急！要不要续一杯冰美式？';
  if (h === 18) return '六点了六点了！收拾收拾准备下班咯~';
  if (h >= 21 || h <= 2) return '这么晚还在忙呀？早点休息，别熬坏身体！';
  return null;
}

export async function loadAuthorPetConfig(): Promise<AuthorPetConfig> {
  try {
    const res = await fetch('/pet.json', { cache: 'no-store' });
    if (!res.ok) return defaultAuthorConfig;
    const raw = (await res.json()) as Partial<AuthorPetConfig>;
    return {
      ...defaultAuthorConfig,
      ...raw,
      customLines: Array.isArray(raw.customLines) ? raw.customLines.filter(Boolean) : [],
    };
  } catch {
    return defaultAuthorConfig;
  }
}
