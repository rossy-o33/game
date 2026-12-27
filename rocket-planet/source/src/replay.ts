// Replay systems: the daily challenge and collectible titles.
// Medals live on stage progress (server); titles are derived from the
// lifetime stats + progress the server returns, so they can never drift
// out of sync with the records.

import { PARTS, type StageDef } from "./game";

export interface PlayerStats {
  totalExplosions: number;
  maxRotations: number;
  partsUsed: string[];
  dailyStreak: number;
  dailyBestStreak: number;
  dailyDoneCount: number;
  dailyLastDate: string;
}

export interface StageProgressLike {
  stageId: string;
  missionCleared: boolean;
  medalClean: boolean;
  medalThrifty: boolean;
  bestRankPoints: number;
}

/** Today's date in Japan (the player's timezone), YYYY-MM-DD. */
export function todayJst(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Tokyo", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(now);
}

function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export type DailyKind = "thrifty" | "spin" | "clean" | "cat" | "blast";

export interface DailyChallenge {
  date: string;
  stageId: string;
  kind: DailyKind;
  label: string;
}

const NO_EXPLOSION_STAGES = new Set(["moon", "neptune", "pluto", "europa", "earthreturn"]);
const EXPLOSION_STAGES = new Set(["hanabi", "comet"]);

/**
 * One small extra condition per day, decided by the date. The stage is
 * picked from the courses the player has unlocked, and the condition is
 * filtered so it never contradicts that course's mission.
 */
export function dailyChallengeFor(date: string, unlocked: StageDef[]): DailyChallenge | null {
  if (unlocked.length === 0) return null;
  const h = hashStr(date);
  const stage = unlocked[h % unlocked.length]!;
  const kinds: DailyKind[] = ["thrifty", "spin", "clean", "cat"];
  if (!NO_EXPLOSION_STAGES.has(stage.id)) kinds.push("blast");
  const kind = kinds[Math.floor(h / 7) % kinds.length]!;
  const name = stage.group === "extra" ? stage.shortName : stage.name;
  const label = {
    thrifty: `${name}を予算80%以下で制覇`,
    spin: `${name}を回転3回以上で制覇`,
    clean: EXPLOSION_STAGES.has(stage.id)
      ? `${name}を脱落0回で制覇`
      : `${name}を脱落・爆発0回で制覇`,
    cat: `${name}をねこ搭乗で制覇`,
    blast: `${name}を爆発2回以上で制覇`,
  }[kind];
  return { date, stageId: stage.id, kind, label };
}

export interface DailyFlightResult {
  stageId: string;
  missionClear: boolean;
  cost: number;
  rotations: number;
  detachments: number;
  explosions: number;
  hasCat: boolean;
}

export function evaluateDaily(
  challenge: DailyChallenge | null,
  stage: StageDef,
  result: DailyFlightResult,
): boolean {
  if (!challenge || !result.missionClear || result.stageId !== challenge.stageId) return false;
  switch (challenge.kind) {
    case "thrifty": return result.cost <= stage.budget * 0.8;
    case "spin": return result.rotations >= 3;
    case "clean":
      return EXPLOSION_STAGES.has(stage.id)
        ? result.detachments === 0
        : result.detachments === 0 && result.explosions === 0;
    case "cat": return result.hasCat;
    case "blast": return result.explosions >= 2;
  }
}

// ---------------------------------------------------------------- titles

export interface TitleStats {
  missionClearFlights: number;
  reachedFlights: number;
  reachedNoMissionFlights: number;
  distinctStagesFlown: number;
  distinctStagesReached: number;
  distinctStagesMissionCleared: number;
  totalScore: number;
  bestScore: number;
  maxAltitudeM: number;
  bestReachRatio: number;
  totalDurationSec: number;
  longestFlightSec: number;
  fastestClearSec: number;
  totalRotations: number;
  totalExplosions: number;
  totalDetachments: number;
  totalFaults: number;
  maxDetachmentsFlight: number;
  maxExplosionsFlight: number;
  maxFaultsFlight: number;
  explosionFlights: number;
  multiExplosionFlights: number;
  detachFlights: number;
  faultFlights: number;
  cleanFlights: number;
  cleanClearFlights: number;
  noDetachClearFlights: number;
  noExplosionClearFlights: number;
  catFlights: number;
  catClearFlights: number;
  noCatClearFlights: number;
  partFlightCounts: Record<string, number>;
  partClearCounts: Record<string, number>;
  partTotalCounts: Record<string, number>;
  partMaxInClear: Record<string, number>;
  maxDesignParts: number;
  minClearDesignParts: number;
  maxDesignCost: number;
  cheapestClearRatio: number;
  cheapestClearCost: number;
  maxSpeed: number;
  maxDownSpeed: number;
  maxLateral: number;
  sidewaysFinishes: number;
  upsideDownFinishes: number;
  instantExplosionFlights: number;
  lowFlights: number;
  groundFlights: number;
  nearMissFlights: number;
  chaosFlights: number;
  longNoClearFlights: number;
  sidewaysThrustClearFlights: number;
  downwardThrustFlights: number;
  noEngineClearFlights: number;
  stageFlightCounts: Record<string, number>;
  stageClearCounts: Record<string, number>;
}

export const EMPTY_TITLE_STATS: TitleStats = {
  missionClearFlights: 0, reachedFlights: 0, reachedNoMissionFlights: 0,
  distinctStagesFlown: 0, distinctStagesReached: 0, distinctStagesMissionCleared: 0,
  totalScore: 0, bestScore: 0, maxAltitudeM: 0, bestReachRatio: 0,
  totalDurationSec: 0, longestFlightSec: 0, fastestClearSec: 0,
  totalRotations: 0, totalExplosions: 0, totalDetachments: 0, totalFaults: 0,
  maxDetachmentsFlight: 0, maxExplosionsFlight: 0, maxFaultsFlight: 0,
  explosionFlights: 0, multiExplosionFlights: 0, detachFlights: 0, faultFlights: 0,
  cleanFlights: 0, cleanClearFlights: 0, noDetachClearFlights: 0, noExplosionClearFlights: 0,
  catFlights: 0, catClearFlights: 0, noCatClearFlights: 0,
  partFlightCounts: {}, partClearCounts: {}, partTotalCounts: {}, partMaxInClear: {},
  maxDesignParts: 0, minClearDesignParts: 0, maxDesignCost: 0,
  cheapestClearRatio: 0, cheapestClearCost: 0,
  maxSpeed: 0, maxDownSpeed: 0, maxLateral: 0,
  sidewaysFinishes: 0, upsideDownFinishes: 0, instantExplosionFlights: 0,
  lowFlights: 0, groundFlights: 0, nearMissFlights: 0, chaosFlights: 0,
  longNoClearFlights: 0, sidewaysThrustClearFlights: 0,
  downwardThrustFlights: 0, noEngineClearFlights: 0,
  stageFlightCounts: {}, stageClearCounts: {},
};

export interface TitleDef {
  id: string;
  category: string;
  icon: string;
  name: string;
  desc: string;
  achieved: boolean;
  progress: string;
}

const fmt = (n: number) => Math.round(n).toLocaleString("ja-JP");

/**
 * Collectible titles, derived from lifetime stats + progress + the
 * all-flights aggregates, so anything the records already prove is
 * granted retroactively. Unachieved titles keep their condition as the
 * hint and show current progress.
 */
export interface PlayTitleStats {
  stamps: string[];
  stampTotal: number;
  gachaClears: number;
  ghostWins: number;
}

export function titlesFor(
  stats: PlayerStats,
  progress: StageProgressLike[],
  totalFlights: number,
  stages: StageDef[],
  ts: TitleStats = EMPTY_TITLE_STATS,
  play?: PlayTitleStats,
): TitleDef[] {
  const planets = stages.filter((st) => st.group === "planet");
  const extras = stages.filter((st) => st.group === "extra");
  const cleared = (id: string) =>
    (progress.find((p) => p.stageId === id)?.missionCleared ?? false)
    || (ts.stageClearCounts[id] ?? 0) > 0;
  const planetClears = planets.filter((st) => cleared(st.id)).length;
  const extraClears = extras.filter((st) => cleared(st.id)).length;
  const cleanMedals = progress.filter((p) => p.medalClean).length;
  const thriftyMedals = progress.filter((p) => p.medalThrifty).length;
  const totalMedals = planetClears + extraClears + cleanMedals + thriftyMedals;
  const sRanks = progress.filter((p) => p.bestRankPoints >= 82).length;
  const aRanks = progress.filter((p) => p.bestRankPoints >= 65).length;
  const partsUsed = new Set([...stats.partsUsed, ...Object.keys(ts.partFlightCounts)]).size;
  const partFlights = (id: string) => ts.partFlightCounts[id] ?? 0;
  const partClears = (id: string) => ts.partClearCounts[id] ?? 0;
  const partTotal = (id: string) => ts.partTotalCounts[id] ?? 0;
  const boomTotal = Math.max(stats.totalExplosions, ts.totalExplosions);
  const cheapestPct = ts.cheapestClearRatio > 0 ? Math.round(ts.cheapestClearRatio * 100) : null;

  const titles: TitleDef[] = [];
  const t = (
    category: string, id: string, icon: string, name: string, desc: string,
    achieved: boolean, progressText: string,
  ) => { titles.push({ id, category, icon, name, desc, achieved, progress: progressText }); };

  // ---- 飛行と到達 ----
  const C1 = "🚀 飛行と到達";
  t(C1, "first-flight", "🚀", "初飛行", "初めてロケットを飛ばす", totalFlights >= 1, `${totalFlights}回飛行`);
  t(C1, "flights-10", "🛫", "常連パイロット", "10回飛行する", totalFlights >= 10, `${totalFlights}回飛行`);
  t(C1, "flights-25", "🧑‍🚀", "ベテラン工作員", "25回飛行する", totalFlights >= 25, `${totalFlights}回飛行`);
  t(C1, "flights-50", "🏭", "ロケット工場長", "50回飛行する", totalFlights >= 50, `${totalFlights}回飛行`);
  t(C1, "flights-100", "💯", "百戦錬磨", "100回飛行する", totalFlights >= 100, `${totalFlights}回飛行`);
  t(C1, "flights-200", "🌌", "宇宙の住人", "200回飛行する", totalFlights >= 200, `${totalFlights}回飛行`);
  t(C1, "first-reach", "🎯", "初到達", "どこかの目的地に本体が到達する", ts.reachedFlights >= 1, `到達${ts.reachedFlights}回`);
  t(C1, "reach-5-stages", "🗺️", "惑星めぐり", "5つのコースに到達する", ts.distinctStagesReached >= 5, `${ts.distinctStagesReached}コース到達`);
  t(C1, "reach-10-stages", "🧭", "太陽系ツアラー", "10のコースに到達する", ts.distinctStagesReached >= 10, `${ts.distinctStagesReached}コース到達`);
  t(C1, "reach-all-stages", "🌠", "全コース到達", "全15コースに到達する", ts.distinctStagesReached >= 15, `${ts.distinctStagesReached}/15コース`);
  t(C1, "altitude-10000", "☁️", "雲の上", "最高高度10,000mを超える", ts.maxAltitudeM >= 10000, `最高${fmt(ts.maxAltitudeM)}m`);
  t(C1, "altitude-30000", "🛰️", "成層圏の向こう", "最高高度30,000mを超える", ts.maxAltitudeM >= 30000, `最高${fmt(ts.maxAltitudeM)}m`);
  t(C1, "altitude-58000", "🤎", "冥王星の高さ", "最高高度58,000mを超える", ts.maxAltitudeM >= 58000, `最高${fmt(ts.maxAltitudeM)}m`);
  t(C1, "score-10000", "⭐", "スコアハンター", "1飛行で10,000点を超える", ts.bestScore >= 10000, `ベスト${fmt(ts.bestScore)}点`);
  t(C1, "score-25000", "🌟", "スコアマスター", "1飛行で25,000点を超える", ts.bestScore >= 25000, `ベスト${fmt(ts.bestScore)}点`);
  t(C1, "total-score-500000", "🏦", "スコア大富豪", "累計スコア500,000点", ts.totalScore >= 500000, `累計${fmt(ts.totalScore)}点`);
  t(C1, "long-flight", "⏳", "長距離ランナー", "1飛行で90秒以上飛ぶ", ts.longestFlightSec >= 90, `最長${Math.round(ts.longestFlightSec)}秒`);
  t(C1, "total-time-3600", "🕰️", "空のベテラン", "累計飛行時間3,600秒", ts.totalDurationSec >= 3600, `累計${fmt(ts.totalDurationSec)}秒`);

  // ---- 制覇とコース ----
  const C2 = "🏆 制覇とコース";
  for (const st of stages) {
    t(C2, `clear-${st.id}`, st.emoji, `${st.shortName}制覇者`,
      `「${st.mission.title}」を制覇する`, cleared(st.id),
      `制覇${ts.stageClearCounts[st.id] ?? 0}回・飛行${ts.stageFlightCounts[st.id] ?? 0}回`);
  }
  t(C2, "planet-conqueror", "🪐", "惑星制覇者", "月〜冥王星の9ミッションを制覇", planetClears >= 9, `${planetClears}/9`);
  t(C2, "extra-conqueror", "✨", "外伝制覇者", "外伝6コースをすべて制覇", extraClears >= 6, `${extraClears}/6`);
  t(C2, "all-conqueror", "👑", "完全制覇者", "全15コースを制覇", planetClears + extraClears >= 15, `${planetClears + extraClears}/15`);
  t(C2, "clears-10", "🎖️", "制覇の常連", "ミッション制覇を累計10回", ts.missionClearFlights >= 10, `制覇${ts.missionClearFlights}回`);
  t(C2, "clears-25", "🥇", "制覇職人", "ミッション制覇を累計25回", ts.missionClearFlights >= 25, `制覇${ts.missionClearFlights}回`);
  t(C2, "clears-50", "🏆", "制覇の達人", "ミッション制覇を累計50回", ts.missionClearFlights >= 50, `制覇${ts.missionClearFlights}回`);
  t(C2, "fast-clear-30", "⚡", "速達制覇", "30秒以内にミッション制覇", ts.fastestClearSec > 0 && ts.fastestClearSec <= 30,
    ts.fastestClearSec > 0 ? `最速制覇${ts.fastestClearSec.toFixed(1)}秒` : "まだ制覇なし");

  // ---- 爆発・脱落・故障 ----
  const C3 = "💥 爆発・脱落・故障";
  t(C3, "first-boom", "💥", "初爆発", "初めて爆発する", boomTotal >= 1, `累計${boomTotal}回`);
  t(C3, "boom-10", "🧨", "爆発見習い", "累計爆発10回", boomTotal >= 10, `累計${boomTotal}回`);
  t(C3, "boom-king", "💥", "爆発王", "累計爆発50回", boomTotal >= 50, `累計${boomTotal}回`);
  t(C3, "boom-emperor", "👑", "爆発皇帝", "累計爆発150回", boomTotal >= 150, `累計${boomTotal}回`);
  t(C3, "boom-300", "🌋", "爆発の神様", "累計爆発300回", boomTotal >= 300, `累計${boomTotal}回`);
  t(C3, "boom-flight-3", "🎆", "三連ドカン", "1飛行で3回爆発", ts.maxExplosionsFlight >= 3, `最大${ts.maxExplosionsFlight}回/飛行`);
  t(C3, "boom-flight-6", "🎇", "連鎖爆発アーティスト", "1飛行で6回爆発", ts.maxExplosionsFlight >= 6, `最大${ts.maxExplosionsFlight}回/飛行`);
  t(C3, "detach-total-25", "🧩", "ちぎれ名人", "累計脱落25回", ts.totalDetachments >= 25, `累計${ts.totalDetachments}回`);
  t(C3, "detach-total-100", "🪶", "分解の達人", "累計脱落100回", ts.totalDetachments >= 100, `累計${ts.totalDetachments}回`);
  t(C3, "detach-flight-5", "🍂", "空中分解", "1飛行で5回脱落", ts.maxDetachmentsFlight >= 5, `最大${ts.maxDetachmentsFlight}回/飛行`);
  t(C3, "detach-flight-10", "🌪️", "大分解ショー", "1飛行で10回脱落", ts.maxDetachmentsFlight >= 10, `最大${ts.maxDetachmentsFlight}回/飛行`);
  t(C3, "fault-total-10", "🔧", "故障と友達", "累計故障10回", ts.totalFaults >= 10, `累計${ts.totalFaults}回`);
  t(C3, "fault-total-50", "🛠️", "故障コレクター", "累計故障50回", ts.totalFaults >= 50, `累計${ts.totalFaults}回`);
  t(C3, "fault-flight-3", "⚙️", "故障まみれ", "1飛行で3回故障", ts.maxFaultsFlight >= 3, `最大${ts.maxFaultsFlight}回/飛行`);

  // ---- 回転・速度・姿勢 ----
  const C4 = "🌀 回転・速度・姿勢";
  t(C4, "spin-1", "🌀", "くるり", "1飛行で1回転", stats.maxRotations >= 1, `最大${stats.maxRotations.toFixed(1)}回転`);
  t(C4, "spin-3", "🎠", "メリーゴーラウンド", "1飛行で3回転", stats.maxRotations >= 3, `最大${stats.maxRotations.toFixed(1)}回転`);
  t(C4, "spin-king", "🌀", "回転王", "1飛行で10回転", stats.maxRotations >= 10, `最大${stats.maxRotations.toFixed(1)}回転`);
  t(C4, "spin-god", "🎡", "こまの神様", "1飛行で25回転", stats.maxRotations >= 25, `最大${stats.maxRotations.toFixed(1)}回転`);
  t(C4, "spin-50", "🌪️", "竜巻パイロット", "1飛行で50回転", stats.maxRotations >= 50, `最大${stats.maxRotations.toFixed(1)}回転`);
  t(C4, "spin-total-100", "🔄", "回転の旅人", "累計100回転", ts.totalRotations >= 100, `累計${ts.totalRotations.toFixed(1)}回転`);
  t(C4, "speed-250", "💨", "風乗り", "最高速度250m/s", ts.maxSpeed >= 250, `最高${fmt(ts.maxSpeed)}m/s`);
  t(C4, "speed-450", "🚄", "超特急", "最高速度450m/s", ts.maxSpeed >= 450, `最高${fmt(ts.maxSpeed)}m/s`);
  t(C4, "speed-650", "☄️", "彗星級", "最高速度650m/s", ts.maxSpeed >= 650, `最高${fmt(ts.maxSpeed)}m/s`);
  t(C4, "lateral-8000", "↔️", "横移動の達人", "横移動8,000m", ts.maxLateral >= 8000, `最大${fmt(ts.maxLateral)}m`);
  t(C4, "lateral-15000", "🧭", "大陸横断", "横移動15,000m", ts.maxLateral >= 15000, `最大${fmt(ts.maxLateral)}m`);
  t(C4, "sideways-finish", "🛌", "横向きフィニッシュ", "高く飛んで横向き（傾き70〜110度）で終了", ts.sidewaysFinishes >= 1, `${ts.sidewaysFinishes}回`);
  t(C4, "upside-down-finish", "🙃", "逆さまフィニッシュ", "高く飛んで逆さま（傾き150度以上）で終了", ts.upsideDownFinishes >= 1, `${ts.upsideDownFinishes}回`);
  t(C4, "dive-200", "🪂", "急降下", "落下速度200m/s", ts.maxDownSpeed >= 200, `最大${fmt(ts.maxDownSpeed)}m/s`);

  // ---- 節約・設計・無傷 ----
  const C5 = "💰 節約・設計・無傷";
  t(C5, "cheap-clear-70", "💰", "お得な制覇", "予算70%以下で制覇", cheapestPct !== null && cheapestPct <= 70,
    cheapestPct !== null ? `最安制覇は予算${cheapestPct}%（${ts.cheapestClearCost}円）` : "まだ制覇なし");
  t(C5, "cheap-clear-50", "🪙", "半額制覇", "予算50%以下で制覇", cheapestPct !== null && cheapestPct <= 50,
    cheapestPct !== null ? `最安制覇は予算${cheapestPct}%` : "まだ制覇なし");
  t(C5, "cheap-clear-35", "🎁", "格安の魔術師", "予算35%以下で制覇", cheapestPct !== null && cheapestPct <= 35,
    cheapestPct !== null ? `最安制覇は予算${cheapestPct}%` : "まだ制覇なし");
  t(C5, "clean-clear-1", "🛡️", "無傷制覇", "脱落・爆発なしで制覇", ts.cleanClearFlights >= 1, `${ts.cleanClearFlights}回`);
  t(C5, "clean-clear-10", "✨", "完璧主義者", "脱落・爆発なしで10回制覇", ts.cleanClearFlights >= 10, `${ts.cleanClearFlights}回`);
  t(C5, "no-detach-clear-10", "🔩", "がっちり職人", "脱落なしで10回制覇", ts.noDetachClearFlights >= 10, `${ts.noDetachClearFlights}回`);
  t(C5, "no-boom-clear-10", "🕊️", "平和主義者", "爆発なしで10回制覇", ts.noExplosionClearFlights >= 10, `${ts.noExplosionClearFlights}回`);
  t(C5, "small-clear", "🐜", "ミニマリスト", "8パーツ以下で制覇", ts.minClearDesignParts > 0 && ts.minClearDesignParts <= 8,
    ts.minClearDesignParts > 0 ? `最小制覇${ts.minClearDesignParts}パーツ` : "まだ制覇なし");
  t(C5, "big-design", "🏗️", "巨大建造物", "35パーツ以上の設計で飛ぶ", ts.maxDesignParts >= 35, `最大${ts.maxDesignParts}パーツ`);
  t(C5, "expensive-design", "💎", "豪華絢爛", "400円以上の設計で飛ぶ", ts.maxDesignCost >= 400, `最高${ts.maxDesignCost}円`);
  t(C5, "sideways-thrust-clear", "🦀", "カニ歩き制覇", "横向き推力を積んで制覇", ts.sidewaysThrustClearFlights >= 1, `${ts.sidewaysThrustClearFlights}回`);
  t(C5, "no-engine-clear", "🎈", "エンジンなし制覇", "推力パーツなしで制覇", ts.noEngineClearFlights >= 1, `${ts.noEngineClearFlights}回`);
  t(C5, "downward-thrust", "🕳️", "逆噴射の夢", "下向き推力を積んで飛ぶ", ts.downwardThrustFlights >= 1, `${ts.downwardThrustFlights}回`);

  // ---- パーツ愛 ----
  const C6 = "🧩 パーツ愛";
  t(C6, "parts-15-kinds", "🎨", "パーツコレクター", "15種のパーツで飛ぶ", partsUsed >= 15, `${partsUsed}/${PARTS.length}種`);
  t(C6, "all-parts", "🧩", "全パーツ制覇", `全${PARTS.length}種のパーツで飛ぶ`, partsUsed >= PARTS.length, `${partsUsed}/${PARTS.length}種`);
  for (const part of PARTS) {
    t(C6, `part-clear-${part.id}`, part.emoji, `${part.name}と制覇`,
      `${part.name}を積んでミッション制覇`, partClears(part.id) >= 1,
      `制覇${partClears(part.id)}回・飛行${partFlights(part.id)}回`);
  }
  t(C6, "balloon-fleet", "🎈", "風船艦隊", "風船5個以上を積んで制覇", (ts.partMaxInClear.balloon ?? 0) >= 5,
    `制覇時の風船 最大${ts.partMaxInClear.balloon ?? 0}個`);
  t(C6, "firework-lover", "🎆", "花火師", "花火を積んで20回飛行", partFlights("firework") >= 20, `${partFlights("firework")}回飛行`);
  t(C6, "dynamite-total-30", "💣", "ダイナマイト倉庫", "ダイナマイトを累計30個積む", partTotal("dynamite") >= 30, `累計${partTotal("dynamite")}個`);
  t(C6, "fridge-master", "🧊", "冷蔵庫の守護者", "冷蔵庫を積んで3回制覇", partClears("fridge") >= 3, `制覇${partClears("fridge")}回`);
  t(C6, "magnet-master", "🧲", "磁石使い", "磁石を積んで3回制覇", partClears("magnet") >= 3, `制覇${partClears("magnet")}回`);
  t(C6, "parachute-master", "🪂", "帰還の達人", "パラシュートを積んで3回制覇", partClears("parachute") >= 3, `制覇${partClears("parachute")}回`);
  t(C6, "propeller-master", "🚁", "プロペラ職人", "プロペラを積んで5回制覇", partClears("propeller") >= 5, `制覇${partClears("propeller")}回`);
  t(C6, "gyro-master", "🧭", "安定のジャイロ", "ジャイロを積んで5回制覇", partClears("gyro") >= 5, `制覇${partClears("gyro")}回`);
  t(C6, "duck-lover", "🦆", "アヒル愛好家", "アヒルを積んで20回飛行", partFlights("duck") >= 20, `${partFlights("duck")}回飛行`);
  t(C6, "spring-lover", "🪀", "バネ職人", "バネを積んで20回飛行", partFlights("spring") >= 20, `${partFlights("spring")}回飛行`);
  t(C6, "melon-lover", "🍉", "スイカ割り名人", "スイカを積んで10回飛行", partFlights("melon") >= 10, `${partFlights("melon")}回飛行`);
  t(C6, "wheel-lover", "🛞", "車輪の旅人", "車輪を積んで10回飛行", partFlights("wheel") >= 10, `${partFlights("wheel")}回飛行`);

  // ---- ねこと日替わり ----
  const C7 = "🐱 ねこと日替わり";
  t(C7, "cat-flight-1", "🐱", "ねこと初飛行", "ねこを乗せて飛ぶ", ts.catFlights >= 1, `${ts.catFlights}回`);
  t(C7, "cat-flight-10", "😺", "ねこの相棒", "ねこを乗せて10回飛行", ts.catFlights >= 10, `${ts.catFlights}回`);
  t(C7, "cat-flight-50", "😻", "ねこと宇宙へ", "ねこを乗せて50回飛行", ts.catFlights >= 50, `${ts.catFlights}回`);
  t(C7, "cat-clear-1", "🐾", "ねこと初制覇", "ねこを乗せて制覇", ts.catClearFlights >= 1, `制覇${ts.catClearFlights}回`);
  t(C7, "cat-clear-10", "👑", "ねこ船長", "ねこを乗せて10回制覇", ts.catClearFlights >= 10, `制覇${ts.catClearFlights}回`);
  t(C7, "no-cat-clear", "🤖", "無人飛行", "ねこなしで制覇", ts.noCatClearFlights >= 1, `制覇${ts.noCatClearFlights}回`);
  t(C7, "daily-first", "📅", "日替わりデビュー", "日替わりチャレンジを達成", stats.dailyDoneCount >= 1, `${stats.dailyDoneCount}回達成`);
  t(C7, "daily-regular", "📅", "日替わり常連", "日替わりチャレンジを7回達成", stats.dailyDoneCount >= 7, `${stats.dailyDoneCount}回達成`);
  t(C7, "daily-30", "🗓️", "日替わりマスター", "日替わりチャレンジを30回達成", stats.dailyDoneCount >= 30, `${stats.dailyDoneCount}回達成`);
  t(C7, "daily-streak", "🔥", "連続挑戦者", "日替わりを3日連続達成", stats.dailyBestStreak >= 3, `最高${stats.dailyBestStreak}日連続`);
  t(C7, "daily-streak-7", "🌈", "一週間皆勤", "日替わりを7日連続達成", stats.dailyBestStreak >= 7, `最高${stats.dailyBestStreak}日連続`);

  // ---- メダルとランク ----
  const C8 = "🎖️ メダルとランク";
  t(C8, "medal-1", "🎖️", "初メダル", "メダルを1個集める", totalMedals >= 1, `${totalMedals}個`);
  t(C8, "medal-10", "🏅", "メダル集め", "メダルを10個集める", totalMedals >= 10, `${totalMedals}個`);
  t(C8, "medalist", "🎖️", "メダルコレクター", "メダルを合計30個集める", totalMedals >= 30, `${totalMedals}個`);
  t(C8, "medal-45", "👑", "メダル完全制覇", "全45メダルを集める", totalMedals >= 45, `${totalMedals}/45個`);
  t(C8, "clean-medal-1", "🛡️", "無傷の証", "ノーダメージメダルを1個集める", cleanMedals >= 1, `${cleanMedals}個`);
  t(C8, "clean", "🛡️", "無傷の職人", "ノーダメージメダルを5個集める", cleanMedals >= 5, `${cleanMedals}個`);
  t(C8, "clean-medal-15", "💎", "無傷の伝説", "ノーダメージメダルを15個集める", cleanMedals >= 15, `${cleanMedals}/15個`);
  t(C8, "thrifty-medal-1", "💰", "節約の証", "節約メダルを1個集める", thriftyMedals >= 1, `${thriftyMedals}個`);
  t(C8, "thrifty", "💰", "節約家", "節約メダルを5個集める", thriftyMedals >= 5, `${thriftyMedals}個`);
  t(C8, "thrifty-medal-15", "🏦", "節約の伝説", "節約メダルを15個集める", thriftyMedals >= 15, `${thriftyMedals}/15個`);
  t(C8, "s-rank", "🏅", "Sランク職人", "どこかでSランク制覇", sRanks >= 1, `Sランク${sRanks}コース`);
  t(C8, "s-collector", "🌟", "Sコレクター", "5コースでSランク制覇", sRanks >= 5, `Sランク${sRanks}コース`);
  t(C8, "s-all", "🌠", "Sの伝説", "全15コースでSランク制覇", sRanks >= 15, `Sランク${sRanks}/15コース`);
  t(C8, "a-ranks-10", "🥈", "Aランク常連", "10コースでAランク以上", aRanks >= 10, `A以上${aRanks}コース`);

  // ---- 笑える失敗 ----
  const C9 = "🤣 笑える失敗";
  t(C9, "low-flight", "🐛", "低空飛行", "最高高度100m未満で終了", ts.lowFlights >= 1, `${ts.lowFlights}回`);
  t(C9, "low-flight-10", "🦗", "低空の常連", "最高高度100m未満を10回", ts.lowFlights >= 10, `${ts.lowFlights}回`);
  t(C9, "ground-flight", "🏠", "屋根より低い", "最高高度25m未満で終了", ts.groundFlights >= 1, `${ts.groundFlights}回`);
  t(C9, "ground-flight-5", "🌱", "地面と仲良し", "最高高度25m未満を5回", ts.groundFlights >= 5, `${ts.groundFlights}回`);
  t(C9, "near-miss", "😱", "あと少し！", "目標の90%以上まで行って届かない", ts.nearMissFlights >= 1, `${ts.nearMissFlights}回`);
  t(C9, "near-miss-5", "🫣", "惜しいの達人", "目標の90%以上で届かないを5回", ts.nearMissFlights >= 5, `${ts.nearMissFlights}回`);
  t(C9, "reached-no-mission", "🙀", "到達したのに…", "到達してもミッション未達", ts.reachedNoMissionFlights >= 1, `${ts.reachedNoMissionFlights}回`);
  t(C9, "reached-no-mission-10", "😿", "条件忘れの常連", "到達・ミッション未達を10回", ts.reachedNoMissionFlights >= 10, `${ts.reachedNoMissionFlights}回`);
  t(C9, "instant-boom", "💣", "即ドカン", "発射3秒以内に爆発", ts.instantExplosionFlights >= 1, `${ts.instantExplosionFlights}回`);
  t(C9, "chaos-flight", "🎪", "大混乱ショー", "爆発・脱落3回以上・故障が全部起きる", ts.chaosFlights >= 1, `${ts.chaosFlights}回`);
  t(C9, "long-no-clear", "🐢", "のんびり飛行", "75秒以上飛んで制覇できない", ts.longNoClearFlights >= 1, `${ts.longNoClearFlights}回`);
  t(C9, "multi-boom-10", "🎆", "爆発の常連", "3回以上爆発する飛行を10回", ts.multiExplosionFlights >= 10, `${ts.multiExplosionFlights}回`);

  // ---- 無茶振りとゴースト ----
  const C10 = "🎰 無茶振りとゴースト";
  const stampCount = play?.stamps.length ?? 0;
  const stampTotal = play?.stampTotal ?? PARTS.length;
  t(C10, "stamp-rally", "🐾", "スタンプラリー制覇",
    "無茶振りガチャで全アイテムを主役にしてクリア",
    stampTotal > 0 && stampCount >= stampTotal, `スタンプ${stampCount}/${stampTotal}`);
  t(C10, "gacha-10", "🎰", "無茶振り名人", "猫の無茶振りを10回クリア",
    (play?.gachaClears ?? 0) >= 10, `${play?.gachaClears ?? 0}回クリア`);
  t(C10, "ghost-5", "👻", "ゴーストハンター", "ゴースト対戦で5勝",
    (play?.ghostWins ?? 0) >= 5, `${play?.ghostWins ?? 0}勝`);

  return titles;
}

export function rankLabel(points: number): string {
  return points >= 82 ? "S" : points >= 65 ? "A" : points >= 48 ? "B" : points > 0 ? "C" : "—";
}
