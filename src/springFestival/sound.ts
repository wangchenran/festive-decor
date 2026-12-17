/**
 * 春节场景的音效。Web Audio 现场合成，不引音频文件。
 *
 * - 灯笼：五声音阶（宫商角徵羽）的木琴/编钟音。一排灯笼挨个点过去就是一段民乐旋律，
 *   用十二平均律里随便的音会有不和谐的半音，听着不像过年
 * - 龙吐金币：一串高音「叮叮」 + 一声小锣
 * - 石狮：一声大鼓「咚」；舞狮：咚咚锵
 * - 烟花：升空的哨音 + 炸开的噪声
 */
let audio: AudioContext | null = null;
const lastPlayed: Record<string, number> = {};

function offCooldown(key: string, gap: number, now: number): boolean {
  if (now - (lastPlayed[key] ?? -Infinity) < gap) return false;
  lastPlayed[key] = now;
  return true;
}

/** 自动播放策略：只在点击那一刻懒创建 / resume，页面加载时建的 context 是静音的 */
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

/** D 调五声音阶，两个八度：D E F# A B */
const PENTATONIC = [587.3, 659.3, 740, 880, 987.8, 1174.7, 1318.5, 1480, 1760, 1975.5];

/** 编钟味：基音 + 非整数倍泛音，指数衰减 */
function chime(ctx: AudioContext, start: number, frequency: number, peak: number, decay = 1.1): void {
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(peak, start + 0.005);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + decay);
  envelope.connect(ctx.destination);
  for (const [ratio, level] of [
    [1, 1],
    [2.4, 0.3],
    [4.1, 0.12],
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

function noise(ctx: AudioContext, seconds: number, shape: number): AudioBufferSourceNode {
  const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, shape);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  return source;
}

/** 大鼓：快速下滑的低频正弦 + 一点鼓皮噪声 */
function drum(ctx: AudioContext, start: number, peak: number): void {
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(150, start);
  osc.frequency.exponentialRampToValueAtTime(52, start + 0.18);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(peak, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.45);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + 0.45);

  const skin = noise(ctx, 0.06, 3);
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 900;
  const skinGain = ctx.createGain();
  skinGain.gain.value = peak * 0.4;
  skin.connect(lowpass);
  lowpass.connect(skinGain);
  skinGain.connect(ctx.destination);
  skin.start(start);
}

/** 小锣：音高往上滑的金属音（「哐」之后那一下上扬是锣的特征） */
function gong(ctx: AudioContext, start: number, peak: number): void {
  const envelope = ctx.createGain();
  envelope.gain.setValueAtTime(0, start);
  envelope.gain.linearRampToValueAtTime(peak, start + 0.006);
  envelope.gain.exponentialRampToValueAtTime(0.0001, start + 0.9);
  envelope.connect(ctx.destination);
  for (const [ratio, level] of [
    [1, 1],
    [1.48, 0.5],
    [2.27, 0.3],
  ]) {
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(520 * ratio, start);
    osc.frequency.linearRampToValueAtTime(600 * ratio, start + 0.25);
    const mix = ctx.createGain();
    mix.gain.value = level;
    osc.connect(mix);
    mix.connect(envelope);
    osc.start(start);
    osc.stop(start + 0.9);
  }
}

/** 点亮第 n 盏灯笼。按灯笼序号取音：从左往右点就是上行音阶 */
export function playLantern(index: number): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (!offCooldown(`lantern-${index}`, 0.12, now)) return;
  const frequency = PENTATONIC[((index % PENTATONIC.length) + PENTATONIC.length) % PENTATONIC.length];
  chime(ctx, now + 0.005, frequency, 0.07);
}

/** 龙吐金币 */
export function playCoins(): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (!offCooldown('coins', 0.3, now)) return;
  gong(ctx, now + 0.01, 0.05);
  for (let i = 0; i < 5; i++) {
    chime(ctx, now + 0.12 + i * 0.06 + Math.random() * 0.02, 2400 + Math.random() * 900, 0.025, 0.35);
  }
}

/** 咚 */
export function playDrum(): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (!offCooldown('drum', 0.12, now)) return;
  drum(ctx, now + 0.005, 0.22);
}

/** 咚咚锵：舞狮时用 */
export function playDongDongQiang(): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (!offCooldown('ddq', 0.8, now)) return;
  drum(ctx, now + 0.01, 0.2);
  drum(ctx, now + 0.2, 0.2);
  gong(ctx, now + 0.4, 0.05);
}

/** 烟花：哨音升空，delay 秒后炸开 */
export function playFirework(delay: number): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  const whistle = ctx.createOscillator();
  whistle.type = 'sine';
  whistle.frequency.setValueAtTime(900, now);
  whistle.frequency.exponentialRampToValueAtTime(2200, now + delay);
  const wGain = ctx.createGain();
  wGain.gain.setValueAtTime(0.012, now);
  wGain.gain.linearRampToValueAtTime(0, now + delay);
  whistle.connect(wGain);
  wGain.connect(ctx.destination);
  whistle.start(now);
  whistle.stop(now + delay);

  const boom = noise(ctx, 0.7, 4);
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 1400;
  const bGain = ctx.createGain();
  bGain.gain.value = 0.16;
  boom.connect(lowpass);
  lowpass.connect(bGain);
  bGain.connect(ctx.destination);
  boom.start(now + delay);
}

/** 自行车铃：两下「叮铃」，金属感的高音 */
export function playBell(): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (!offCooldown('bell', 0.4, now)) return;
  chime(ctx, now + 0.005, 2637, 0.05, 0.5);
  chime(ctx, now + 0.13, 2637, 0.045, 0.6);
}

/** 一挂鞭炮：二三十声随机间隔的短促爆响 */
export function playCrackle(): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (!offCooldown('crackle', 1.2, now)) return;
  let t = now + 0.02;
  for (let i = 0; i < 26; i++) {
    const pop = noise(ctx, 0.05, 6);
    const band = ctx.createBiquadFilter();
    band.type = 'bandpass';
    band.frequency.value = 1200 + Math.random() * 1800;
    const gain = ctx.createGain();
    gain.gain.value = 0.1 + Math.random() * 0.08;
    pop.connect(band);
    band.connect(gain);
    gain.connect(ctx.destination);
    pop.start(t);
    t += 0.03 + Math.random() * 0.06;
  }
}

/** 雪扑簌簌落下：一小段低通噪声 */
export function playPoof(): void {
  const ctx = ensureContext();
  if (!ctx) return;
  const now = ctx.currentTime;
  if (!offCooldown('poof', 0.2, now)) return;
  const src = noise(ctx, 0.35, 2);
  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = 700;
  const gain = ctx.createGain();
  gain.gain.value = 0.09;
  src.connect(lowpass);
  lowpass.connect(gain);
  gain.connect(ctx.destination);
  src.start(now);
}
