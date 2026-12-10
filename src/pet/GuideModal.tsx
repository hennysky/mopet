type Props = {
  open: boolean;
  onClose: () => void;
};

type GuideItem = {
  emoji: string;
  title: string;
  steps: { key: string; text: string }[];
};

const GUIDE_ITEMS: GuideItem[] = [
  {
    emoji: '🤏',
    title: '大头模式 · 怎么捏脸和发泄',
    steps: [
      { key: '左键长按拉扯', text: '抓住脸颊、头发或下巴往外拽，松手 Q 弹回弹并随机做鬼脸' },
      { key: '左键轻点一下', text: '戳一戳逗他吓一跳，鼠标凑近鼻子还会变斗鸡眼' },
      { key: '罗盘选道具', text: '拿起充气锤/拳套/番茄/火烤后点击他发泄，点下方「放下」恢复捏脸' },
    ],
  },
  {
    emoji: '🧭',
    title: '怎么打开 & 关闭操作罗盘',
    steps: [
      { key: '鼠标右键点击', text: '随时右键点一下宠物，即可打开或关闭环形操作罗盘' },
      { key: '一层直达道具', text: '大头模式第一层直接选捶脸、充气锤、砸番茄、火烤、冰敷，不用再进二级菜单' },
      { key: '返回与关闭', text: '进入设置后点正中「↩️ 返回」回上一层；点右上角「✕」或再次右键即可关闭' },
    ],
  },
  {
    emoji: '✥',
    title: '怎么把宠物拖到桌面任意位置',
    steps: [
      { key: '挪动模式', text: '右键呼出罗盘点「✥ 挪位置」，长按小人即可提溜着拖到屏幕最边边和角落，摆好点「✅ 放好了」' },
      { key: '场景模式提溜', text: '切到场景模式后，直接左键长按宠物拖动，也能把他悬空提溜着满屏走' },
    ],
  },
  {
    emoji: '🪑',
    title: '场景动作 & 闪身步玩法',
    steps: [
      { key: '切动作场景', text: '在罗盘点「🪑 切场景」，可看他敲代码、打游戏、喝水、睡觉' },
      { key: '⚡ 闪身步', text: '切到闪身步后，把鼠标挪到他左半边或右半边就会自动反向急闪，点下方「还原」归位' },
    ],
  },
  {
    emoji: '🍅',
    title: '番茄钟 & 陪伴防打扰',
    steps: [
      { key: '自定义倒计时', text: '点「🍅 定闹钟」可选预设或输入任意分钟；停手 6 秒自动进专注表圈，点时间胶囊可暂停/继续' },
      { key: '人设与防打扰', text: '一层罗盘直接切换 7 种性格；怕打扰可在「⚙️ 设置 → 💬 频率」里选 15分钟 / 1小时 / 仅互动' },
    ],
  },
];

export function GuideModal({ open, onClose }: Props) {
  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/65 p-2.5 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[94vh] w-full max-w-[344px] flex-col rounded-3xl border border-amber-200/25 bg-slate-950/95 p-4 text-slate-100 shadow-2xl backdrop-blur-xl"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white">✨ 桌面小搭子操作指南</h2>
            <p className="mt-0.5 text-xs text-slate-400">随时可在「⚙️ 设置 → 📖 说明」里重新查看</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-7 w-7 items-center justify-center rounded-full bg-white/10 text-xs text-slate-300 transition hover:bg-white/20 hover:text-white"
          >
            ✕
          </button>
        </div>

        <div className="mt-3.5 space-y-2.5 overflow-y-auto pr-1">
          {GUIDE_ITEMS.map((item) => (
            <div
              key={item.title}
              className="rounded-2xl border border-white/10 bg-white/5 p-3"
            >
              <div className="flex items-center gap-2 text-[13px] font-semibold text-amber-200">
                <span>{item.emoji}</span>
                <span>{item.title}</span>
              </div>
              <div className="mt-2 space-y-1.5">
                {item.steps.map((s) => (
                  <div key={s.key} className="flex items-start gap-2 text-xs leading-relaxed text-slate-300">
                    <span className="mt-0.5 shrink-0 rounded-md border border-amber-300/30 bg-amber-400/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                      {s.key}
                    </span>
                    <span>{s.text}</span>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="mt-4 w-full shrink-0 rounded-2xl bg-amber-400 py-2.5 text-sm font-bold text-slate-950 shadow-lg transition hover:bg-amber-300 active:scale-[0.99]"
        >
          我知道啦，开始玩！
        </button>
      </div>
    </div>
  );
}
