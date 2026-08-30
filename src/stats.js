// 单局统计、结算指标、个人最佳与历史成绩（localStorage）。
const SCORE_KEY = 'aimtrainer.v1.scores';
const MAX_RUNS = 20;

/** 一局训练的记录器，模式只管往里塞事件，指标计算在 summarize 里做。 */
export function createSession(mode) {
  return {
    modeId: mode.id,
    family: mode.family,
    shots: 0,
    hits: 0,
    hitOffsets: [],      // 每发相对靶心的角度偏移 {h, v}
    killIntervals: [],   // 相邻两次命中的间隔（毫秒）
    flickTimes: [],      // 靶生成 → 命中的耗时（毫秒）
    reactions: [],       // 反应模式：出靶 → 命中的耗时（毫秒）
    earlyClicks: 0,      // 反应模式：靶还没出就点了
    onTarget: 0,         // 跟枪模式：准星压在靶上的累计秒数
    tracked: 0,          // 跟枪模式：按住左键的累计秒数
    bestStreak: 0,       // 跟枪模式：最长连续压枪秒数
    streak: 0,
    elapsed: 0,
    lastHitAt: 0,

    shoot() {
      this.shots++;
    },
    hit(offset, { flickMs = null } = {}) {
      this.hits++;
      if (offset) this.hitOffsets.push(offset);
      const now = performance.now();
      if (this.lastHitAt) this.killIntervals.push(now - this.lastHitAt);
      this.lastHitAt = now;
      if (flickMs !== null) this.flickTimes.push(flickMs);
    },
    reaction(ms) {
      this.reactions.push(ms);
    },
    trackTick(dt, onTarget) {
      this.tracked += dt;
      if (onTarget) {
        this.onTarget += dt;
        this.streak += dt;
        if (this.streak > this.bestStreak) this.bestStreak = this.streak;
      } else {
        this.streak = 0;
      }
    },
  };
}

const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const stdev = (a) => {
  if (a.length < 2) return 0;
  const m = avg(a);
  return Math.sqrt(avg(a.map((x) => (x - m) ** 2)));
};

/** 落点离靶心的平均角距，衡量“打得有多正”。 */
function meanRadialOffset(offsets) {
  if (!offsets.length) return 0;
  return avg(offsets.map((o) => Math.hypot(o.h, o.v)));
}

/**
 * 把一局记录换算成结算页要用的结构：
 * score 是用于排行的主指标，metrics 是次要指标列表。
 */
export function summarize(session, mode) {
  const acc = session.shots ? (session.hits / session.shots) * 100 : 0;
  const dur = session.elapsed || 1;
  const base = {
    modeId: session.modeId,
    family: session.family,
    accuracy: acc,
    hits: session.hits,
    shots: session.shots,
    duration: session.elapsed,
    offsets: session.hitOffsets,
    meanOffset: meanRadialOffset(session.hitOffsets),
    date: Date.now(),
  };

  if (session.family === 'track') {
    const pct = session.tracked ? (session.onTarget / session.tracked) * 100 : 0;
    return {
      ...base,
      score: Math.round(pct * 10) / 10,
      scoreLabel: '跟枪命中率 %',
      metrics: [
        { label: '命中时长', value: session.onTarget.toFixed(1), unit: 's' },
        { label: '开火时长', value: session.tracked.toFixed(1), unit: 's' },
        { label: '最长连压', value: session.bestStreak.toFixed(2), unit: 's' },
        { label: '局时长', value: session.elapsed.toFixed(0), unit: 's' },
      ],
    };
  }

  if (session.family === 'reflex') {
    const r = session.reactions;
    return {
      ...base,
      score: r.length ? Math.round(avg(r)) : 0,
      scoreLabel: '平均反应 ms',
      metrics: [
        { label: '最佳', value: r.length ? Math.round(Math.min(...r)) : '—', unit: 'ms' },
        { label: '最差', value: r.length ? Math.round(Math.max(...r)) : '—', unit: 'ms' },
        { label: '波动', value: r.length ? Math.round(stdev(r)) : '—', unit: 'ms' },
        { label: '有效次数', value: r.length, unit: '' },
        { label: '抢跳', value: session.earlyClicks, unit: '次' },
        { label: '命中率', value: acc.toFixed(1), unit: '%' },
      ],
    };
  }

  if (session.family === 'flick') {
    const f = session.flickTimes;
    return {
      ...base,
      score: f.length ? Math.round(avg(f)) : 0,
      scoreLabel: '平均甩枪 ms',
      metrics: [
        { label: '最快', value: f.length ? Math.round(Math.min(...f)) : '—', unit: 'ms' },
        { label: '波动', value: f.length ? Math.round(stdev(f)) : '—', unit: 'ms' },
        { label: '命中数', value: session.hits, unit: '' },
        { label: '命中率', value: acc.toFixed(1), unit: '%' },
        { label: '平均偏移', value: base.meanOffset.toFixed(2), unit: '°' },
      ],
    };
  }

  // 点击类
  return {
    ...base,
    score: session.hits,
    scoreLabel: '命中数',
    metrics: [
      { label: '命中率', value: acc.toFixed(1), unit: '%' },
      { label: 'KPS', value: (session.hits / dur).toFixed(2), unit: '' },
      { label: '击杀间隔', value: session.killIntervals.length ? Math.round(avg(session.killIntervals)) : '—', unit: 'ms' },
      { label: '射击数', value: session.shots, unit: '' },
      { label: '失误', value: Math.max(0, session.shots - session.hits), unit: '' },
      { label: '平均偏移', value: base.meanOffset.toFixed(2), unit: '°' },
    ],
  };
}

// --- 成绩存档 ------------------------------------------------------------
function readStore() {
  try {
    return JSON.parse(localStorage.getItem(SCORE_KEY)) ?? {};
  } catch {
    return {};
  }
}

function writeStore(store) {
  try {
    localStorage.setItem(SCORE_KEY, JSON.stringify(store));
  } catch {
    /* 存不进去就算了，不影响训练 */
  }
}

const isBetter = (a, b, dir) => (dir === 'low' ? a < b : a > b);

export function getBest(modeId) {
  const entry = readStore()[modeId];
  return entry?.best ?? null;
}

export function getRuns(modeId) {
  return readStore()[modeId]?.runs ?? [];
}

/** 存一局成绩，返回是否破纪录。 */
export function saveRun(summary, mode) {
  const store = readStore();
  const entry = store[summary.modeId] ?? { best: null, runs: [] };
  const previousBest = entry.best;
  const isRecord =
    summary.score > 0 &&
    (previousBest === null || isBetter(summary.score, previousBest, mode.scoreDir));

  if (isRecord) entry.best = summary.score;
  entry.runs.unshift({
    score: summary.score,
    accuracy: Math.round(summary.accuracy * 10) / 10,
    hits: summary.hits,
    date: summary.date,
  });
  entry.runs = entry.runs.slice(0, MAX_RUNS);
  store[summary.modeId] = entry;
  writeStore(store);
  return { isRecord, previousBest };
}

export function clearScores() {
  writeStore({});
}
