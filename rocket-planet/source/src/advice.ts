// Result-screen advice with variety: three differently-flavoured
// suggestions (the main fix, an experiment, and the cat's unreasonable
// challenge), each grounded in the actual design and flight numbers —
// part names and counts, remaining budget, reach rate, when the fuel ran
// out. Every rule has several phrasings, selection is seeded by the flight
// result, and ids shown last time are avoided so the same advice does not
// repeat back-to-back.
//
// After all 15 courses are conquered, the experiment and the cat's
// challenge stop being random whims: they quietly point at real
// unfinished business — unachieved titles (nearest first), courses
// still missing the top clear rank, and unearned clean/thrifty medals —
// with the actual numbers embedded but never named as such, so the
// player can notice later why the cat said that. Before the full clear
// they stay the conventional playful suggestions.

import {
designBalance, designMass, designThrust, PARTS, PART_BY_ID,
type PlacedPart, type StageDef,
} from "./game";
import {
titlesFor, type PlayerStats, type StageProgressLike, type TitleStats,
} from "./replay";

/**
 * Saved progress snapshot for post-clear hints. The current flight is
 * folded in by buildAdvice, so a title/medal/rank earned by this very
 * flight is never suggested back, and conquering the 15th course turns
 * the hints on immediately.
 */
export interface PostgameContext {
  stages: StageDef[];
  progress: (StageProgressLike & {
    bestScore?: number;
    bestAltitudeM?: number;
  })[];
  stats: PlayerStats;
  titleStats: TitleStats;
  totalFlights: number;
  /** Today's daily challenge label, if one is offered. */
  dailyLabel?: string | null;
  /** Daily already completed today (including by this flight). */
  dailyDoneToday?: boolean;
  /** This flight completed today's daily (and it was not done before). */
  dailyDoneThisFlight?: boolean;
}

export interface AdviceInput {
  stage: StageDef;
  nextStage: StageDef | null;
  design: PlacedPart[];
  cost: number;
  score: number;
  maxAlt: number;
  rotations: number;
  detachments: number;
  explosions: number;
  faults: number;
  duration: number;
  reached: boolean;
  /** Reached altitude AND met the stage mission condition. */
  missionClear: boolean;
  /** Mission checks that failed, with actual values (empty if clear). */
  failedChecks: { label: string; detail: string }[];
  thrustEndAt: number; // -1 if thrust never fully ran out
  hasCat: boolean;
  /** Title metrics for this flight (post-clear hints only). */
  maxSpeed?: number;
  maxDownSpeed?: number;
  maxLateral?: number;
  finishTiltDeg?: number;
  firstExplosionSec?: number;
  postgame?: PostgameContext;
}

export interface Advice {
  id: string;
  kind: "main" | "experiment" | "challenge";
  icon: string;
  label: string;
  text: string;
}

interface Candidate {
  id: string;
  priority: number;
  variants: string[];
}

function fmt(n: number): string {
  return Math.round(n).toLocaleString("ja-JP");
}

/** Deterministic pick from variants, seeded by the flight itself. */
function pickVariant(c: Candidate, seed: number): string {
  const idx = Math.abs(seed + c.id.length * 7) % c.variants.length;
  return c.variants[idx] ?? c.variants[0]!;
}

function choose(candidates: Candidate[], seed: number, avoid: string[]): Candidate | null {
  if (candidates.length === 0) return null;
  const sorted = [...candidates].sort((a, b) => b.priority - a.priority);
  const fresh = sorted.filter((c) => !avoid.includes(c.id));
  const pool = fresh.length > 0 ? fresh : sorted;
  // Among near-top candidates, rotate by seed so equal-priority advice varies.
  const top = pool[0]!.priority;
  const nearTop = pool.filter((c) => c.priority >= top - 12);
  return nearTop[Math.abs(seed) % nearTop.length] ?? pool[0]!;
}

// ------------------------------------------------- post-clear hints
// One unfinished goal, phrased two ways: as a concrete experiment and
// as the cat's unreasonable demand. Neither phrasing names what it is
// really for; the numbers and conditions are the real ones.
interface PostGoal {
  target: string;
  groups: string[];
  score: number;
  exp: string[];
  chal: string[];
}

/** Per-course design tip that never fights that course's mission. */
const STAGE_TIP: Record<string, string> = {
  moon: "爆発物を外して左右対称に",
  mars: "推力を重心の真下にそろえて翼で安定",
  venus: "風船・扇風機で雲層をゆっくり登る",
  mercury: "ブースターで初速を上げ、重い物は外す",
  jupiter: "横向き扇風機で傾きを作りつつ、回転総数は抑える",
  saturn: "横向きプロペラで輪ゲートの窓へ寄せる",
  uranus: "ゆっくり回して到達時に横向き、回転総数は抑える",
  neptune: "横向きエンジンを重心の高さに置き、回転を抑えて横へ流れる",
  pluto: "ねこ搭乗・ボルトで固めて惰性でそっと近づく",
  hanabi: "花火を低・中・高の段に分け、接続はボルトで固める",
  asteroid: "横向きプロペラと磁石で鉄くずへ寄せる",
  europa: "冷蔵庫を積んで熱い帯を守り、到達は穏やかに",
  titan: "風船・扇風機で観測帯をゆっくり漂う",
  comet: "ダイナマイトを氷壁の手前で弾ける段に置く",
  earthreturn: "ねことパラシュート2個で穏やかに帰る",
};

/** A course where each part earns its keep, for part-carrying goals. */
const PART_COURSE: Record<string, { stage: string; tip: string }> = {
  engine: { stage: "moon", tip: "主力エンジンを重心の真下に" },
  tank: { stage: "moon", tip: "タンクでエンジンの燃焼を伸ばす" },
  wing: { stage: "mars", tip: "翼を左右対称に付けて真っ直ぐ" },
  booster: { stage: "mercury", tip: "ブースターで初速を稼ぐ" },
  fan: { stage: "venus", tip: "扇風機で雲層をゆっくり" },
  bolt: { stage: "moon", tip: "接続部をボルトで固める" },
  nose: { stage: "moon", tip: "ノーズで空気抵抗を減らす" },
  propeller: { stage: "asteroid", tip: "横向きプロペラで鉄くずへ寄せる" },
  balloon: { stage: "titan", tip: "風船の浮力で観測帯を漂う" },
  body: { stage: "moon", tip: "本体の筒でつないで安定させる" },
  cat: { stage: "pluto", tip: "ねこと一緒に穏やかに届ける" },
  gyro: { stage: "mars", tip: "ジャイロで姿勢を安定させる" },
  spring: { stage: "asteroid", tip: "バネ接続のぐにゃぐにゃを抱えて進む" },
  duck: { stage: "asteroid", tip: "アヒルをてっぺんに乗せて進む" },
  dynamite: { stage: "comet", tip: "氷壁の手前で弾ける段に置く" },
  firework: { stage: "hanabi", tip: "低・中・高の段に分けて置く" },
  magnet: { stage: "asteroid", tip: "磁石で鉄くずの回収範囲を広げる" },
  fridge: { stage: "europa", tip: "冷蔵庫で標本を冷やして守る" },
  melon: { stage: "asteroid", tip: "スイカを割らずに抱えて進む" },
  wheel: { stage: "asteroid", tip: "車輪は保険として下に付ける" },
  parachute: { stage: "earthreturn", tip: "落下時に開いて穏やかに帰る" },
};

interface EffectivePostgame {
  allCleared: boolean;
  progress: Map<string, StageProgressLike & { bestScore?: number; bestAltitudeM?: number }>;
  stats: PlayerStats;
  ts: TitleStats;
  totalFlights: number;
  unachieved: Set<string>;
}

/**
 * Fold the current flight into the saved snapshot. Flags (conquest,
 * medals, best rank) are idempotent, so if the snapshot already
 * includes this flight nothing is suggested twice; cumulative counters
 * might double-count in that rare case, which only ever skips a hint,
 * never points at something already earned.
 */
function effectivePostgame(input: AdviceInput): EffectivePostgame | null {
  const pg = input.postgame;
  if (!pg) return null;
  const progress = new Map<string, StageProgressLike & { bestScore?: number; bestAltitudeM?: number }>();
  for (const st of pg.stages) {
    const row = pg.progress.find((p) => p.stageId === st.id);
    progress.set(st.id, {
      stageId: st.id,
      missionCleared: row?.missionCleared ?? false,
      medalClean: row?.medalClean ?? false,
      medalThrifty: row?.medalThrifty ?? false,
      bestRankPoints: row?.bestRankPoints ?? 0,
      bestScore: row?.bestScore ?? 0,
      bestAltitudeM: row?.bestAltitudeM ?? 0,
    });
  }
  const stats: PlayerStats = {
    ...pg.stats,
    partsUsed: [...pg.stats.partsUsed],
    totalExplosions: pg.stats.totalExplosions + input.explosions,
    maxRotations: Math.max(pg.stats.maxRotations, input.rotations),
    dailyDoneCount: pg.stats.dailyDoneCount + (pg.dailyDoneThisFlight ? 1 : 0),
  };
  for (const part of input.design) {
    if (!stats.partsUsed.includes(part.partId)) stats.partsUsed.push(part.partId);
  }
  const ts: TitleStats = {
    ...pg.titleStats,
    partFlightCounts: { ...pg.titleStats.partFlightCounts },
    partClearCounts: { ...pg.titleStats.partClearCounts },
    partTotalCounts: { ...pg.titleStats.partTotalCounts },
    partMaxInClear: { ...pg.titleStats.partMaxInClear },
    stageFlightCounts: { ...pg.titleStats.stageFlightCounts },
    stageClearCounts: { ...pg.titleStats.stageClearCounts },
  };
  const bump = (rec: Record<string, number>, key: string, by = 1) => {
    rec[key] = (rec[key] ?? 0) + by;
  };
  const stageId = input.stage.id;
  const target = input.stage.targetAlt;
  bump(ts.stageFlightCounts, stageId);
  if (input.reached) ts.reachedFlights += 1;
  if (input.reached && !input.missionClear) ts.reachedNoMissionFlights += 1;
  if (input.missionClear) {
    ts.missionClearFlights += 1;
    bump(ts.stageClearCounts, stageId);
    if (ts.fastestClearSec === 0 || input.duration < ts.fastestClearSec) {
      ts.fastestClearSec = input.duration;
    }
    const ratio = input.cost / input.stage.budget;
    if (input.cost > 0 && (ts.cheapestClearRatio === 0 || ratio < ts.cheapestClearRatio)) {
      ts.cheapestClearRatio = ratio;
      ts.cheapestClearCost = input.cost;
    }
    if (input.detachments === 0 && input.explosions === 0) ts.cleanClearFlights += 1;
    if (input.detachments === 0) ts.noDetachClearFlights += 1;
    if (input.explosions === 0) ts.noExplosionClearFlights += 1;
    const pr = progress.get(stageId);
    if (pr) {
      const explosionCourse = stageId === "hanabi" || stageId === "comet";
      pr.missionCleared = true;
      if (input.detachments === 0 && (explosionCourse || input.explosions === 0)) {
        pr.medalClean = true;
      }
      if (input.cost <= input.stage.budget * 0.7) pr.medalThrifty = true;
      pr.bestRankPoints = Math.max(pr.bestRankPoints, clearRank(input).points);
      pr.bestScore = Math.max(pr.bestScore ?? 0, input.score);
      pr.bestAltitudeM = Math.max(pr.bestAltitudeM ?? 0, input.maxAlt);
    }
  }
  ts.totalScore += input.score;
  ts.bestScore = Math.max(ts.bestScore, input.score);
  ts.maxAltitudeM = Math.max(ts.maxAltitudeM, input.maxAlt);
  ts.bestReachRatio = Math.max(ts.bestReachRatio, input.maxAlt / target);
  ts.totalDurationSec += input.duration;
  ts.longestFlightSec = Math.max(ts.longestFlightSec, input.duration);
  ts.totalRotations += input.rotations;
  ts.totalExplosions += input.explosions;
  ts.totalDetachments += input.detachments;
  ts.totalFaults += input.faults;
  ts.maxDetachmentsFlight = Math.max(ts.maxDetachmentsFlight, input.detachments);
  ts.maxExplosionsFlight = Math.max(ts.maxExplosionsFlight, input.explosions);
  ts.maxFaultsFlight = Math.max(ts.maxFaultsFlight, input.faults);
  if (input.explosions > 0) ts.explosionFlights += 1;
  if (input.explosions >= 3) ts.multiExplosionFlights += 1;
  if (input.detachments > 0) ts.detachFlights += 1;
  if (input.faults > 0) ts.faultFlights += 1;
  if (input.detachments === 0 && input.explosions === 0 && input.maxAlt >= 100) ts.cleanFlights += 1;
  if (input.maxAlt < 100) ts.lowFlights += 1;
  if (input.maxAlt < 25) ts.groundFlights += 1;
  if (!input.reached && input.maxAlt / target >= 0.9) ts.nearMissFlights += 1;
  if (input.explosions >= 1 && input.detachments >= 3 && input.faults >= 1) ts.chaosFlights += 1;
  if (!input.missionClear && input.duration >= 75) ts.longNoClearFlights += 1;
  ts.maxDesignCost = Math.max(ts.maxDesignCost, input.cost);
  ts.maxSpeed = Math.max(ts.maxSpeed, input.maxSpeed ?? 0);
  ts.maxDownSpeed = Math.max(ts.maxDownSpeed, input.maxDownSpeed ?? 0);
  ts.maxLateral = Math.max(ts.maxLateral, input.maxLateral ?? 0);
  const tilt = input.finishTiltDeg ?? 0;
  if (input.maxAlt >= 500 && tilt >= 70 && tilt <= 110) ts.sidewaysFinishes += 1;
  if (input.maxAlt >= 500 && tilt >= 150) ts.upsideDownFinishes += 1;
  const firstBoom = input.firstExplosionSec ?? -1;
  if (firstBoom >= 0 && firstBoom <= 3) ts.instantExplosionFlights += 1;
  ts.maxDesignParts = Math.max(ts.maxDesignParts, input.design.length);
  if (input.missionClear && input.design.length > 0) {
    ts.minClearDesignParts = ts.minClearDesignParts === 0
      ? input.design.length
      : Math.min(ts.minClearDesignParts, input.design.length);
  }
  const inFlight = new Map<string, number>();
  for (const part of input.design) {
    bump(ts.partTotalCounts, part.partId);
    inFlight.set(part.partId, (inFlight.get(part.partId) ?? 0) + 1);
  }
  for (const [partId, count] of inFlight) {
    bump(ts.partFlightCounts, partId);
    if (input.missionClear) {
      bump(ts.partClearCounts, partId);
      ts.partMaxInClear[partId] = Math.max(ts.partMaxInClear[partId] ?? 0, count);
    }
  }
  const thrustParts = new Set(["engine", "booster", "fan", "firework", "propeller"]);
  if (inFlight.has("cat")) {
    ts.catFlights += 1;
    if (input.missionClear) ts.catClearFlights += 1;
  } else if (input.missionClear) {
    ts.noCatClearFlights += 1;
  }
  if (input.missionClear
    && input.design.some((p) => thrustParts.has(p.partId) && (p.dir === 1 || p.dir === 3))) {
    ts.sidewaysThrustClearFlights += 1;
  }
  if (input.design.some((p) => thrustParts.has(p.partId) && p.dir === 2)) {
    ts.downwardThrustFlights += 1;
  }
  if (input.missionClear && input.design.length > 0
    && !input.design.some((p) => thrustParts.has(p.partId))) {
    ts.noEngineClearFlights += 1;
  }
  ts.distinctStagesFlown = Object.keys(ts.stageFlightCounts).length;
  // Reached/cleared stage sets only grow; keep the saved counts as a floor.
  ts.distinctStagesMissionCleared = Math.max(
    ts.distinctStagesMissionCleared,
    Object.keys(ts.stageClearCounts).length,
  );
  const totalFlights = pg.totalFlights + 1;
  const titles = titlesFor(stats, [...progress.values()], totalFlights, pg.stages, ts);
  const allCleared = pg.stages.length >= 15 && pg.stages.every((st) =>
    (progress.get(st.id)?.missionCleared ?? false)
    || (ts.stageClearCounts[st.id] ?? 0) > 0);
  return {
    allCleared, progress, stats, ts, totalFlights,
    unachieved: new Set(titles.filter((t) => !t.achieved).map((t) => t.id)),
  };
}

function postgameGoals(input: AdviceInput, eff: EffectivePostgame): PostGoal[] {
  const pg = input.postgame!;
  const { ts, stats } = eff;
  const goals: PostGoal[] = [];
  const push = (goal: PostGoal) => {
    const existing = goals.findIndex((g) => g.target === goal.target);
    if (existing >= 0) {
      if (goal.score > goals[existing]!.score) goals[existing] = goal;
      return;
    }
    goals.push(goal);
  };
  const stageOf = (id: string) => pg.stages.find((s) => s.id === id) ?? input.stage;
  const label = (st: StageDef) => `${st.emoji}${st.shortName}`;
  const ratioScore = (cur: number, target: number, base = 38, span = 52) =>
    base + span * Math.min(0.99, target > 0 ? Math.max(0, cur) / target : 0);
  const left = (cur: number, target: number) => Math.max(1, Math.ceil(target - cur));

  // ---- top rank / medals still missing, per course.
  // The embedded recipe is the real one: within 70% of budget, cat
  // aboard, no detachments (and no explosions outside the two courses
  // that need them), at most 2 rotations — that flight is worth 83
  // rank points, past the 82 top-rank line, and also earns both medals.
  pg.stages.forEach((st, idx) => {
    const pr = eff.progress.get(st.id);
    if (!pr) return;
    const ease = (pg.stages.length - idx) * 0.3;
    const cap70 = Math.floor(st.budget * 0.7);
    const tip = STAGE_TIP[st.id] ?? st.mission.hint;
    const explosionCourse = st.id === "hanabi" || st.id === "comet";
    const cleanCond = explosionCourse ? "脱落0回" : "脱落・爆発0回";
    if (pr.bestRankPoints < 82) {
      push({
        target: `rank-${st.id}`,
        groups: [`course-${st.id}`, "budget"],
        score: 62 + pr.bestRankPoints * 0.35 + ease,
        exp: [
          `${label(st)}を${cap70}円以内・ねこ搭乗・${cleanCond}・回転2回以下で制覇できるか測ってみて。${tip}`,
          `実験：${label(st)}の設計を${cap70}円まで削り、ボルトで固めて無傷・安定で制覇。${tip}`,
        ],
        chal: [
          `${label(st)}を${cap70}円ぽっきりで、ねこを乗せて${cleanCond}・回転2回以下で制覇してにゃ。理由は聞くにゃ`,
          `ねこを乗せて${label(st)}を${cap70}円以内で制覇にゃ。壊すのも回りすぎも禁止にゃ`,
        ],
      });
    }
    if (!pr.medalClean) {
      push({
        target: `clean-${st.id}`,
        groups: [`course-${st.id}`],
        score: 68 + pr.bestRankPoints * 0.2 + ease,
        exp: [
          `${label(st)}を${cleanCond}で制覇する実験。接続部にボルトを増やし、${tip}`,
          `実験：${label(st)}を${cleanCond}で制覇。ボルト多め・左右対称で、${tip}`,
        ],
        chal: [
          `${label(st)}から無傷で帰ってきてにゃ。${cleanCond}で制覇したらプリンをあげるにゃ`,
          `${label(st)}を${cleanCond}で制覇してにゃ。ボルトは多めが正義にゃ`,
        ],
      });
    }
    if (!pr.medalThrifty) {
      push({
        target: `thrifty-${st.id}`,
        groups: [`course-${st.id}`, "budget"],
        score: 66 + pr.bestRankPoints * 0.2 + ease,
        exp: [
          `${label(st)}を予算70%の${cap70}円以内で制覇できるか試してみて。重い物と余分な翼を削り、${tip}`,
          `実験：${label(st)}の設計から${Math.max(10, st.budget - cap70)}円分を削って制覇。${tip}`,
        ],
        chal: [
          `${label(st)}は${cap70}円以内で制覇にゃ。浮いたお金でちゅーるを買うにゃ`,
          `安く${label(st)}を制覇してにゃ。${cap70}円を超えたら負けにゃ`,
        ],
      });
    }
  });

  // ---- today's daily challenge, while it is still open.
  if (pg.dailyLabel && !pg.dailyDoneToday) {
    push({
      target: "daily-today",
      groups: ["daily"],
      score: 88,
      exp: [
        `今日の日替わり「${pg.dailyLabel}」を実験として片付けてみて。いつもの設計のどこを変えれば届くか測るのが面白いよ`,
      ],
      chal: [
        `今日の課題は「${pg.dailyLabel}」にゃ。日付が変わる前にやるにゃ`,
      ],
    });
  }

  // ---- unachieved titles, nearest first. Thresholds mirror replay.ts.
  const title = (
    id: string, score: number, exp: string[], chal: string[], groups: string[] = [],
  ) => {
    if (!eff.unachieved.has(id)) return;
    push({ target: `title-${id}`, groups: [`title-${id}`, ...groups], score, exp, chal });
  };
  const cumulative = (
    id: string, cur: number, target: number, exp: string[], chal: string[], bonus = 0,
  ) => title(id, ratioScore(cur, target) + bonus, exp, chal);
  const boomTotal = Math.max(stats.totalExplosions, ts.totalExplosions);
  const partFlights = (id: string) => ts.partFlightCounts[id] ?? 0;
  const partClears = (id: string) => ts.partClearCounts[id] ?? 0;

  // Flight / clear / cumulative counters.
  for (const [id, target] of [["flights-10", 10], ["flights-25", 25], ["flights-50", 50], ["flights-100", 100], ["flights-200", 200]] as const) {
    cumulative(id, eff.totalFlights, target,
      [`あと${left(eff.totalFlights, target)}回飛ぶ間に、毎回1パーツだけ替えて違いを測る実験をしてみて`],
      [`あと${left(eff.totalFlights, target)}回飛んでにゃ。ねこは毎回乗るにゃ`]);
  }
  for (const [id, target] of [["clears-10", 10], ["clears-25", 25], ["clears-50", 50]] as const) {
    cumulative(id, ts.missionClearFlights, target,
      [`得意コースを周回して、あと${left(ts.missionClearFlights, target)}回制覇する実験。毎回少しずつ安くしてみて`],
      [`あと${left(ts.missionClearFlights, target)}回制覇してにゃ。得意な星で稼ぐにゃ`]);
  }
  for (const [id, target] of [["boom-10", 10], ["boom-king", 50], ["boom-emperor", 150], ["boom-300", 300]] as const) {
    cumulative(id, boomTotal, target,
      [`花火・ダイナマイト多めの設計で、あと${left(boomTotal, target)}回のドカンを集める実験。段をずらすと連鎖するよ`],
      [`あと${left(boomTotal, target)}回ドカンしてにゃ。耳栓は用意したにゃ`]);
  }
  for (const [id, target] of [["detach-total-25", 25], ["detach-total-100", 100]] as const) {
    cumulative(id, ts.totalDetachments, target,
      [`ボルトなし・バネ接続の設計で、あと${left(ts.totalDetachments, target)}回の脱落を集める実験`],
      [`あと${left(ts.totalDetachments, target)}回ちぎれてにゃ。軽量化って言うにゃ`]);
  }
  for (const [id, target] of [["fault-total-10", 10], ["fault-total-50", 50]] as const) {
    cumulative(id, ts.totalFaults, target,
      [`ねこ搭乗で扇風機・エンジン多め、長く飛ぶ設計で故障イベントをあと${left(ts.totalFaults, target)}回集める実験`],
      [`故障をあと${left(ts.totalFaults, target)}回起こしてにゃ。ねこのボタン押しも手伝うにゃ`]);
  }
  cumulative("spin-total-100", ts.totalRotations, 100,
    [`横向きエンジンで回転を稼ぎ、累計100回転まであと${left(ts.totalRotations, 100)}回転を集める実験`],
    [`あと${left(ts.totalRotations, 100)}回転してにゃ。目が回るのはねこの仕事にゃ`]);
  cumulative("total-score-500000", ts.totalScore, 500_000,
    [`制覇に回転・爆発・脱落を盛って、累計スコアをあと${fmt(left(ts.totalScore, 500_000))}点伸ばす実験`],
    [`スコアをあと${fmt(left(ts.totalScore, 500_000))}点稼いでにゃ。盛れるだけ盛るにゃ`]);
  cumulative("total-time-3600", ts.totalDurationSec, 3600,
    [`タイタンや地球帰還で長く漂い、累計飛行時間をあと${fmt(left(ts.totalDurationSec, 3600))}秒伸ばす実験`],
    [`あと${fmt(left(ts.totalDurationSec, 3600))}秒、空にいてにゃ。昼寝しながら待つにゃ`]);
  for (const [id, target] of [["cat-flight-10", 10], ["cat-flight-50", 50]] as const) {
    cumulative(id, ts.catFlights, target,
      [`ねこ搭乗のまま、あと${left(ts.catFlights, target)}回飛んで感想の違いを集める実験`],
      [`ねこを乗せてあと${left(ts.catFlights, target)}回飛んでにゃ。定員はねこにゃ`]);
  }
  for (const [id, target] of [["cat-clear-1", 1], ["cat-clear-10", 10]] as const) {
    cumulative(id, ts.catClearFlights, target,
      [`ねこ搭乗で制覇をあと${left(ts.catClearFlights, target)}回。冥王星や地球帰還はねこ必須で一石二鳥だよ`],
      [`ねこと一緒にあと${left(ts.catClearFlights, target)}回制覇してにゃ。船長はねこにゃ`], 6);
  }
  title("no-cat-clear", 72,
    [`ねこなしで月を制覇する実験。爆発物なし・左右対称で団子を守ってみて`],
    [`ねこなしで月を制覇してにゃ。…寂しいけど認めるにゃ`]);
  for (const [id, target] of [["clean-clear-1", 1], ["clean-clear-10", 10]] as const) {
    cumulative(id, ts.cleanClearFlights, target,
      [`脱落・爆発なしの制覇をあと${left(ts.cleanClearFlights, target)}回。ボルト多めで月や火星を周回する実験`],
      [`無傷で制覇をあと${left(ts.cleanClearFlights, target)}回にゃ。壊したらプリン没収にゃ`], 4);
  }
  cumulative("no-detach-clear-10", ts.noDetachClearFlights, 10,
    [`脱落なし制覇をあと${left(ts.noDetachClearFlights, 10)}回。接続部をボルトで固める実験`],
    [`ちぎれずに制覇をあと${left(ts.noDetachClearFlights, 10)}回にゃ`], 4);
  cumulative("no-boom-clear-10", ts.noExplosionClearFlights, 10,
    [`爆発なし制覇をあと${left(ts.noExplosionClearFlights, 10)}回。花火・ダイナマイトを外す実験`],
    [`静かに制覇をあと${left(ts.noExplosionClearFlights, 10)}回にゃ。ドカン禁止にゃ`], 4);

  // Single-flight feats.
  for (const [id, target] of [["score-10000", 10_000], ["score-25000", 25_000]] as const) {
    title(id, ratioScore(ts.bestScore, target, 44, 46),
      [`冥王星や土星で制覇に回転・爆発・脱落を盛り、1飛行${fmt(target)}点超えを狙う実験（今のベスト${fmt(ts.bestScore)}点）`],
      [`1飛行で${fmt(target)}点超えてにゃ。回して壊して盛るにゃ`]);
  }
  for (const [id, target] of [["altitude-30000", 30_000], ["altitude-58000", 58_000]] as const) {
    title(id, ratioScore(ts.maxAltitudeM, target, 44, 46),
      [`冥王星コースでタンク多め・軽量化し、最高高度${fmt(target)}m超えを測る実験`],
      [`${fmt(target)}mより高く行ってにゃ。星に手が届くにゃ`]);
  }
  title("long-flight", ratioScore(ts.longestFlightSec, 90, 44, 46),
    [`タイタン観測帯で風船・扇風機で漂い、1飛行90秒以上を狙う実験（最長${Math.round(ts.longestFlightSec)}秒）`],
    [`90秒以上空にいてにゃ。パラシュートでゆっくり帰るのもありにゃ`]);
  title("fast-clear-30", 66,
    [`月をブースター多め・軽量設計で30秒以内に制覇する実験。爆発物は外して団子を守って`],
    [`30秒以内に制覇してにゃ。速達便にゃ`]);
  for (const [id, target] of [["spin-3", 3], ["spin-king", 10], ["spin-god", 25], ["spin-50", 50]] as const) {
    title(id, ratioScore(stats.maxRotations, target, 44, 46),
      [`左右のエンジンを逆向き横向きにしてトルクを作り、タイタンで長く回って1飛行${target}回転を狙う実験（最大${stats.maxRotations.toFixed(1)}回転）`],
      [`1飛行で${target}回転してにゃ。洗濯機みたいに回るにゃ`]);
  }
  for (const [id, target] of [["boom-flight-3", 3], ["boom-flight-6", 6]] as const) {
    title(id, ratioScore(ts.maxExplosionsFlight, target, 44, 46),
      [`花火・ダイナマイトを合計${target + 2}個、段をずらして置き、1飛行で${target}回爆発させる実験`],
      [`1飛行で${target}回ドカンしてにゃ。連鎖が芸術にゃ`]);
  }
  for (const [id, target] of [["detach-flight-5", 5], ["detach-flight-10", 10]] as const) {
    title(id, ratioScore(ts.maxDetachmentsFlight, target, 44, 46),
      [`ボルトなしで翼・風船を多めに付け、1飛行で${target}回脱落させる実験。バネ接続だとちぎれやすいよ`],
      [`1飛行で${target}回ちぎれてにゃ。空中分解ショーにゃ`]);
  }
  title("fault-flight-3", ratioScore(ts.maxFaultsFlight, 3, 44, 46),
    [`ねこ搭乗で扇風機・エンジン多め、タイタンで長く飛んで1飛行3回故障を狙う実験`],
    [`1飛行で3回故障してにゃ。ねこがボタンを押すにゃ`]);
  for (const [id, target] of [["speed-250", 250], ["speed-450", 450], ["speed-650", 650]] as const) {
    title(id, ratioScore(ts.maxSpeed, target, 44, 46),
      [`冥王星や海王星でブースター+エンジンの軽量設計にし、最高速度${target}m/sを狙う実験（今${fmt(ts.maxSpeed)}m/s）`],
      [`${target}m/sで飛んでにゃ。ほっぺが引っ張られるにゃ`]);
  }
  for (const [id, target] of [["lateral-8000", 8000], ["lateral-15000", 15_000]] as const) {
    title(id, ratioScore(ts.maxLateral, target, 44, 46),
      [`海王星で横向きエンジンを付けて大きく流され、横移動${fmt(target)}mを狙う実験（今${fmt(ts.maxLateral)}m）`],
      [`横に${fmt(target)}m流されてにゃ。風乗りねこにゃ`]);
  }
  title("sideways-finish", 60,
    [`高く飛んで、横向き推力で傾けたまま500m以上で横向き（傾き70〜110度）終了する実験`],
    [`500m以上飛んで横向き（傾き70〜110度）のまま終わってにゃ。寝転がって帰るにゃ`]);
  title("upside-down-finish", 60,
    [`高く飛んで回転させ、500m以上で逆さま（傾き150度以上）のまま終了する実験`],
    [`500m以上飛んで逆さま（傾き150度以上）のまま終わってにゃ。世界が反対にゃ`]);
  title("dive-200", ratioScore(ts.maxDownSpeed, 200, 44, 46),
    [`冥王星で高く上がり、パラシュートなしで真っ逆さまに落ちて落下速度200m/sを狙う実験`],
    [`200m/sで落ちてにゃ。ねこは高い所からでも平気にゃ`]);

  // Thrift / design feats.
  const cheapestPct = ts.cheapestClearRatio > 0 ? Math.round(ts.cheapestClearRatio * 100) : null;
  for (const [id, pct, stageId] of [
    ["cheap-clear-70", 70, "titan"], ["cheap-clear-50", 50, "europa"],
    ["cheap-clear-35", 35, "earthreturn"],
  ] as const) {
    const st = stageOf(stageId);
    const cap = Math.floor(st.budget * pct / 100);
    const score = cheapestPct !== null
      ? 50 + 38 * Math.min(0.99, pct / Math.max(cheapestPct, pct + 1))
      : 58;
    title(id, score,
      [`${label(st)}を予算${pct}%の${cap}円以内で制覇する実験。${STAGE_TIP[st.id]}${cheapestPct !== null ? `（今の最安制覇は予算${cheapestPct}%）` : ""}`],
      [`${label(st)}を${cap}円以内で制覇してにゃ。安さは正義にゃ`], ["budget"]);
  }
  title("small-clear", ts.minClearDesignParts > 0
    ? ratioScore(8, ts.minClearDesignParts, 44, 46) : 58,
    [`月を8パーツ以内で制覇する実験。エンジン・タンク・翼・ノーズだけの最小構成を試してみて${ts.minClearDesignParts > 0 ? `（今の最小制覇${ts.minClearDesignParts}パーツ）` : ""}`],
    [`8パーツ以内で制覇してにゃ。ミニマリストにゃ`]);
  title("big-design", ratioScore(ts.maxDesignParts, 35, 44, 46),
    [`冥王星で35パーツ以上の設計で飛ぶ実験。ボルト・翼・風船など安いパーツで埋めてみて（今の最大${ts.maxDesignParts}パーツ）`],
    [`35パーツ以上積んで飛んでにゃ。巨大建造物にゃ`]);
  title("expensive-design", ratioScore(ts.maxDesignCost, 400, 44, 46),
    [`冥王星でエンジン・タンク多めの400円以上の設計で飛ぶ実験（今の最高${ts.maxDesignCost}円）`],
    [`400円以上の豪華な機体で飛んでにゃ。金ぴかにゃ`]);
  title("sideways-thrust-clear", 70,
    [`横向きプロペラやエンジンを積んだまま小惑星帯を制覇する実験。横移動の微調整に使ってみて`],
    [`横向き推力を1個積んで小惑星帯を制覇してにゃ。カニ歩きにゃ`]);
  title("no-engine-clear", 42,
    [`推力パーツなし（エンジン・ブースター・扇風機・プロペラ・花火なし）、風船と下段ダイナマイトの追い風とバネだけで月を制覇できるか試す実験`],
    [`エンジンなしで制覇してにゃ。風船とドカンで月まで行くにゃ`]);
  title("downward-thrust", 68,
    [`エンジン1個を下向き（↓）に積んで飛ぶ実験。残りの推力で上向きを保てるか測ってみて`],
    [`下向きエンジンを1個積んで飛んでにゃ。逆噴射の夢にゃ`]);
  title("balloon-fleet", 68,
    [`風船を5個以上積んでタイタンを制覇する実験。浮力で観測帯を漂い、割れた後の推力も残して`],
    [`風船5個以上で制覇してにゃ。風船艦隊にゃ`]);

  // Part love: kinds not yet flown, parts not yet carried to a clear,
  // and per-part flight/clear counts.
  const usedKinds = new Set([...stats.partsUsed, ...Object.keys(ts.partFlightCounts)]);
  const missingKinds = PARTS.filter((p) => !usedKinds.has(p.id));
  if (missingKinds.length > 0) {
    const names = missingKinds.slice(0, 3).map((p) => `${p.emoji}${p.name}`).join("・");
    const score = missingKinds.length <= 3 ? 82 : 64;
    title("all-parts", score,
      [`まだ飛んでいない${names}${missingKinds.length > 3 ? `など${missingKinds.length}種` : ""}を積んで飛ぶ実験。1飛行に1種ずつ試してみて`],
      [`${names}を積んで飛んでにゃ。使ったことないパーツは宝物にゃ`]);
    title("parts-15-kinds", score - 4,
      [`まだ飛んでいない${names}を積んで飛ぶ実験。使用パーツの種類を増やしてみて`],
      [`${names}で飛んでにゃ。新しいパーツは楽しいにゃ`]);
  }
  for (const part of PARTS) {
    const affinity = PART_COURSE[part.id];
    if (!affinity) continue;
    const st = stageOf(affinity.stage);
    title(`part-clear-${part.id}`, 80,
      [`${label(st)}に${part.emoji}${part.name}を1個積んで制覇する実験。${affinity.tip}`],
      [`${part.emoji}${part.name}を1個連れて${label(st)}を制覇してにゃ。置いて帰ったら怒るにゃ`]);
  }
  for (const [id, partId, target] of [
    ["firework-lover", "firework", 20], ["duck-lover", "duck", 20],
    ["spring-lover", "spring", 20], ["melon-lover", "melon", 10],
    ["wheel-lover", "wheel", 10],
  ] as const) {
    const part = PART_BY_ID.get(partId)!;
    cumulative(id, partFlights(partId), target,
      [`${part.emoji}${part.name}を積んで、あと${left(partFlights(partId), target)}回飛ぶ実験`],
      [`${part.emoji}${part.name}とあと${left(partFlights(partId), target)}回飛んでにゃ`]);
  }
  for (const [id, partId, target] of [
    ["fridge-master", "fridge", 3], ["magnet-master", "magnet", 3],
    ["parachute-master", "parachute", 3], ["propeller-master", "propeller", 5],
    ["gyro-master", "gyro", 5],
  ] as const) {
    const part = PART_BY_ID.get(partId)!;
    const affinity = PART_COURSE[partId]!;
    const st = stageOf(affinity.stage);
    const remaining = left(partClears(partId), target);
    title(id, remaining === 1 ? 84 : remaining === 2 ? 74 : 64,
      [`${part.emoji}${part.name}を積んで${label(st)}を制覇、あと${remaining}回。${affinity.tip}`],
      [`${part.emoji}${part.name}と一緒にあと${remaining}回制覇してにゃ`]);
  }
  cumulative("dynamite-total-30", ts.partTotalCounts.dynamite ?? 0, 30,
    [`ダイナマイトを多めに積んで、累計30個まであと${left(ts.partTotalCounts.dynamite ?? 0, 30)}個を集める実験`],
    [`ダイナマイトをあと${left(ts.partTotalCounts.dynamite ?? 0, 30)}個積んでにゃ。倉庫がいっぱいにゃ`]);

  // Funny failures: the cat's home turf.
  title("low-flight", 58,
    [`最高高度100m未満で終わる実験。重い冷蔵庫・スイカを積んで推力を弱めてみて`],
    [`100m未満で終わってにゃ。低空飛行も芸術にゃ`]);
  cumulative("low-flight-10", ts.lowFlights, 10,
    [`最高高度100m未満の飛行をあと${left(ts.lowFlights, 10)}回。重くて弱い設計の実験`],
    [`低空飛行をあと${left(ts.lowFlights, 10)}回にゃ。地面が近いのは安心にゃ`]);
  title("ground-flight", 58,
    [`最高高度25m未満で終わる実験。下向き推力や重い荷物で地面と仲良くしてみて`],
    [`25m未満で終わってにゃ。屋根より低いにゃ`]);
  cumulative("ground-flight-5", ts.groundFlights, 5,
    [`最高高度25m未満の飛行をあと${left(ts.groundFlights, 5)}回集める実験`],
    [`地面と仲良しをあと${left(ts.groundFlights, 5)}回にゃ`]);
  title("near-miss", 56,
    [`月まであと少し、目標の90%以上まで行って届かない設計を測る実験。燃料を少しだけ減らしてみて`],
    [`月まであと一歩で引き返してにゃ。惜しいのが一番悔しいにゃ`]);
  cumulative("near-miss-5", ts.nearMissFlights, 5,
    [`目標の90%以上で届かない飛行をあと${left(ts.nearMissFlights, 5)}回。燃料の微調整実験`],
    [`惜しい飛行をあと${left(ts.nearMissFlights, 5)}回にゃ`]);
  title("reached-no-mission", 60,
    [`花火を積んで月に到達する実験。団子は崩れても、到達だけは果たしてみて`],
    [`到達したのに条件未達、をやってにゃ。花火で団子を崩すにゃ`]);
  cumulative("reached-no-mission-10", ts.reachedNoMissionFlights, 10,
    [`到達しても条件未達、をあと${left(ts.reachedNoMissionFlights, 10)}回。条件を1つだけ外す設計の実験`],
    [`到達・未制覇をあと${left(ts.reachedNoMissionFlights, 10)}回にゃ`]);
  title("instant-boom", 64,
    [`ダイナマイトを一番下の段に置く実験。導火線が最短で、発射3秒以内に弾けるはず`],
    [`発射3秒以内にドカンしてにゃ。即ドカンにゃ`]);
  title("chaos-flight", 62,
    [`ねこ搭乗・ダイナマイト入り・ボルトなしバネ接続で、爆発と脱落3回以上と故障を全部起こす実験`],
    [`大混乱ショーをやってにゃ。爆発も脱落も故障も全部にゃ`]);
  title("long-no-clear", 58,
    [`タイタンで風船・扇風機で漂い、75秒以上飛んで制覇しない実験。観測帯の外でゆっくりしてみて`],
    [`75秒以上のんびり飛んで、制覇はしないにゃ。昼寝飛行にゃ`]);
  cumulative("multi-boom-10", ts.multiExplosionFlights, 10,
    [`3回以上爆発する飛行をあと${left(ts.multiExplosionFlights, 10)}回。花火・ダイナマイトを段ずらしで積む実験`],
    [`ドカン3回以上の飛行をあと${left(ts.multiExplosionFlights, 10)}回にゃ`]);

  // ---- fallbacks: replay feats, so there is always something real
  // to suggest even when every title, medal and top rank is done.
  const cur = eff.progress.get(input.stage.id);
  const bestScore = Math.max(cur?.bestScore ?? 0, input.score);
  const scoreTarget = Math.ceil((bestScore + 1000) / 500) * 500;
  push({
    target: "fallback-best-score", groups: ["fallback-score"], score: 28,
    exp: [`${label(input.stage)}で回転・爆発・脱落を盛り、自己ベスト超えの${fmt(scoreTarget)}点を狙う実験`],
    chal: [`${label(input.stage)}で${fmt(scoreTarget)}点超えてにゃ。盛れるだけ盛るにゃ`],
  });
  push({
    target: "fallback-pluto-replay", groups: ["fallback-clean", "budget"], score: 26,
    exp: [`冥王星を399円以内・ねこ搭乗・脱落爆発0回・回転2回以下で再現する実験。ボルトで固めて惰性でそっと`],
    chal: [`冥王星を399円以内で無傷で制覇してにゃ。手紙は丁寧に届けるにゃ`],
  });
  push({
    target: "fallback-spin-reach", groups: ["fallback-spin"], score: 24,
    exp: [`タイタンで左右エンジンを逆向き横向きにし、回転10回以上しながら到達する実験`],
    chal: [`10回転以上しながら到達してにゃ。目が回っても届くにゃ`],
  });
  push({
    target: "fallback-cheap-clean", groups: ["fallback-budget", "budget"], score: 25,
    exp: [`月を98円以内・脱落爆発0回・回転1.5回以下で制覇する実験。削れるパーツを探してみて`],
    chal: [`月を98円以内で無傷で制覇してにゃ。団子も財布も守るにゃ`],
  });
  return goals;
}

/**
 * Pick one goal: near the top score, avoiding recently shown targets
 * and (for the second slot) the first slot's target and groups, with
 * relaxation tiers so a short remaining list never goes blank.
 */
function pickPostGoal(
  goals: PostGoal[], seed: number,
  avoid: string[], excludeTargets: Set<string>, excludeGroups: Set<string>,
): PostGoal | null {
  if (goals.length === 0) return null;
  const sorted = [...goals].sort((a, b) =>
    b.score - a.score || a.target.localeCompare(b.target));
  const recent = (g: PostGoal) =>
    avoid.includes(`post-exp-${g.target}`) || avoid.includes(`post-chal-${g.target}`);
  const tiers = [
    sorted.filter((g) => !recent(g) && !excludeTargets.has(g.target)
      && !g.groups.some((gr) => excludeGroups.has(gr))),
    sorted.filter((g) => !recent(g) && !excludeTargets.has(g.target)),
    sorted.filter((g) => !excludeTargets.has(g.target)),
    sorted,
  ];
  const tier = tiers.find((t) => t.length > 0) ?? sorted;
  const top = tier[0]!.score;
  const pool = tier.filter((g) => g.score >= top - 18).slice(0, 8);
  return pool[Math.abs(seed) % pool.length] ?? tier[0]!;
}

export function buildAdvice(input: AdviceInput, avoidIds: string[] = []): Advice[] {
  const { stage, design } = input;
  const count = (id: string) => design.filter((p) => p.partId === id).length;
  const name = (id: string) => PART_BY_ID.get(id)?.name ?? id;
  const mass = designMass(design);
  const twr = mass > 0 ? designThrust(design) / (mass * 9.8) : 0;
  const { offset } = designBalance(design);
  const reach = input.maxAlt / stage.targetAlt;
  const reachPct = Math.round(reach * 100);
  const remain = stage.budget - input.cost;
  const engines = count("engine");
  const boosters = count("booster");
  const tanks = count("tank");
  const balloons = count("balloon");
  const wings = count("wing");
  const bolts = count("bolt");
  const explosives = count("dynamite") + count("firework");
  const heavy = count("fridge") + count("melon");
  const sideThrust = design.filter((p) => {
    const d = PART_BY_ID.get(p.partId);
    return d && d.thrust > 0 && p.dir !== 0;
  }).length;
  const seed = Math.round(input.maxAlt) + Math.round(input.duration * 13)
    + input.cost * 7 + input.detachments * 31 + input.explosions * 17
    + Math.round(input.rotations * 10);

  // ---------------------------------------------------------- main fix
  const main: Candidate[] = [];
  if (input.reached && !input.missionClear) {
    // Reached the planet but not the mission: the fix is about the
    // condition, not more altitude.
    const failed = input.failedChecks.map((c) => `${c.label}（${c.detail}）`).join("、");
    const missionFix: Record<string, string[]> = {
      moon: [
        `団子が崩れた原因は${failed}。花火・ダイナマイトを外し、左右対称＋翼で回転を抑えよう`,
        `月には着いた。あとは穏やかに。爆発物を減らして、推力を重心の真下にそろえてみて`,
      ],
      mars: [
        `横に流れすぎた（${failed}）。推力の中心を重心に重ね、翼を増やすと真っ直ぐ飛ぶよ`,
        `標本瓶が埋まった。横向き推力をなくし、左右対称を徹底してみて`,
      ],
      venus: [
        `雲層を速く突っ切った（${failed}）。風船・扇風機で雲層をゆっくり登る区間を作ろう`,
        `標本が採れなかった。エンジンを減らすか風船を増やして、雲層では速度を落としてみて`,
      ],
      mercury: [
        `到達が遅かった（${failed}）。ブースターを増やして初速を上げ、重いパーツを外そう`,
        `荷物が焦げた。軽量化＋ブースター多めで一気に駆け上がる設計にしてみて`,
      ],
      jupiter: [
        `渦に乗り切れなかった（${failed}）。片側に扇風機や横向きエンジンを付けて、傾きながら登ろう`,
        `大赤斑に乗れなかった。回転を作るパーツを足しつつ、上昇推力も残すのがコツだよ`,
      ],
      saturn: [
        `輪ゲートを外した（${failed}）。横向き推力で横位置を窓に寄せる調整をしてみて`,
        `すき間をくぐれなかった。ゲート高度での横位置を実況で確認し、流れ方を設計で変えよう`,
      ],
      uranus: [
        `到達時の姿勢が合わなかった（${failed}）。回転する設計にして、横向きで届く確率を上げよう`,
        `挨拶の姿勢が惜しかった。回転速度を変えると到達時の傾きも変わるよ`,
      ],
      neptune: [
        `横移動が足りなかった（${failed}）。横向きエンジンを付けて大きく流されながら登ろう`,
        `風に乗れなかった。まっすぐ飛ぶ設計を崩して、横の流れを作ってみて`,
      ],
      pluto: [
        `手紙の届け方が惜しかった（${failed}）。ねこを乗せ、ボルトで固め、到達時は惰性でそっと近づこう`,
        `ハートに届いたけど条件未達。爆発物を外し、速度を落として穏やかに到達してみて`,
      ],
      hanabi: [
        `花火の帯が足りなかった（${failed}）。花火は上段ほど遅く弾ける。低・中・高の帯に合わせて置く段を分けよう`,
        `花火大会は段取りが命。下段の花火は低く、上段の花火は高く弾ける配置にしてみて`,
      ],
      asteroid: [
        `回収が足りなかった（${failed}）。プロペラを横向きに付けて鉄くずへ寄せよう。磁石があると回収範囲が広がるよ`,
        `鉄くずの横位置を覚えて、流れ方を設計で変えよう。横推力の微調整が鍵だよ`,
      ],
      europa: [
        `標本が溶けかけた（${failed}）。冷蔵庫を積むと熱の蓄積がゆっくりになる。重い分はエンジンとタンクで補おう`,
        `冷蔵庫なしなら熱い帯を速く抜ける設計に。ただし到達速度は穏やかに、が両立の工夫だよ`,
      ],
      titan: [
        `ホバリングが足りなかった（${failed}）。風船・扇風機・プロペラで観測帯の速度を落とし、漂う時間を作ろう`,
        `観測帯では推力を弱めるのがコツ。浮力で支えて、ゆっくり登る区間を長くしてみて`,
      ],
      comet: [
        `氷壁を越えられなかった（${failed}）。ダイナマイト・花火は上段ほど遅く爆発する。壁の手前で弾ける段に置こう`,
        `壁を壊すのが難しければ、横向き推力で大きく回り込む作戦もあるよ`,
      ],
      earthreturn: [
        `帰還が速すぎた（${failed}）。パラシュートを2個積むと落下速度がぐっと落ちるよ`,
        `パラシュートは落下時に開く。ねこを乗せて、帰還ゲートを穏やかにくぐろう`,
      ],
    };
    main.push({
      id: `main-mission-${stage.id}`, priority: 100,
      variants: missionFix[stage.id] ?? [
        `到達したけどミッション未達（${failed}）。条件：${stage.mission.condition}。${stage.mission.hint}`,
      ],
    });
  } else if (input.missionClear) {
    if (input.nextStage) {
      const nx = input.nextStage;
      main.push({
        id: "main-next-stage", priority: 90,
        variants: [
          `次は${nx.emoji}${nx.name}「${nx.mission.title}」（${fmt(nx.targetAlt)}m）。条件は${nx.mission.condition}。予算+${nx.budget - stage.budget}円で設計を作り替えよう`,
          `${nx.name}の物語：${nx.mission.story} 条件は${nx.mission.condition}だよ`,
          `この設計を土台に${nx.name}へ。距離は約${(nx.targetAlt / stage.targetAlt).toFixed(1)}倍、燃料性能も上がるから、まずは同じ設計で飛ばして差を測ってみて`,
        ],
      });
    } else {
      main.push({
        id: "main-all-clear", priority: 90,
        variants: [
          `全コース制覇！次は残予算${remain}円をさらに削って、安く美しく飛ぶ設計を極めてみて`,
          `太陽系制覇おめでとう！今度はスコア狙い。回転・脱落・爆発を盛ると点が伸びるよ（今${fmt(input.score)}点）`,
        ],
      });
    }
    if (remain >= stage.budget * 0.25) {
      main.push({
        id: "main-trim-budget", priority: 70,
        variants: [
          `予算が${remain}円も余ってる。パーツを減らして同じ到達ができればランクが上がるよ`,
          `${input.cost}円で到達は立派。次は${Math.max(60, Math.round(input.cost * 0.8))}円以内クリアを目指してみて`,
        ],
      });
    }
    if (input.detachments >= 3 || input.explosions >= 2) {
      main.push({
        id: "main-clean-clear", priority: 65,
        variants: [
          `到達はしたけど脱落${input.detachments}・爆発${input.explosions}。ボルトを足して無傷クリアを狙うとランクが上がるよ`,
          `次は「壊れずに到達」が目標。接続部にボルト（3円）を${Math.max(2, bolts + 2)}個置いてみて`,
        ],
      });
    }
  } else {
    if (twr < 1.05) {
      main.push({
        id: "main-twr", priority: 100,
        variants: [
          `推力比${twr.toFixed(2)}は重さ${mass}に対して力不足。${heavy > 0 ? `重い${count("fridge") > 0 ? "冷蔵庫" : "スイカ"}を外すか、` : ""}エンジン（20円）を足して推力比1.6以上を目指して`,
          `重さ${mass}に推力が負けてる。エンジン${engines}個→${engines + 1}個にするか、重いパーツを${heavy > 0 ? `${heavy}個` : "1個"}減らしてみて`,
          `まず浮くことが大事。推力比${twr.toFixed(2)}→1.5以上にすれば景色が変わるよ`,
        ],
      });
    }
    if (offset !== null && Math.abs(offset) > 0.9) {
      const side = offset > 0 ? "右" : "左";
      main.push({
        id: "main-balance", priority: 95,
        variants: [
          `推力が重心より${side}に${Math.abs(offset).toFixed(1)}マス偏ってる。エンジンを重心の真下か、左右対称に置き直してみて`,
          `${side}寄りの推力で回されちゃう配置。${side}のエンジンを1マス中央へ寄せるか、反対側にも同じ推力を足して`,
          `バランスメーターの橙（推力）と白（重心）を重ねるのが近道。今は${Math.abs(offset).toFixed(1)}マスずれてるよ`,
        ],
      });
    }
    if (reach >= 0.85) {
      main.push({
        id: "main-so-close", priority: 92,
        variants: [
          `${stage.name}まであと${fmt(stage.targetAlt - input.maxAlt)}m（到達率${reachPct}%）！燃料タンク1個（11円）か風船1個（6円）の追加で届く距離だよ`,
          `あと少し！到達率${reachPct}%。重いパーツを1個外すか、ブースターを1個足すか、どちらかで超えられそう`,
          `惜しい、${fmt(input.maxAlt)}m。設計はほぼ正解。あとは運と微調整——同じ設計でもう1回でも届くかも`,
        ],
      });
    }
    if (input.detachments >= 4 && bolts < 2) {
      main.push({
        id: "main-bolts", priority: 88,
        variants: [
          `脱落${input.detachments}回は多すぎ。接続部にボルト（3円）を置くとちぎれにくくなる。今ボルトは${bolts}個だよ`,
          `機体がバラバラになって推力が逃げてる。エンジン周りにボルトを${bolts + 3}個まで増やしてみて`,
        ],
      });
    }
    if (input.thrustEndAt > 0 && input.duration > 0
      && input.thrustEndAt < input.duration * 0.55 && reach < 0.85) {
      main.push({
        id: "main-fuel-out", priority: 86,
        variants: [
          `燃料が${input.thrustEndAt.toFixed(0)}秒で切れて、残りは惰性だった。燃料タンク（今${tanks}個）を増やすとエンジン全部の燃焼が伸びるよ`,
          `息切れが早い。タンク1個でエンジンの燃焼が約${(4 * stage.fuelMul).toFixed(0)}秒伸びるから、${tanks + 2}個体制を試してみて`,
          `推力が止まったのが${input.thrustEndAt.toFixed(0)}秒地点。エンジンを増やすよりタンクを増やす方が遠くへ行けることが多いよ`,
        ],
      });
    }
    if (input.explosions >= 3 && explosives >= 2) {
      main.push({
        id: "main-explosions", priority: 80,
        variants: [
          `爆発${input.explosions}回。${count("dynamite") > 0 ? `ダイナマイト${count("dynamite")}個` : `花火${count("firework")}個`}は本体から離して置くか、1個減らしてみて`,
          `爆発で吹っ飛ぶのは楽しいけど方向が運任せ。爆発物を下の方に置くと上向きの追い風になるよ`,
        ],
      });
    }
    if (input.rotations >= 6 && wings < 2) {
      main.push({
        id: "main-spin", priority: 78,
        variants: [
          `${input.rotations.toFixed(1)}回転は回りすぎ。翼を左右対称に2枚付けると姿勢が安定しやすいよ（今${wings}枚）`,
          `ぐるぐる回って推力が逃げてる。翼+ノーズで空気の力に手伝ってもらおう`,
        ],
      });
    }
    if (sideThrust >= 2) {
      main.push({
        id: "main-side-thrust", priority: 76,
        variants: [
          `横向き・下向きの推力パーツが${sideThrust}個ある。矢印の向きを確認して、基本は全部「↑」にしてみて`,
          `推力の向きがバラバラだと回転の元。回転スコア狙いでなければ上向きに統一がおすすめ`,
        ],
      });
    }
    if (balloons >= 3 && reach < 0.6) {
      main.push({
        id: "main-balloons-pop", priority: 72,
        variants: [
          `風船${balloons}個は高い所で割れちゃう。エンジンと組み合わせて、割れた後も登れる設計にしてみて`,
          `浮力頼みは序盤だけ。風船を2個減らして、その予算で燃料タンクを足すと後半が伸びるよ`,
        ],
      });
    }
    if (engines + boosters >= 5 && tanks <= 1) {
      main.push({
        id: "main-tank-shortage", priority: 74,
        variants: [
          `エンジン系${engines + boosters}個に対してタンク${tanks}個はアンバランス。タンクを足すと全部が長く燃えるよ`,
          `推力は十分、燃料が足りないタイプ。エンジン1個をタンク2個に替えてみて`,
        ],
      });
    }
    if (remain >= 30) {
      main.push({
        id: "main-use-budget", priority: 68,
        variants: [
          `予算が${remain}円余ってる。エンジン（20円）+タンク（11円）でちょうど使い切れるよ`,
          `残り${remain}円はもったいない。ブースター（16円）や風船（6円）で底上げしてみて`,
        ],
      });
    }
    if (count("fan") >= 2 && reach < 0.5) {
      main.push({
        id: "main-fans-weak", priority: 66,
        variants: [
          `扇風機${count("fan")}台は長く回るけど推力が弱い。1台をエンジンに替えると加速が変わるよ`,
          `扇風機は補助役。主力はエンジン+タンクに任せてみて`,
        ],
      });
    }
    if (!input.hasCat) {
      main.push({
        id: "main-cat", priority: 40,
        variants: [
          `ねこを乗せると+300点で、搭乗中の感想も聞けるよ（12円）`,
          `パイロット不在。ねこ（12円）を乗せると故障イベントも増えてスコアが伸びやすい`,
        ],
      });
    }
    main.push({
      id: "main-generic", priority: 30,
      variants: [
        `到達率${reachPct}%。推力比${twr.toFixed(2)}・重さ${mass}は悪くない。ブースターを下段に足して初速を上げてみて`,
        `左右対称+タンク多めが王道。プリセット「まとも号」と見比べて、違いを1つ真似してみて`,
        `エンジン${engines}個・タンク${tanks}個の配分を変えてみて。タンク寄りにすると後半、エンジン寄りにすると序盤が伸びるよ`,
      ],
    });
  }

  // ---------------------------------------------------------- experiment
  const experiments: Candidate[] = [];
  const exp = (id: string, variants: string[], when = true) => {
    if (when) experiments.push({ id, priority: 50, variants });
  };
  exp("exp-balloons", [
    `てっぺんに風船を3個並べて、浮力で序盤を稼ぐ設計を試してみて`,
    `風船+扇風機の「ふわり号」。割れるまでの高度勝負も楽しいよ`,
  ], balloons === 0);
  exp("exp-dynamite", [
    `ダイナマイトを一番下に置いて、爆発の追い風で一気に跳ね上がる設計`,
    `ダイナマイト1個を中心から離して置くと、爆発で回転スコアも稼げる`,
  ], count("dynamite") === 0);
  exp("exp-firework", [
    `花火を左右対称に2個。燃え終わりの「ドカン」が二段ロケットになるかも`,
    `花火を上向きに並べて、最後の弾けで高度を稼ぐ設計`,
  ], count("firework") === 0);
  exp("exp-spring", [
    `一番下にバネを置くと、地面で大跳躍してから飛び立てる`,
    `バネで接続をぐにゃぐにゃにすると、想像を絶する動きが見られる`,
  ], count("spring") === 0);
  exp("exp-wheel", [
    `車輪を付けると倒れても地面を走って距離を稼げる保険になる`,
  ], count("wheel") === 0);
  exp("exp-side-engines", [
    `左右のエンジンを横向きにして、回転スコア狙いの「こま号」にしてみて`,
    `エンジン1個だけ横向き。回りながら登る変な軌道が見られる`,
  ], sideThrust === 0 && engines >= 2);
  exp("exp-booster-row", [
    `下段をブースターで埋める「一発屋号」。初速はすごい、燃料は一瞬`,
  ], boosters <= 1);
  exp("exp-fan-cruise", [
    `扇風機+タンクで長くゆっくり登る「巡航号」。安定感は随一`,
  ], count("fan") === 0);
  exp("exp-bolt-fortress", [
    `接続部をボルトで固めた「要塞号」。脱落ゼロを目指してみて`,
  ], bolts < 3);
  exp("exp-cats", [
    `ねこを3匹乗せると、ボタン押しイベントで何が起きるか分からない`,
  ], count("cat") === 1);
  exp("exp-noses", [
    `ノーズを3個並べて空気抵抗を減らす「流線型号」を試してみて`,
  ], count("nose") <= 1);
  exp("exp-fridge", [
    `冷蔵庫を載せたまま${stage.name}に届くか。重さ26の壁に挑戦`,
  ], count("fridge") === 0 && input.reached);
  exp("exp-duck", [
    `アヒルをてっぺんに。よく跳ねるし、ぶつかると鳴く`,
  ], count("duck") === 0);
  exp("exp-parachute", [
    `パラシュートを積んで、落下をふわりと楽しむ設計。地球帰還コースの必需品だよ`,
  ], count("parachute") === 0);
  exp("exp-propeller", [
    `プロペラを横向きに。横移動の微調整ができて、ゲートや回収コースで効くよ`,
  ], count("propeller") === 0);
  exp("exp-gyro", [
    `ジャイロを積むと回転が抑えられて姿勢が安定する。回転少なめ条件の味方だよ`,
  ], count("gyro") === 0);
  exp("exp-magnet", [
    `磁石を積むと近くのパーツを引き寄せ、鉄くずの回収範囲も広がるよ`,
  ], count("magnet") === 0);
  exp("exp-melon", [
    `スイカを積んで、割れずに帰ってこられるか試してみて`,
  ], count("melon") === 0);

  // ---------------------------------------------------------- cat challenge
  const challenges: Candidate[] = [];
  const chal = (id: string, variants: string[], when = true) => {
    if (when) challenges.push({ id, priority: 50, variants });
  };
  const budgetCap = Math.max(60, Math.round(Math.min(input.cost, stage.budget) * 0.75));
  chal("chal-budget", [
    `${budgetCap}円以内で${stage.name}に届いてみせてにゃ`,
    `予算を${budgetCap}円まで削ってクリアにゃ。安さは正義にゃ`,
  ]);
  chal("chal-no-detach", [
    `脱落ゼロで${stage.name}到達にゃ。ボルトの出番にゃ`,
  ], input.detachments > 0);
  chal("chal-no-explosion", [
    `爆発ゼロで到達にゃ。静かなロケットも見てみたいにゃ`,
  ], input.explosions > 0);
  chal("chal-spin-clear", [
    `5回転以上しながら${stage.name}に届いてにゃ。目が回るにゃ`,
  ], input.rotations < 5);
  chal("chal-fridge", [
    `冷蔵庫を載せて${stage.name}到達にゃ。中身はプリンにゃ`,
  ], count("fridge") === 0);
  chal("chal-three-cats", [
    `ねこ3匹で${stage.name}へ。定員オーバーにゃ`,
  ], count("cat") < 3);
  chal("chal-no-cat", [
    `ねこなしで到達にゃ。…寂しいけど認めるにゃ`,
  ], input.hasCat);
  chal("chal-score", [
    `スコア${fmt(input.score + 1000)}点超えにゃ。回転と爆発を盛るにゃ`,
  ]);
  chal("chal-same-design-next", [
    `同じ設計のまま${input.nextStage?.name}に挑んでにゃ`,
  ], input.reached && input.nextStage !== null);
  chal("chal-balloon-high", [
    `風船を5個以上積んで${fmt(stage.targetAlt * 0.3)}m超えにゃ`,
  ], balloons < 5);

  const out: Advice[] = [];
  const mainPick = choose(main, seed, avoidIds);
  if (mainPick) {
    out.push({
      id: mainPick.id, kind: "main", icon: "💡",
      label: input.reached ? "次の目標" : "本命の改善",
      text: pickVariant(mainPick, seed),
    });
  }
  // After the full clear, experiment + challenge quietly aim at real
  // unfinished goals (different targets, recently shown ones avoided);
  // before that they stay the conventional playful suggestions.
  const eff = effectivePostgame(input);
  if (eff?.allCleared) {
    const goals = postgameGoals(input, eff);
    const expGoal = pickPostGoal(goals, seed * 3 + 1, avoidIds, new Set(), new Set());
    if (expGoal) {
      out.push({
        id: `post-exp-${expGoal.target}`, kind: "experiment", icon: "🧪",
        label: "実験してみる案",
        text: pickVariant(
          { id: expGoal.target, priority: 0, variants: expGoal.exp }, seed * 3 + 1),
      });
    }
    const chalGoal = pickPostGoal(
      goals, seed * 7 + 2, avoidIds,
      new Set(expGoal ? [expGoal.target] : []),
      new Set(expGoal ? expGoal.groups : []),
    );
    if (chalGoal) {
      out.push({
        id: `post-chal-${chalGoal.target}`, kind: "challenge", icon: "😼",
        label: "ねこの無茶振り",
        text: pickVariant(
          { id: chalGoal.target, priority: 0, variants: chalGoal.chal }, seed * 7 + 2),
      });
    }
    return out;
  }
  const expPick = choose(experiments, seed * 3 + 1, avoidIds);
  if (expPick) {
    out.push({
      id: expPick.id, kind: "experiment", icon: "🧪",
      label: "実験してみる案", text: pickVariant(expPick, seed * 3 + 1),
    });
  }
  const chalPick = choose(challenges, seed * 7 + 2, avoidIds);
  if (chalPick) {
    out.push({
      id: chalPick.id, kind: "challenge", icon: "😼",
      label: "ねこの無茶振り", text: pickVariant(chalPick, seed * 7 + 2),
    });
  }
  return out;
}

// ------------------------------------------------------------ clear rank
export interface ClearRank {
  rank: "S" | "A" | "B" | "C";
  points: number;
  reasons: string[];
}

/** Rank a clear by thrift and cleanliness, so replays have a goal. */
export function clearRank(input: AdviceInput): ClearRank {
  const remain = input.stage.budget - input.cost;
  const remainRatio = Math.max(0, remain / input.stage.budget);
  // Base 10 for clearing at all; thrift and cleanliness make the rank.
  // A clean, stable, cat-aboard clear is 75 before thrift, so S (>=82)
  // needs roughly 30% of the budget left over too.
  let points = 10 + Math.round(remainRatio * 25);
  const reasons: string[] = [`残予算${remain}円`];
  if (input.detachments === 0) { points += 25; reasons.push("脱落なし"); }
  else if (input.detachments <= 1) { points += 15; reasons.push(`脱落${input.detachments}回`); }
  else if (input.detachments <= 3) points += 7;
  const explosionCourse = input.stage.id === "hanabi" || input.stage.id === "comet";
  if (explosionCourse) { points += 20; reasons.push("爆発を活かした"); }
  else if (input.explosions === 0) { points += 20; reasons.push("爆発なし"); }
  else if (input.explosions <= 1) { points += 10; reasons.push(`爆発${input.explosions}回`); }
  if (input.rotations <= 2) { points += 15; reasons.push("安定飛行"); }
  else if (input.rotations <= 5) points += 7;
  if (input.hasCat) { points += 5; reasons.push("ねこ搭乗"); }
  if (remainRatio >= 0.3) reasons.push("節約上手");
  const rank = points >= 82 ? "S" : points >= 65 ? "A" : points >= 48 ? "B" : "C";
  return { rank, points, reasons: reasons.slice(0, 3) };
}
