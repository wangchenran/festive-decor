import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { FestiveDecor, type ThemeCode, resolveByDate } from '../src';
import './styles.css';

type Choice = ThemeCode | 'auto' | 'off';

const CHOICES: { value: Choice; label: string }[] = [
  { value: 'auto', label: '跟随日期' },
  { value: 'christmas', label: '圣诞' },
  { value: 'spring_festival', label: '春节' },
  { value: 'off', label: '关闭' },
];

const THEME_NAMES: Record<ThemeCode, string> = {
  christmas: '圣诞',
  spring_festival: '春节',
};

interface FeatureGroup {
  title: string;
  items: string[];
}

/** 每个主题都有什么。照着场景代码里的实际行为写，不是宣传语 */
const FEATURES: Record<ThemeCode, FeatureGroup[]> = {
  christmas: [
    {
      title: '场景',
      items: [
        '右下角一棵圣诞树，带彩灯和树脚下的礼物堆',
        '整屏飘雪，雪会在屏幕底部堆积起来',
        '一辆小铲车来回铲雪，推着越滚越大的雪球',
        '几个雪人，窄屏上数量会减少',
      ],
    },
    {
      title: '点得动的',
      items: [
        '圣诞树 — 整树齐闪一次，撒一圈彩色雪尘，飘出一句吉利话，响一下铃铛',
        '礼物盒 — 点哪个哪个跳，不是整堆一起跳',
        '铲车 — 鸣一声喇叭，加速跑一段',
        '雪人 — 有的跳起来挥手，有的朝你扔雪球',
        '雪地 — 拍上一坨雪，铲车的雪球下次路过会把它卷走',
      ],
    },
    {
      title: '弹窗上沿',
      items: [
        '盖一层积雪，开窗时从上方落定、略微压过头再回弹',
        '檐口不时落雪，冰凌滴水，阳光掠过雪面',
        '冰凌避开标题文字和关闭按钮的正上方',
        '每次打开都重新生成雪形和冰凌',
      ],
    },
  ],
  spring_festival: [
    {
      title: '场景',
      items: [
        '屏幕底部一条腊月雪后的老北京胡同：门楼、随墙小门、院墙、小铺前后错落，屋顶墙帽压着雪',
        '墙后种着柿子树、腊梅、红梅、松柏、老槐',
        '墙根堆着蜂窝煤、大白菜、二八自行车、扫起来的雪堆',
        '卖糖葫芦的、推车卖烤白薯的、骑车的、舞狮的、放鞭炮的孩子来来往往',
        '胡同上空不定时游过一条舞龙，追着前头的火焰龙珠',
      ],
    },
    {
      title: '点得动的',
      items: [
        '龙珠 — 龙来劲加速；鼠标靠近就把龙珠「拿」在手里，龙会掉头来追',
        '龙头 — 吐出金币和福字；龙身 — 扭一下',
        '灯笼 — 点一盏亮一盏，音阶从左往右上行；胡同里的灯笼全点亮，放一轮烟花',
        '院门 — 开一会儿，院里的人出来拜年',
        '树 — 柿子掉落、摇落松枝上的雪、惊飞树上的喜鹊',
        '放炮的孩子 — 鞭炮从下往上一节节炸响',
        '石狮、铺面幌子、行人、墙根杂物也都各有反应',
      ],
    },
    {
      title: '弹窗上沿',
      items: [
        '立一截积雪的宫墙：朱红墙身、黄琉璃瓦墙帽，两端挂灯笼',
        '墙头待着一只橘猫',
        '每次打开都重新随机猫的姿态、位置、朝向和积雪的起伏',
      ],
    },
  ],
};

type Background = 'dark' | 'light';

const BACKGROUNDS: { value: Background; label: string }[] = [
  { value: 'dark', label: '深色' },
  { value: 'light', label: '浅色' },
];

/**
 * 一个最小的弹窗，用来演示弹窗装饰。
 *
 * 刻意不用 antd —— demo 里把 `modalSelector` 换成 `.demo-modal`，
 * 顺便说明换别的 UI 库该怎么接。
 */
const DemoModal: React.FC<{ onClose: () => void }> = ({ onClose }) => {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="demo-mask" onClick={onClose}>
      <div
        className="demo-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="demo-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 id="demo-modal-title">弹窗装饰</h3>
        <p>
          看弹窗的上沿。圣诞主题盖一层积雪，带落雪、冰凌滴水、阳光掠过；
          春节主题立一截宫墙，墙头有只猫。每次打开都重新随机，多开几次看看。
        </p>
        <footer>
          <button className="ghost" type="button" onClick={onClose}>
            知道了
          </button>
        </footer>
      </div>
    </div>
  );
};

/**
 * 选了什么记在地址栏里，刷新后还在，也能把当前这套直接发给别人。
 * 默认值不写进 URL，链接保持干净。
 */
function readFromUrl(): { theme: Choice; background: Background } {
  const params = new URLSearchParams(window.location.search);
  const theme = params.get('theme');
  const background = params.get('bg');
  return {
    theme: CHOICES.some((c) => c.value === theme) ? (theme as Choice) : 'auto',
    background: background === 'light' ? 'light' : 'dark',
  };
}

const App: React.FC = () => {
  const initial = readFromUrl();
  const [choice, setChoice] = useState<Choice>(initial.theme);
  const [background, setBackground] = useState<Background>(initial.background);
  const [modalOpen, setModalOpen] = useState(false);

  // 底色切换挂在 <html> 上，CSS 变量那套跟着换
  useEffect(() => {
    document.documentElement.dataset.bg = background;
  }, [background]);

  // 用 replaceState 不是 pushState：切几下主题就得按同样次数的后退键才能离开，很烦
  useEffect(() => {
    const params = new URLSearchParams();
    if (choice !== 'auto') params.set('theme', choice);
    if (background !== 'dark') params.set('bg', background);
    const query = params.toString();
    window.history.replaceState(null, '', query ? `?${query}` : window.location.pathname);
  }, [choice, background]);

  const today = new Date();
  const scheduled = resolveByDate(today);
  const dateText = `${today.getFullYear()} 年 ${today.getMonth() + 1} 月 ${today.getDate()} 日`;

  // 此刻实际挂着的是哪个主题：「跟随日期」时取档期算出来的，「关闭」时没有
  const active: ThemeCode | null =
    choice === 'off' ? null : choice === 'auto' ? scheduled : choice;

  return (
    <>
      <FestiveDecor
        theme={choice === 'off' ? null : choice}
        modalSelector=".demo-modal"
      />

      <main className="page">
        <h1>festive-decor</h1>
        <p className="lede">
          手绘风格的节日装饰图层。整屏场景加弹窗装饰，纯 Canvas 2D 绘制，
          除 React 外零运行时依赖。场景里的东西大多能点，试试灯笼、舞龙、雪人和树。
        </p>

        <div className="card">
          <h2>主题</h2>
          <div className="switch">
            {CHOICES.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={choice === value}
                onClick={() => setChoice(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="hint">
            「跟随日期」按今天的日期判断该不该挂装饰；其余三项不看日期，直接生效。
            选了什么记在地址栏里，刷新后还在。
          </p>
          <div className="row">
            <button className="ghost" type="button" onClick={() => setModalOpen(true)}>
              打开一个弹窗
            </button>
            <span className="hint inline">
              {active ? '看弹窗的上沿' : '当前没有主题，弹窗上不会有装饰'}
            </span>
          </div>
        </div>

        {active && (
          <div className="card">
            <h2>{THEME_NAMES[active]} · 都有什么</h2>
            {FEATURES[active].map((group) => (
              <div className="feature" key={group.title}>
                <h3>{group.title}</h3>
                <ul>
                  {group.items.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        )}

        <div className="card">
          <h2>页面底色</h2>
          <div className="switch">
            {BACKGROUNDS.map(({ value, label }) => (
              <button
                key={value}
                type="button"
                aria-pressed={background === value}
                onClick={() => setBackground(value)}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="hint">
            装饰是透明覆盖层，不画背景，底色由你的页面决定。雪和积雪是白色系、
            靠淡蓝描边区分，深底上看得清楚；浅底是这套装饰原本的设计前提
            （后台界面），接进自家项目前可以先切过去比一比。
          </p>
        </div>

        <div className="card">
          <h2>档期</h2>
          <p className="status">
            今天是 {dateText}，自动判断的结果是{' '}
            {scheduled ? <code>{scheduled}</code> : <code>null</code>}
            {scheduled ? `（${THEME_NAMES[scheduled]}）` : '（不在任何档期内，不挂装饰）'}。
          </p>
          <p className="hint">
            圣诞档期是 12-18 到次年 01-02；春节是农历正月初一前一周到元宵节，
            查内置的农历日期表。
          </p>
        </div>

      </main>

      {modalOpen && <DemoModal onClose={() => setModalOpen(false)} />}
    </>
  );
};

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
