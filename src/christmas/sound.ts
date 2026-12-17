/**
 * 铲车的「滴滴」喇叭。Web Audio 现场合成，不引音频文件。
 *
 * 真实汽车喇叭的几个特征，缺一个就是电子蜂鸣器的味道：
 * - **双音**：两个相差大三度的音（440 / 554Hz），单音听着就是蜂鸣器
 * - **锯齿波过低通**：方波的高次谐波太冲，是 8bit 游戏音；锯齿波滤掉 2.6kHz
 *   以上才是喇叭的厚度
 * - **起音有上扬**：膜片要转起来，音高从偏低 6% 爬到标称值，收音再掉回去
 * - **膜片嗡嗡**：约 38Hz 的轻微调幅
 * - **轻度削波**：喇叭本来就是过载的发声方式
 */
let audio: AudioContext | null = null;
/** 各音效各自的冷却时间戳：喇叭的连点保护不该把铃声一起拦掉 */
const lastPlayed: Record<string, number> = {};

function offCooldown(key: string, gap: number, now: number): boolean {
  if (now - (lastPlayed[key] ?? -Infinity) < gap) return false;
  lastPlayed[key] = now;
  return true;
}

/**
 * AudioContext 必须在用户手势里创建或 resume —— 自动播放策略会把页面加载时
 * 建的 context 挂成 suspended，之后再 start 振荡器是静音的。
 * 所以这里懒创建，只在点击那一刻走到。
 */
function ensureContext(): AudioContext | null {
  const Ctor =
    typeof window === 'undefined'
      ? undefined
      : window.AudioContext ??
        (window as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!audio) audio = new Ctor();
  if (audio.state === 'suspended') void audio.resume();
  return audio;
}

/**
 * 轻度饱和曲线，给喇叭那点过载感。
 * 显式用 ArrayBuffer 构造：`new Float32Array(n)` 的类型是 Float32Array<ArrayBufferLike>，
 * 而 WaveShaperNode.curve 要求 Float32Array<ArrayBuffer>，直接赋值不过编译。
 */
function saturationCurve(): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(new ArrayBuffer(1024 * 4));
  for (let i = 0; i < curve.length; i++) {
    const x = (i / (curve.length - 1)) * 2 - 1;
    curve[i] = Math.tanh(x * 2.2) / Math.tanh(2.2);
  }
  return curve;
}

function honk(ctx: AudioContext, start: number, duration: number): void {
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(0.05, start + 0.012);
  envelope.gain.setValueAtTime(0.045, start + duration - 0.035);
  envelope.gain.linearRampToValueAtTime(0, start + duration);

  // 膜片嗡嗡：叠加在增益上的低频调幅
  const tremolo = ctx.createOscillator();
  tremolo.frequency.value = 38;
  const tremoloDepth = ctx.createGain();
  tremoloDepth.gain.value = 0.008;
  tremolo.connect(tremoloDepth);
  tremoloDepth.connect(envelope.gain);
  tremolo.start(start);
  tremolo.stop(start + duration);

  const shaper = ctx.createWaveShaper();
  shaper.curve = saturationCurve();
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 2600;
  lowpass.Q.value = 1.1;

  envelope.connect(shaper);
  shaper.connect(lowpass);
  lowpass.connect(ctx.destination);

  // 双音 + 一个弱八度，凑出喇叭的厚度
  for (const [frequency, level] of [
    [440, 1],
    [554, 0.9],
    [880, 0.2],
  ]) {
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(frequency * 0.94, start);
    osc.frequency.exponentialRampToValueAtTime(frequency, start + 0.035);
    osc.frequency.setValueAtTime(frequency, start + duration - 0.03);
    osc.frequency.exponentialRampToValueAtTime(frequency * 0.95, start + duration);
    const mix = ctx.createGain();
    mix.gain.value = level;
    osc.connect(mix);
    mix.connect(envelope);
    osc.start(start);
    osc.stop(start + duration);
  }
}

/** 滴—滴。300ms 内重复点击不叠加，否则连点会糊成一片噪音 */
export function playHorn(): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (!offCooldown('horn', 0.6, now)) return;
  honk(ctx, now + 0.01, 0.17);
  honk(ctx, now + 0.29, 0.17);
}

/**
 * 一口钟/铃的声音。金属感来自**非整数倍的泛音**（1 : 2.76 : 5.4 : 8.9，
 * 钟体振动的经典比例）—— 用整数倍泛音做出来是风琴音，不是铃。
 * 衰减用指数而不是线性，线性收尾听着像被掐断。
 */
function bell(ctx: AudioContext, start: number, frequency: number, peak: number): void {
  const decay = 0.85;
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(peak, start + 0.004);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + decay);
  envelope.connect(ctx.destination);
  for (const [ratio, level] of [
    [1, 1],
    [2.76, 0.42],
    [5.4, 0.18],
    [8.9, 0.07],
  ]) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = frequency * ratio;
    const mix = ctx.createGain();
    mix.gain.value = level;
    osc.connect(mix);
    mix.connect(envelope);
    osc.start(start);
    osc.stop(start + decay);
  }
}

/** 雪橇铃的沙沙声：一小段带通噪声，没有它只有纯钟声，不像一串铃铛 */
function jingleRattle(ctx: AudioContext, start: number): void {
  const length = Math.floor(ctx.sampleRate * 0.22);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 2.6);
  }
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const bandpass = ctx.createBiquadFilter();
  bandpass.type = 'bandpass';
  bandpass.frequency.value = 5200;
  bandpass.Q.value = 1.3;
  const gain = ctx.createGain();
  gain.gain.value = 0.05;
  source.connect(bandpass);
  bandpass.connect(gain);
  gain.connect(ctx.destination);
  source.start(start);
}

/** 点圣诞树：三声上行铃音 + 一把雪橇铃 */
export function playJingle(): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (!offCooldown('jingle', 0.25, now)) return;
  // D6 - G6 - C7，上行听着是「叮当当」的喜庆感
  [1174.7, 1568, 2093].forEach((frequency, i) => {
    bell(ctx, now + 0.01 + i * 0.07, frequency, 0.075 - i * 0.014);
  });
  jingleRattle(ctx, now + 0.02);
}
