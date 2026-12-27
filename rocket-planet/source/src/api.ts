// Local save data for the GitHub Pages build.
//
// The game is a fully static site: there is no server and no account.
// Every player's history, conquest progress, medals, titles and daily
// challenge streak live in their own browser's localStorage, under the
// single key below. Clearing that key (see resetAllData, wired to the
// reset button in the collection drawer) returns the game to a fresh
// first-run state.

import { EMPTY_TITLE_STATS, type TitleStats } from "./replay";

export const SAVE_KEY = "rocket-planet-conquest-save-v1";

export const STAGE_ORDER = [
  "moon", "mars", "venus", "mercury", "jupiter",
  "saturn", "uranus", "neptune", "pluto",
  "hanabi", "asteroid", "europa", "titan", "comet", "earthreturn",
] as const;
const PLANET_COUNT = 9;

/** Stage budgets (yen), mirrored from game.ts for medal judging. */
const STAGE_BUDGETS: Record<string, number> = {
  moon: 140, mars: 175, venus: 290, mercury: 255, jupiter: 305,
  saturn: 380, uranus: 420, neptune: 490, pluto: 570,
  hanabi: 270, asteroid: 360, europa: 430, titan: 350, comet: 330,
  earthreturn: 280,
};
/** Stage target altitudes (metres), mirrored from game.ts for titles. */
const STAGE_TARGETS: Record<string, number> = {
  moon: 6000, mars: 9500, venus: 14000, mercury: 20500, jupiter: 24000,
  saturn: 33000, uranus: 40000, neptune: 48000, pluto: 58000,
  hanabi: 9000, asteroid: 22000, europa: 17000, titan: 15000, comet: 16000,
  earthreturn: 9000,
};

export interface DesignPart { partId: string; x: number; y: number; dir: number }

export interface FlightRecord {
  id: number;
  score: number;
  maxAltitudeM: number;
  rotations: number;
  detachments: number;
  explosions: number;
  faults: number;
  durationSec: number;
  reachedMoon: boolean;
  missionClear: boolean;
  title: string;
  stageId: string;
  cost: number;
  design: DesignPart[];
  createdAt: string;
}

interface StoredFlight extends FlightRecord {
  rankPoints: number;
  maxSpeed: number;
  maxDownSpeed: number;
  maxLateral: number;
  finishTiltDeg: number;
  firstExplosionSec: number;
}

export interface StageProgress {
  stageId: string;
  cleared: boolean;
  missionCleared: boolean;
  medalClean: boolean;
  medalThrifty: boolean;
  bestRankPoints: number;
  bestScore: number;
  bestAltitudeM: number;
  flights: number;
}

export interface PlayerStats {
  totalExplosions: number;
  maxRotations: number;
  partsUsed: string[];
  dailyStreak: number;
  dailyBestStreak: number;
  dailyDoneCount: number;
  dailyLastDate: string;
}

/** One drawn cat muchaburi challenge (course + 3 conditions). */
export interface Challenge {
  id: string;
  stageId: string;
  heroPartId: string;
  conditions: { kind: string; label: string; partId?: string; value?: number }[];
  rarity: "N" | "R" | "SR" | "UR";
  multiplier: number;
  createdAt: string;
}

/** Muchaburi gacha + stamp rally + ghost versus state. */
export interface PlayState {
  current: Challenge | null;
  gachaStreak: number;
  gachaBestStreak: number;
  gachaClearCount: number;
  collection: string[];
  stamps: string[];
  ghostWins: number;
  ghostLosses: number;
  ghostDraws: number;
  ghostWinStreak: number;
  ghostBestStreak: number;
}

function emptyPlayState(): PlayState {
  return {
    current: null, gachaStreak: 0, gachaBestStreak: 0, gachaClearCount: 0,
    collection: [], stamps: [],
    ghostWins: 0, ghostLosses: 0, ghostDraws: 0, ghostWinStreak: 0, ghostBestStreak: 0,
  };
}

interface SaveData {
  version: 1;
  nextId: number;
  flights: StoredFlight[];
  progress: Record<string, StageProgress>;
  stats: PlayerStats;
  playState: PlayState;
}

function emptyStats(): PlayerStats {
  return {
    totalExplosions: 0, maxRotations: 0, partsUsed: [],
    dailyStreak: 0, dailyBestStreak: 0, dailyDoneCount: 0, dailyLastDate: "",
  };
}
function emptySave(): SaveData {
  return {
    version: 1, nextId: 1, flights: [], progress: {}, stats: emptyStats(),
    playState: emptyPlayState(),
  };
}

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return emptySave();
    const parsed = JSON.parse(raw) as Partial<SaveData>;
    if (!parsed || !Array.isArray(parsed.flights)) return emptySave();
    return {
      version: 1,
      nextId: typeof parsed.nextId === "number" ? parsed.nextId : parsed.flights.length + 1,
      flights: parsed.flights,
      progress: parsed.progress ?? {},
      stats: { ...emptyStats(), ...(parsed.stats ?? {}) },
      playState: { ...emptyPlayState(), ...(parsed.playState ?? {}) },
    };
  } catch {
    return emptySave();
  }
}

function storeSave(save: SaveData): void {
  localStorage.setItem(SAVE_KEY, JSON.stringify(save));
}

/** Erase every record and return the game to its first-run state. */
export function resetAllData(): void {
  try { localStorage.removeItem(SAVE_KEY); } catch { /* ignore */ }
}

/**
 * Lifetime aggregates for collectible titles, computed from every saved
 * flight (not just the best five), so titles are always derived from the
 * records and can never drift out of sync with them.
 */
function aggregateTitleStats(rows: StoredFlight[]): TitleStats {
  const stats: TitleStats = {
    ...EMPTY_TITLE_STATS,
    partFlightCounts: {}, partClearCounts: {}, partTotalCounts: {},
    partMaxInClear: {}, stageFlightCounts: {}, stageClearCounts: {},
  };
  const flown = new Set<string>();
  const reachedStages = new Set<string>();
  const clearedStages = new Set<string>();
  const thrustParts = new Set(["engine", "booster", "fan", "firework", "propeller"]);
  const bump = (rec: Record<string, number>, key: string, by = 1) => {
    rec[key] = (rec[key] ?? 0) + by;
  };
  for (const row of rows) {
    const stage = (STAGE_ORDER as readonly string[]).includes(row.stageId)
      ? row.stageId : "moon";
    flown.add(stage);
    bump(stats.stageFlightCounts, stage);
    if (row.reachedMoon) { stats.reachedFlights += 1; reachedStages.add(stage); }
    if (row.reachedMoon && !row.missionClear) stats.reachedNoMissionFlights += 1;
    if (row.missionClear) {
      stats.missionClearFlights += 1;
      clearedStages.add(stage);
      bump(stats.stageClearCounts, stage);
      if (stats.fastestClearSec === 0 || row.durationSec < stats.fastestClearSec) {
        stats.fastestClearSec = row.durationSec;
      }
      const budget = STAGE_BUDGETS[stage] ?? 0;
      if (row.cost > 0 && budget > 0) {
        const ratio = row.cost / budget;
        if (stats.cheapestClearRatio === 0 || ratio < stats.cheapestClearRatio) {
          stats.cheapestClearRatio = ratio;
          stats.cheapestClearCost = row.cost;
        }
      }
      if (row.detachments === 0 && row.explosions === 0) stats.cleanClearFlights += 1;
      if (row.detachments === 0) stats.noDetachClearFlights += 1;
      if (row.explosions === 0) stats.noExplosionClearFlights += 1;
    }
    stats.totalScore += row.score;
    stats.bestScore = Math.max(stats.bestScore, row.score);
    stats.maxAltitudeM = Math.max(stats.maxAltitudeM, row.maxAltitudeM);
    const target = STAGE_TARGETS[stage] ?? 6000;
    stats.bestReachRatio = Math.max(stats.bestReachRatio, row.maxAltitudeM / target);
    stats.totalDurationSec += row.durationSec;
    stats.longestFlightSec = Math.max(stats.longestFlightSec, row.durationSec);
    stats.totalRotations += row.rotations;
    stats.totalExplosions += row.explosions;
    stats.totalDetachments += row.detachments;
    stats.totalFaults += row.faults;
    stats.maxDetachmentsFlight = Math.max(stats.maxDetachmentsFlight, row.detachments);
    stats.maxExplosionsFlight = Math.max(stats.maxExplosionsFlight, row.explosions);
    stats.maxFaultsFlight = Math.max(stats.maxFaultsFlight, row.faults);
    if (row.explosions > 0) stats.explosionFlights += 1;
    if (row.explosions >= 3) stats.multiExplosionFlights += 1;
    if (row.detachments > 0) stats.detachFlights += 1;
    if (row.faults > 0) stats.faultFlights += 1;
    if (row.detachments === 0 && row.explosions === 0 && row.maxAltitudeM >= 100) {
      stats.cleanFlights += 1;
    }
    if (row.maxAltitudeM < 100) stats.lowFlights += 1;
    if (row.maxAltitudeM < 25) stats.groundFlights += 1;
    if (!row.reachedMoon && row.maxAltitudeM / target >= 0.9) stats.nearMissFlights += 1;
    if (row.explosions >= 1 && row.detachments >= 3 && row.faults >= 1) {
      stats.chaosFlights += 1;
    }
    if (!row.missionClear && row.durationSec >= 75) stats.longNoClearFlights += 1;
    stats.maxDesignCost = Math.max(stats.maxDesignCost, row.cost);
    stats.maxSpeed = Math.max(stats.maxSpeed, row.maxSpeed ?? 0);
    stats.maxDownSpeed = Math.max(stats.maxDownSpeed, row.maxDownSpeed ?? 0);
    stats.maxLateral = Math.max(stats.maxLateral, row.maxLateral ?? 0);
    if (row.maxAltitudeM >= 500 && row.finishTiltDeg >= 70 && row.finishTiltDeg <= 110) {
      stats.sidewaysFinishes += 1;
    }
    if (row.maxAltitudeM >= 500 && row.finishTiltDeg >= 150) {
      stats.upsideDownFinishes += 1;
    }
    if (row.firstExplosionSec >= 0 && row.firstExplosionSec <= 3) {
      stats.instantExplosionFlights += 1;
    }
    const design = Array.isArray(row.design) ? row.design : [];
    stats.maxDesignParts = Math.max(stats.maxDesignParts, design.length);
    if (row.missionClear && design.length > 0) {
      stats.minClearDesignParts = stats.minClearDesignParts === 0
        ? design.length
        : Math.min(stats.minClearDesignParts, design.length);
    }
    const inFlight = new Map<string, number>();
    for (const part of design) {
      bump(stats.partTotalCounts, part.partId);
      inFlight.set(part.partId, (inFlight.get(part.partId) ?? 0) + 1);
    }
    for (const [partId, count] of inFlight) {
      bump(stats.partFlightCounts, partId);
      if (row.missionClear) {
        bump(stats.partClearCounts, partId);
        stats.partMaxInClear[partId] = Math.max(stats.partMaxInClear[partId] ?? 0, count);
      }
    }
    const hasCat = inFlight.has("cat");
    if (hasCat) {
      stats.catFlights += 1;
      if (row.missionClear) stats.catClearFlights += 1;
    } else if (row.missionClear) {
      stats.noCatClearFlights += 1;
    }
    if (design.some((p) => thrustParts.has(p.partId) && (p.dir === 1 || p.dir === 3))) {
      if (row.missionClear) stats.sidewaysThrustClearFlights += 1;
    }
    if (design.some((p) => thrustParts.has(p.partId) && p.dir === 2)) {
      stats.downwardThrustFlights += 1;
    }
    if (row.missionClear && design.length > 0
      && !design.some((p) => thrustParts.has(p.partId))) {
      stats.noEngineClearFlights += 1;
    }
  }
  stats.distinctStagesFlown = flown.size;
  stats.distinctStagesReached = reachedStages.size;
  stats.distinctStagesMissionCleared = clearedStages.size;
  return stats;
}

function blankProgress(stageId: string): StageProgress {
  return {
    stageId, cleared: false, missionCleared: false,
    medalClean: false, medalThrifty: false, bestRankPoints: 0,
    bestScore: 0, bestAltitudeM: 0, flights: 0,
  };
}

export interface RecordFlightArgs {
  score: number;
  maxAltitudeM: number;
  rotations: number;
  detachments: number;
  explosions: number;
  faults: number;
  durationSec: number;
  reachedMoon: boolean;
  missionClear: boolean;
  title: string;
  stageId: string;
  cost: number;
  design: DesignPart[];
  rankPoints: number;
  maxSpeed: number;
  maxDownSpeed: number;
  maxLateral: number;
  finishTiltDeg: number;
  firstExplosionSec: number;
  dailyDone: boolean;
  dailyDate: string;
}

export const api = {
  /** Best five per destination, conquest progress, stats and title stats. */
  async listBestFlights(_args: Record<string, never>) {
    const save = loadSave();
    const bestByStage = STAGE_ORDER.map((stageId) => {
      const rows = save.flights.filter((f) => f.stageId === stageId);
      const flights: FlightRecord[] = [...rows]
        .sort((a, b) => b.score - a.score || b.id - a.id)
        .slice(0, 5)
        .map(({ rankPoints: _r, maxSpeed: _s, maxDownSpeed: _d,
          maxLateral: _l, finishTiltDeg: _t, firstExplosionSec: _f, ...rest }) => rest);
      return { stageId: stageId as string, flights, totalFlights: rows.length };
    });
    const progress = STAGE_ORDER.map((stageId) => {
      const row = save.progress[stageId];
      const rows = save.flights.filter((f) => f.stageId === stageId);
      const base = row ?? blankProgress(stageId);
      return {
        ...base,
        stageId: stageId as string,
        bestScore: Math.max(base.bestScore, ...rows.map((f) => f.score), 0),
        bestAltitudeM: Math.max(base.bestAltitudeM, ...rows.map((f) => f.maxAltitudeM), 0),
        flights: Math.max(base.flights, rows.length),
      };
    });
    return {
      bestByStage,
      totalFlights: save.flights.length,
      progress,
      stats: save.stats,
      titleStats: aggregateTitleStats(save.flights),
      playState: save.playState,
    };
  },

  /** Save one finished flight and update progress, medals and streaks. */
  async recordFlight(args: RecordFlightArgs) {
    const save = loadSave();
    const stageIdx = (STAGE_ORDER as readonly string[]).indexOf(args.stageId);
    if (stageIdx < 0) throw new Error("知らないコースです");
    // Planet stages unlock sequentially; extra courses all unlock once
    // Pluto's mission is conquered (play them in any order).
    if (stageIdx >= PLANET_COUNT) {
      if (!save.progress["pluto"]?.missionCleared) {
        throw new Error("外伝コースは冥王星ミッション制覇後に解放されます");
      }
    } else if (stageIdx > 0) {
      const prev = save.progress[STAGE_ORDER[stageIdx - 1]!];
      if (!prev?.cleared && !prev?.missionCleared) {
        throw new Error("そのステージはまだ解放されていません");
      }
    }
    const existing = save.progress[args.stageId];
    const firstClear = args.missionClear && !(existing?.missionCleared ?? false);

    const flight: StoredFlight = {
      id: save.nextId++,
      score: args.score,
      maxAltitudeM: args.maxAltitudeM,
      rotations: args.rotations,
      detachments: args.detachments,
      explosions: args.explosions,
      faults: args.faults,
      durationSec: args.durationSec,
      reachedMoon: args.reachedMoon,
      missionClear: args.missionClear,
      title: args.title,
      stageId: args.stageId,
      cost: args.cost,
      design: args.design,
      createdAt: new Date().toISOString(),
      rankPoints: args.rankPoints,
      maxSpeed: args.maxSpeed,
      maxDownSpeed: args.maxDownSpeed,
      maxLateral: args.maxLateral,
      finishTiltDeg: args.finishTiltDeg,
      firstExplosionSec: args.firstExplosionSec,
    };
    save.flights.push(flight);

    const budget = STAGE_BUDGETS[args.stageId] ?? 0;
    // Fireworks/comet courses need explosions by design, so there the
    // no-damage medal only requires zero detachments.
    const explosionCourse = args.stageId === "hanabi" || args.stageId === "comet";
    const cleanNow = args.missionClear && args.detachments === 0
      && (explosionCourse || args.explosions === 0);
    const thriftyNow = args.missionClear && budget > 0 && args.cost <= budget * 0.7;
    const newMedals: string[] = [];
    if (cleanNow && !(existing?.medalClean ?? false)) newMedals.push("clean");
    if (thriftyNow && !(existing?.medalThrifty ?? false)) newMedals.push("thrifty");
    save.progress[args.stageId] = {
      stageId: args.stageId,
      cleared: (existing?.cleared ?? false) || args.reachedMoon,
      missionCleared: (existing?.missionCleared ?? false) || args.missionClear,
      medalClean: (existing?.medalClean ?? false) || cleanNow,
      medalThrifty: (existing?.medalThrifty ?? false) || thriftyNow,
      bestRankPoints: Math.max(
        existing?.bestRankPoints ?? 0,
        args.missionClear ? args.rankPoints : 0,
      ),
      bestScore: Math.max(existing?.bestScore ?? 0, args.score),
      bestAltitudeM: Math.max(existing?.bestAltitudeM ?? 0, args.maxAltitudeM),
      flights: (existing?.flights ?? 0) + 1,
    };

    const better = save.flights.filter(
      (f) => f.stageId === args.stageId && f.score > args.score,
    ).length;

    const stats = save.stats;
    for (const part of args.design) {
      if (!stats.partsUsed.includes(part.partId)) stats.partsUsed.push(part.partId);
    }
    stats.totalExplosions += args.explosions;
    stats.maxRotations = Math.max(stats.maxRotations, args.rotations);
    let dailyCompleted = false;
    if (args.dailyDone && /^\d{4}-\d{2}-\d{2}$/.test(args.dailyDate)
      && args.dailyDate !== stats.dailyLastDate) {
      const prev = stats.dailyLastDate
        ? Math.round((Date.parse(args.dailyDate) - Date.parse(stats.dailyLastDate)) / 86_400_000)
        : -1;
      stats.dailyStreak = prev === 1 ? stats.dailyStreak + 1 : 1;
      stats.dailyBestStreak = Math.max(stats.dailyBestStreak, stats.dailyStreak);
      stats.dailyDoneCount += 1;
      stats.dailyLastDate = args.dailyDate;
      dailyCompleted = true;
    }

    storeSave(save);
    return {
      id: flight.id,
      rank: better + 1,
      totalFlights: save.flights.length,
      firstClear,
      unlockedStageId: firstClear
        ? stageIdx + 1 < PLANET_COUNT
          ? STAGE_ORDER[stageIdx + 1]!
          : args.stageId === "pluto"
            ? STAGE_ORDER[PLANET_COUNT]!
            : null
        : null,
      newMedals,
      dailyCompleted,
      dailyStreak: stats.dailyStreak,
    };
  },

  /**
   * Save a newly drawn muchaburi challenge as the current one; redrawing
   * an uncleared challenge resets the clear streak.
   */
  async drawMuchaburi(args: { challenge: Challenge; redraw: boolean }) {
    const save = loadSave();
    save.playState.current = args.challenge;
    if (args.redraw) save.playState.gachaStreak = 0;
    storeSave(save);
    return { playState: save.playState };
  },

  /**
   * Record clearing the current muchaburi challenge: consumes it, extends
   * the streak, stamps the hero part and adds the kind to the collection.
   * Idempotent for an already-consumed challenge.
   */
  async completeMuchaburi(args: {
    challengeId: string; signature: string; heroPartId: string;
  }) {
    const save = loadSave();
    const state = save.playState;
    if (!state.current || state.current.id !== args.challengeId) {
      return { playState: state, newStamp: false, newCollection: false };
    }
    state.current = null;
    state.gachaStreak += 1;
    state.gachaBestStreak = Math.max(state.gachaBestStreak, state.gachaStreak);
    state.gachaClearCount += 1;
    const newStamp = !state.stamps.includes(args.heroPartId);
    if (newStamp) state.stamps.push(args.heroPartId);
    const newCollection = !state.collection.includes(args.signature);
    if (newCollection) state.collection.push(args.signature);
    storeSave(save);
    return { playState: state, newStamp, newCollection };
  },

  /** Record one ghost-versus result into the lifetime record and streak. */
  async recordGhostResult(args: { outcome: "win" | "lose" | "draw" }) {
    const save = loadSave();
    const state = save.playState;
    if (args.outcome === "win") {
      state.ghostWins += 1;
      state.ghostWinStreak += 1;
      state.ghostBestStreak = Math.max(state.ghostBestStreak, state.ghostWinStreak);
    } else if (args.outcome === "lose") {
      state.ghostLosses += 1;
      state.ghostWinStreak = 0;
    } else {
      state.ghostDraws += 1;
    }
    storeSave(save);
    return { playState: state };
  },

  /**
   * Delete one destination's flight records only. Conquest stamps,
   * medals and unlocks stay, matching the in-game wording.
   */
  async clearHistory(args: { stageId: string }) {
    const save = loadSave();
    save.flights = save.flights.filter((f) => f.stageId !== args.stageId);
    storeSave(save);
    return { ok: true };
  },
};

export type ApiResponse<T, K extends keyof T> =
  T[K] extends (...args: never[]) => Promise<infer R> ? R : never;
export type ApiRequest<T, K extends keyof T> =
  T[K] extends (args: infer A) => unknown ? A : never;
