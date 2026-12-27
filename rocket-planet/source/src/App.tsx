import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { OneScreen } from "./OneScreen";
import { api, resetAllData, type ApiResponse } from "./api";
import {
ALL_STAGES, COLS, EXTRA_STAGES, MISSION, PARTS, PART_BY_ID, PRESETS, ROWS, STAGES, TANK_BONUS,
countdownLabel, createFlight, designBalance, designCost, designFuel, designMass, designThrust,
drawFlight, drawGhostOverlay, finishFlight, flightFuel, flightScore, flightTitle, missionChecks, radarState, randomDesign, stageById,
presetDesign, stageIndex, stepFlight,
type FlightFuel, type FlightState, type MissionCheck, type PlacedPart, type RadarState, type StageDef,
} from "./game";
import {
HERO_TEMPLATES, challengeSignature, designConditionStatus, drawChallenge,
evaluateChallenge, summarizeFlight,
type ConditionResult, type MuchaburiChallenge,
} from "./muchaburi";
import {
artisticScore, decodeDesign, encodeDesign, versusOutcome,
type ArtScore, type VersusOutcome,
} from "./designcode";
import { PILOT_LINES } from "./pilot";
import { buildAdvice, clearRank, type Advice } from "./advice";
import {
EMPTY_TITLE_STATS, dailyChallengeFor, evaluateDaily, rankLabel, titlesFor, todayJst,
type TitleStats,
} from "./replay";
import { sound } from "./sound";

type BestFlight = ApiResponse<typeof api, "listBestFlights">["bestByStage"][number]["flights"][number];
type StageBest = ApiResponse<typeof api, "listBestFlights">["bestByStage"][number];
type Tool = "place" | "erase" | "rotate";

const DIR_ARROWS = ["↑", "→", "↓", "←"];
const DIR_NAMES = ["上向き", "右向き", "下向き", "左向き"];
const DESIGN_KEY = "rocket-moon-design-v1";
const SOUND_KEY = "rocket-moon-sound-v1";
const STAGE_KEY = "rocket-stage-v1";
const ADVICE_KEY = "rocket-advice-last-v1";
const PILOT_RECENT_KEY = "rocket-pilot-recent-v1";
const GHOST_CODE_KEY = "rocket-ghost-code-v1";

type PlayState = ApiResponse<typeof api, "listBestFlights">["playState"];

interface GhostSetting {
  stageId: string;
  design: PlacedPart[];
  label: string;
}

function loadGhost(): GhostSetting | null {
  try {
    const code = localStorage.getItem(GHOST_CODE_KEY);
    if (!code) return null;
    const decoded = decodeDesign(code);
    if (!decoded.ok) return null;
    return { stageId: decoded.stage.id, design: decoded.design, label: "保存したゴースト" };
  } catch { return null; }
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function fmt(n: number): string {
  return Math.round(n).toLocaleString("ja-JP");
}

/** Fuel seconds for meter readouts: one decimal under 100, else whole. */
function fmtSec(n: number): string {
  return n >= 100 ? fmt(n) : (Math.round(n * 10) / 10).toFixed(1);
}

/** Fuel gauge colour: green -> yellow -> red as the tank drains. */
function fuelColor(fuel: FlightFuel): string {
  if (fuel.total <= 0) return "#8fb3e8";
  if (fuel.ratio <= 0) return "#e63b2e";
  if (fuel.ratio < 0.15) return "#e63b2e";
  if (fuel.ratio < 0.35) return "#ffc93c";
  return "#8fe388";
}

/**
 * Font size for a HUD number that must never be ellipsised: shrink a
 * little as digits pile up (e.g. altitude past the target) instead of
 * truncating. `text` is the full rendered string including its unit.
 */
function hudFontSize(text: string, base: number): number {
  const len = text.length;
  if (len <= 7) return base;
  if (len === 8) return base - 2;
  if (len === 9) return base - 3.5;
  if (len === 10) return base - 5;
  return Math.max(11, base - 6.5);
}

function loadDesign(): PlacedPart[] {
  try {
    const raw = localStorage.getItem(DESIGN_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlacedPart[];
      if (Array.isArray(parsed) && parsed.length > 0 &&
        parsed.every((p) => PART_BY_ID.has(p.partId) && p.x >= 0 && p.x < COLS && p.y >= 0 && p.y < ROWS)) {
        return parsed;
      }
    }
  } catch { /* fall through to preset */ }
  return presetDesign("matomo", STAGES[0]!);
}

function partsSummary(design: PlacedPart[]): { name: string; emoji: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const p of design) counts.set(p.partId, (counts.get(p.partId) ?? 0) + 1);
  return [...counts.entries()]
    .map(([id, count]) => {
      const d = PART_BY_ID.get(id);
      return { name: d?.name ?? id, emoji: d?.emoji ?? "❓", count };
    })
    .sort((a, b) => b.count - a.count);
}

function MiniDesign({ design }: { design: PlacedPart[] }) {
  const byCell = new Map(design.map((p) => [`${p.x},${p.y}`, p]));
  return (
    <div
      className="grid shrink-0 gap-[1px] rounded-lg bg-[#16213d] p-1"
      style={{ gridTemplateColumns: `repeat(${COLS}, 15px)` }}
      aria-label="ロケットの設計図"
    >
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const x = i % COLS;
        const y = Math.floor(i / COLS);
        const p = byCell.get(`${x},${y}`);
        const d = p ? PART_BY_ID.get(p.partId) : undefined;
        return (
          <div
            key={i}
            className="flex h-[15px] w-[15px] items-center justify-center rounded-[3px] text-[10px] leading-none"
            style={{ background: d ? d.color : "rgba(255,255,255,0.07)" }}
            title={d ? `${d.name}${d.directional ? `（${DIR_NAMES[p!.dir]}）` : ""}` : undefined}
          >
            {d ? (
              <span
                style={
                  d.directional && p!.dir !== 0
                    ? { display: "inline-block", transform: `rotate(${p!.dir * 90}deg)` }
                    : undefined
                }
              >
                {d.emoji}
              </span>
            ) : (
              ""
            )}
          </div>
        );
      })}
    </div>
  );
}

interface Hud {
  alt: number; maxAlt: number; score: number; speed: number;
  phase: string; countdown: string;
  events: { id: number; icon: string; text: string }[];
  pilotText: string; pilotMood: string; pilotSeq: number; hasCat: boolean;
  checks: MissionCheck[];
  radar: RadarState;
  fuel: FlightFuel;
  gacha: ConditionResult[] | null;
  ghost: { alt: number; ok: number; total: number; missionClear: boolean; fuel: FlightFuel } | null;
}

interface GachaResult {
  challenge: MuchaburiChallenge;
  results: ConditionResult[];
  cleared: boolean;
  multipliedScore: number;
}

interface GhostResult {
  outcome: VersusOutcome;
  mineArt: ArtScore;
  ghostArt: ArtScore;
  ghostScore: number;
  ghostParts: number;
  ghostMissionClear: boolean;
  ghostMaxAlt: number;
  label: string;
}

interface Result {
  score: number; maxAlt: number; rotations: number; detachments: number;
  explosions: number; faults: number; duration: number; reachedMoon: boolean;
  title: string; design: PlacedPart[];
  pilotFinal: string; pilotMood: string; hasCat: boolean;
  stageId: string; cost: number; thrustEndAt: number;
  missionClear: boolean; mainReached: boolean;
  checks: MissionCheck[]; usedPilotLines: string[];
  rankPoints: number; dailyDone: boolean; dailyDate: string;
  maxSpeed: number; maxDownSpeed: number; maxLateral: number;
  finishTiltDeg: number; firstExplosionSec: number;
  fuel: FlightFuel;
  gacha: GachaResult | null;
  ghost: GhostResult | null;
}

export function App() {
  const queryClient = useQueryClient();
  const [screen, setScreen] = useState<"build" | "flight">("build");
  const [stageId, setStageId] = useState<string>(() => {
    try { return localStorage.getItem(STAGE_KEY) ?? "moon"; } catch { return "moon"; }
  });
  const [design, setDesign] = useState<PlacedPart[]>(loadDesign);
  const [selectedPart, setSelectedPart] = useState("engine");
  const [tool, setTool] = useState<Tool>("place");
  const [dir, setDir] = useState(0);
  const [toast, setToast] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [showCollection, setShowCollection] = useState(false);
  const [showMuchaburi, setShowMuchaburi] = useState(false);
  const [showGhost, setShowGhost] = useState(false);
  const [ghostSetting, setGhostSetting] = useState<GhostSetting | null>(loadGhost);
  const [ghostExportCode, setGhostExportCode] = useState("");
  const [gachaReward, setGachaReward] = useState<{
    newStamp: boolean; streak: number; collectionCount: number; stampCount: number;
  } | null>(null);
  const [courseTab, setCourseTab] = useState<"planet" | "extra">(() => {
    try { return localStorage.getItem("rocket-course-tab-v1") === "extra" ? "extra" : "planet"; } catch { return "planet"; }
  });
  const [newMedals, setNewMedals] = useState<string[]>([]);
  const [titleBaseline, setTitleBaseline] = useState<string[] | null>(null);
  const [dailyInfo, setDailyInfo] = useState<{ completed: boolean; streak: number } | null>(null);
  const [soundOn, setSoundOn] = useState(() => {
    try { return localStorage.getItem(SOUND_KEY) !== "off"; } catch { return true; }
  });
  const [hud, setHud] = useState<Hud>({
    alt: 0, maxAlt: 0, score: 0, speed: 0, phase: "countdown", countdown: "3", events: [],
    pilotText: "", pilotMood: "😺", pilotSeq: 0, hasCat: false, checks: [],
    radar: {
      x: 0, y: 0, maxAlt: 0, angleDeg: 0, angVelDeg: 0, rotations: 0,
      rotationDirection: 0, trail: [{ x: 0, y: 0 }], collected: [false, false, false],
      collectionRadius: MISSION.asteroidRadius,
      gatePassed: null, wallBroken: false, wallCrossed: null, returnGatePassed: null,
      mainReached: false, heat: 0, inCloudBand: false, inHotBand: false,
      inHoverBand: false, hanabiHits: [false, false, false], maxLateral: 0,
    },
    fuel: { remaining: 0, total: 0, ratio: 0, burning: 0 },
    gacha: null,
    ghost: null,
  });
  const [result, setResult] = useState<Result | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [savedRank, setSavedRank] = useState<number | null>(null);
  const [firstClear, setFirstClear] = useState(false);
  const [unlockedStageId, setUnlockedStageId] = useState<string | null>(null);
  const [flightStage, setFlightStage] = useState<StageDef>(STAGES[0]!);
  const [flightBestAlt, setFlightBestAlt] = useState(0);
  const [cellPx, setCellPx] = useState(28);
  const [missionOpen, setMissionOpen] = useState(false);
  const [flightSeq, setFlightSeq] = useState(0);

  const undoRef = useRef<PlacedPart[][]>([]);
  const [, setUndoTick] = useState(0);
  const toastTimer = useRef<number>(0);
  const gridBoxRef = useRef<HTMLDivElement>(null);
  const strokeRef = useRef<{ visited: Set<string> } | null>(null);
  const flightRef = useRef<FlightState | null>(null);
  const ghostFlightRef = useRef<FlightState | null>(null);
  const flightChallengeRef = useRef<MuchaburiChallenge | null>(null);
  const flightGhostLabelRef = useRef("");
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const canvasBoxRef = useRef<HTMLDivElement>(null);
  const savedForRef = useRef<FlightState | null>(null);
  const doneAtRef = useRef(0);

  const bestQuery = useQuery({
    queryKey: ["best-flights"],
    queryFn: () => api.listBestFlights({}),
  });
  const progress = bestQuery.data?.progress ?? [];
  // Old altitude clears keep their unlocks; mission conquest is the new
  // stamp and starts unachieved for everyone.
  const clearedIds = new Set(progress.filter((pr) => pr.cleared || pr.missionCleared).map((pr) => pr.stageId));
  const missionClearedIds = new Set(progress.filter((pr) => pr.missionCleared).map((pr) => pr.stageId));
  const extraUnlocked = missionClearedIds.has("pluto");
  const isStageUnlocked = (st: StageDef): boolean => {
    if (st.group === "extra") return extraUnlocked;
    const idx = STAGES.findIndex((x) => x.id === st.id);
    return idx <= 0 || clearedIds.has(STAGES[idx - 1]!.id);
  };
  const conquered = STAGES.filter((st) => missionClearedIds.has(st.id)).length;
  const extraConquered = EXTRA_STAGES.filter((st) => missionClearedIds.has(st.id)).length;
  const stats = bestQuery.data?.stats ?? {
    totalExplosions: 0, maxRotations: 0, partsUsed: [],
    dailyStreak: 0, dailyBestStreak: 0, dailyDoneCount: 0, dailyLastDate: "",
  };
  const titleStats: TitleStats = bestQuery.data?.titleStats ?? EMPTY_TITLE_STATS;
  const playState: PlayState = bestQuery.data?.playState ?? {
    current: null, gachaStreak: 0, gachaBestStreak: 0, gachaClearCount: 0,
    collection: [], stamps: [],
    ghostWins: 0, ghostLosses: 0, ghostDraws: 0, ghostWinStreak: 0, ghostBestStreak: 0,
  };
  const currentChallenge = playState.current as MuchaburiChallenge | null;
  const playTitleStats = {
    stamps: playState.stamps,
    stampTotal: PARTS.length,
    gachaClears: playState.gachaClearCount,
    ghostWins: playState.ghostWins,
  };
  const dailyDate = todayJst();
  const daily = dailyChallengeFor(
    dailyDate, ALL_STAGES.filter((st) => isStageUnlocked(st)),
  );
  const dailyDoneToday = stats.dailyLastDate === dailyDate;
  // If the saved stage is somehow locked (stale local state), fall back to
  // the furthest unlocked stage.
  const stage = (() => {
    const wanted = stageById(stageId);
    if (isStageUnlocked(wanted)) return wanted;
    let fallback = STAGES[0]!;
    ALL_STAGES.forEach((st) => { if (isStageUnlocked(st)) fallback = st; });
    return fallback;
  })();
  const budget = stage.budget;
  const stageProgress = progress.find((pr) => pr.stageId === stage.id);
  // Bests are per destination: the header score, the in-flight best-altitude
  // line and the gauge tick all use the current stage's own records, never
  // another planet's.
  const bestByStage = bestQuery.data?.bestByStage ?? [];
  const stageBest = bestByStage.find((b) => b.stageId === stage.id);
  const bestScore = stageProgress && stageProgress.bestScore > 0
    ? stageProgress.bestScore
    : stageBest?.flights[0]?.score;
  const bestAlt = Math.max(
    stageProgress?.bestAltitudeM ?? 0,
    ...(stageBest?.flights.map((f) => f.maxAltitudeM) ?? []),
  );

  const recordMutation = useMutation({
    mutationFn: (r: Result) => api.recordFlight({
      score: r.score,
      maxAltitudeM: Math.round(r.maxAlt * 10) / 10,
      rotations: Math.round(r.rotations * 100) / 100,
      detachments: r.detachments,
      explosions: r.explosions,
      faults: r.faults,
      durationSec: Math.round(r.duration * 10) / 10,
      reachedMoon: r.reachedMoon,
      missionClear: r.missionClear,
      title: r.title,
      stageId: r.stageId as "moon",
      cost: r.cost,
      design: r.design,
      rankPoints: r.rankPoints,
      maxSpeed: Math.round(r.maxSpeed * 10) / 10,
      maxDownSpeed: Math.round(r.maxDownSpeed * 10) / 10,
      maxLateral: Math.round(r.maxLateral),
      finishTiltDeg: Math.round(r.finishTiltDeg * 10) / 10,
      firstExplosionSec: r.firstExplosionSec,
      dailyDone: r.dailyDone,
      dailyDate: r.dailyDate,
    }),
    onSuccess: (data) => {
      setSaveState("saved");
      setSavedRank(data.rank);
      setFirstClear(data.firstClear);
      setUnlockedStageId(data.unlockedStageId);
      setNewMedals(data.newMedals);
      setDailyInfo(data.dailyCompleted
        ? { completed: true, streak: data.dailyStreak } : null);
      if (data.firstClear) sound.play("fanfare");
      void queryClient.invalidateQueries({ queryKey: ["best-flights"] });
    },
    onError: () => setSaveState("error"),
  });
  const recordRef = useRef(recordMutation.mutate);
  recordRef.current = recordMutation.mutate;

  const drawMutation = useMutation({
    mutationFn: (args: { challenge: MuchaburiChallenge; redraw: boolean }) =>
      api.drawMuchaburi({
        challenge: {
          ...args.challenge,
          stageId: args.challenge.stageId as "moon",
          conditions: args.challenge.conditions.map((c) => ({
            kind: c.kind, label: c.label, partId: c.partId, value: c.value,
          })),
        },
        redraw: args.redraw,
      }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["best-flights"] }),
    onError: () => showToast("ガチャの保存に失敗したよ。もう一度引いてね"),
  });
  const completeMutation = useMutation({
    mutationFn: (challenge: MuchaburiChallenge) => api.completeMuchaburi({
      challengeId: challenge.id,
      signature: challengeSignature(challenge),
      heroPartId: challenge.heroPartId,
    }),
    onSuccess: (data) => {
      setGachaReward({
        newStamp: data.newStamp,
        streak: data.playState.gachaStreak,
        collectionCount: data.playState.collection.length,
        stampCount: data.playState.stamps.length,
      });
      void queryClient.invalidateQueries({ queryKey: ["best-flights"] });
    },
  });
  const completeRef = useRef(completeMutation.mutate);
  completeRef.current = completeMutation.mutate;
  const ghostRecordMutation = useMutation({
    mutationFn: (outcome: VersusOutcome) => api.recordGhostResult({ outcome }),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ["best-flights"] }),
  });
  const ghostRecordRef = useRef(ghostRecordMutation.mutate);
  ghostRecordRef.current = ghostRecordMutation.mutate;

  useEffect(() => {
    sound.enabled = soundOn;
    if (!soundOn) sound.stopFlight();
    try { localStorage.setItem(SOUND_KEY, soundOn ? "on" : "off"); } catch { /* ignore */ }
  }, [soundOn]);

  useEffect(() => {
    try { localStorage.setItem(DESIGN_KEY, JSON.stringify(design)); } catch { /* ignore */ }
  }, [design]);

  useEffect(() => {
    try { localStorage.setItem(STAGE_KEY, stageId); } catch { /* ignore */ }
  }, [stageId]);

  const showToast = useCallback((text: string) => {
    setToast(text);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(""), 2200);
  }, []);

  const cost = designCost(design);
  // Part-count info: total beside the budget, per-part badges on the
  // palette, and the muchaburi parts cap / hero requirement when the
  // current challenge is on this course. All derived from `design`, so
  // placing, erasing, presets, restores and code imports update at once.
  const partCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const part of design) counts.set(part.partId, (counts.get(part.partId) ?? 0) + 1);
    return counts;
  }, [design]);
  const challengeHere = currentChallenge?.stageId === stage.id ? currentChallenge : null;
  const partsCap = challengeHere?.conditions.find((c) => c.kind === "partsCap")?.value ?? null;
  const partsCapState = partsCap === null ? null
    : design.length > partsCap ? "over" : design.length === partsCap ? "exact" : "under";
  const heroNeed = challengeHere ? (HERO_TEMPLATES[challengeHere.heroPartId]?.count ?? null) : null;
  // Fuel readout for this design on this course (stage fuelMul applied):
  // total burn seconds, consumer count, longest burn, setup warnings.
  const fuelInfo = useMemo(() => designFuel(design, stage), [design, stage]);
  const mass = designMass(design);
  const thrust = designThrust(design);
  const twr = mass > 0 ? thrust / (mass * 9.8) : 0;
  const selectedDef = PART_BY_ID.get(selectedPart) ?? PARTS[0]!;
  const balance = useMemo(() => designBalance(design), [design]);
  const balanceLabel = balance.offset === null
    ? "上向き推力なし"
    : Math.abs(balance.offset) < 0.35
      ? "ほぼ中央"
      : Math.abs(balance.offset) < 0.9
        ? `やや${balance.offset > 0 ? "右" : "左"}偏り`
        : `${balance.offset > 0 ? "右" : "左"}に大きく偏り`;
  const stability = useMemo(() => {
    let thrustMoment = 0;
    let thrustTotal = 0;
    let wings = 0;
    for (const p of design) {
      const d = PART_BY_ID.get(p.partId);
      if (!d) continue;
      if (d.id === "wing") wings += 1;
      if (d.thrust > 0 && p.dir === 0) {
        thrustMoment += d.thrust * (p.x - (COLS - 1) / 2);
        thrustTotal += d.thrust;
      }
    }
    const offset = thrustTotal > 0 ? Math.abs(thrustMoment / thrustTotal) : 0;
    const score = offset * 2 - wings * 0.35;
    if (thrustTotal === 0) return { label: "推力なし", color: "#ff8a3c" };
    if (score < 0.35) return { label: "安定しそう", color: "#3f9e4d" };
    if (score < 0.9) return { label: "ふらふら", color: "#e8a13a" };
    return { label: "大暴れ予報", color: "#e63b2e" };
  }, [design]);

  // Design grid sizing: the grid always fits inside its reserved box and
  // never overflows over the mission card above or the palette below.
  // There is deliberately no large minimum cell size: on a short phone
  // screen (shell chrome eats into the height) a 24px floor made the
  // 9-row grid taller than its box, so it overlapped its neighbours.
  useEffect(() => {
    const box = gridBoxRef.current;
    if (!box || screen !== "build") return;
    const update = () => {
      const rect = box.getBoundingClientRect();
      setCellPx(Math.max(12, Math.floor(Math.min(rect.width / COLS, rect.height / ROWS))));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(box);
    return () => ro.disconnect();
  }, [screen]);

  const pushUndo = useCallback((snapshot: PlacedPart[]) => {
    undoRef.current.push(snapshot);
    if (undoRef.current.length > 40) undoRef.current.shift();
    setUndoTick((n) => n + 1);
  }, []);

  const applyToolAt = useCallback((x: number, y: number, isStrokeStart: boolean) => {
    setDesign((prev) => {
      const existing = prev.find((p) => p.x === x && p.y === y);
      if (tool === "erase") {
        if (!existing) return prev;
        if (isStrokeStart) pushUndo(prev);
        sound.play("erase");
        return prev.filter((p) => !(p.x === x && p.y === y));
      }
      if (tool === "rotate") {
        if (!existing) return prev;
        const d = PART_BY_ID.get(existing.partId);
        if (!d?.directional) {
          if (isStrokeStart) showToast(`${d?.name ?? "そのパーツ"}に向きはないよ`);
          return prev;
        }
        if (isStrokeStart) pushUndo(prev);
        sound.play("click");
        return prev.map((p) => (p.x === x && p.y === y ? { ...p, dir: (p.dir + 1) % 4 } : p));
      }
      // Place tool: tapping the same directional part rotates it in place.
      if (existing && existing.partId === selectedPart && isStrokeStart) {
        const d = PART_BY_ID.get(existing.partId);
        if (d?.directional) {
          pushUndo(prev);
          sound.play("click");
          return prev.map((p) => (p.x === x && p.y === y ? { ...p, dir: (p.dir + 1) % 4 } : p));
        }
        return prev;
      }
      if (existing && existing.partId === selectedPart && existing.dir === dir) return prev;
      const next = [...prev.filter((p) => !(p.x === x && p.y === y)), { partId: selectedPart, x, y, dir }];
      if (designCost(next) > budget) {
        showToast(`予算オーバー！（${budget}円まで）`);
        navigator.vibrate?.(40);
        return prev;
      }
      if (isStrokeStart) pushUndo(prev);
      sound.play("place");
      return next;
    });
  }, [tool, selectedPart, dir, pushUndo, showToast, budget]);

  const cellFromPointer = (e: React.PointerEvent): { x: number; y: number } | null => {
    const el = e.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * COLS);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * ROWS);
    if (x < 0 || x >= COLS || y < 0 || y >= ROWS) return null;
    return { x, y };
  };

  const onGridPointerDown = (e: React.PointerEvent) => {
    e.preventDefault();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const cell = cellFromPointer(e);
    strokeRef.current = { visited: new Set() };
    if (!cell) return;
    strokeRef.current.visited.add(`${cell.x},${cell.y}`);
    applyToolAt(cell.x, cell.y, true);
  };
  const onGridPointerMove = (e: React.PointerEvent) => {
    if (!strokeRef.current || e.buttons === 0) return;
    const cell = cellFromPointer(e);
    if (!cell) return;
    const key = `${cell.x},${cell.y}`;
    if (strokeRef.current.visited.has(key)) return;
    strokeRef.current.visited.add(key);
    applyToolAt(cell.x, cell.y, false);
  };
  const onGridPointerUp = () => { strokeRef.current = null; };

  const replaceDesign = (next: PlacedPart[], message: string) => {
    pushUndo(design);
    setDesign(next);
    sound.play("click");
    showToast(message);
  };

  const undo = () => {
    const prev = undoRef.current.pop();
    if (!prev) return;
    setUndoTick((n) => n + 1);
    setDesign(prev);
    sound.play("erase");
  };

  // ---- flight loop ----
  const launch = useCallback((designToFly: PlacedPart[]) => {
    sound.ensure();
    sound.play("click");
    let recentPilotLines: string[] = [];
    try {
      const raw = localStorage.getItem(PILOT_RECENT_KEY);
      if (raw) recentPilotLines = JSON.parse(raw) as string[];
    } catch { /* ignore */ }
    const flight = createFlight(designToFly, bestAlt, stage, recentPilotLines);
    setFlightStage(stage);
    setFlightBestAlt(bestAlt);
    flightRef.current = flight;
    // Muchaburi challenge applies when flying its course; the ghost
    // flies the same course simultaneously when one is set for it.
    flightChallengeRef.current = currentChallenge?.stageId === stage.id
      ? currentChallenge : null;
    if (ghostSetting && ghostSetting.stageId === stage.id) {
      ghostFlightRef.current = createFlight(ghostSetting.design, 0, stage, []);
      flightGhostLabelRef.current = ghostSetting.label;
    } else {
      ghostFlightRef.current = null;
      flightGhostLabelRef.current = "";
    }
    setGachaReward(null);
    savedForRef.current = null;
    doneAtRef.current = 0;
    setResult(null);
    setSaveState("idle");
    setSavedRank(null);
    setFirstClear(false);
    setUnlockedStageId(null);
    setNewMedals([]);
    setDailyInfo(null);
    // Snapshot already-earned titles so the result can celebrate only the
    // ones this flight newly earns (retroactive titles are in the baseline).
    setTitleBaseline(bestQuery.data
      ? titlesFor(stats, progress, bestQuery.data.totalFlights, ALL_STAGES, titleStats, playTitleStats)
          .filter((title) => title.achieved).map((title) => title.id)
      : null);
    setHud({
      alt: 0, maxAlt: 0, score: 0, speed: 0, phase: "countdown", countdown: "3", events: [],
      pilotText: flight.pilotText, pilotMood: flight.pilotMood, pilotSeq: flight.pilotSeq,
      hasCat: flight.hasCat, checks: missionChecks(flight), radar: radarState(flight),
      fuel: flightFuel(flight),
      gacha: flightChallengeRef.current
        ? evaluateChallenge(flightChallengeRef.current, summarizeFlight(flight, 0)).results
        : null,
      ghost: ghostFlightRef.current
        ? {
            alt: 0, ok: 0, total: missionChecks(ghostFlightRef.current).length,
            missionClear: false, fuel: flightFuel(ghostFlightRef.current),
          }
        : null,
    });
    setFlightSeq((n) => n + 1);
    setScreen("flight");
  }, [bestAlt, stage, bestQuery.data, stats, progress, titleStats, currentChallenge, ghostSetting, playTitleStats]);

  useEffect(() => {
    if (screen !== "flight") return;
    const canvas = canvasRef.current;
    const box = canvasBoxRef.current;
    const flight = flightRef.current;
    if (!canvas || !box || !flight) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const resize = () => {
      const rect = box.getBoundingClientRect();
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.max(1, Math.round(rect.width * dpr));
      canvas.height = Math.max(1, Math.round(rect.height * dpr));
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      flight.viewW = rect.width;
      flight.viewH = rect.height;
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(box);

    let raf = 0;
    let last = performance.now();
    let hudAt = 0;
    const frame = (now: number) => {
      const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
      last = now;
      // Game pace: physics runs a touch faster than real time so a full
      // flight to thousands of meters stays snappy to watch.
      stepFlight(flight, dt * flight.stage.pace);
      const ghostFlight = ghostFlightRef.current;
      if (ghostFlight && ghostFlight.phase !== "done") {
        stepFlight(ghostFlight, dt * ghostFlight.stage.pace);
        ghostFlight.sounds.length = 0;
      }
      for (const name of flight.sounds.splice(0)) {
        sound.play(name);
        if (name === "launch") navigator.vibrate?.(70);
        else if (name === "boom") navigator.vibrate?.(90);
        else if (name === "milestone") navigator.vibrate?.(25);
      }
      // Continuous wind/engine bed follows speed, thrust and spin.
      sound.setFlight({
        speed: flight.heroSpeed * (235 / flight.stage.speedCap),
        thrust: flight.thrustLevel,
        spin: flight.spinRate,
        active: flight.phase === "flying",
      });
      drawFlight(ctx, flight);
      if (ghostFlight) drawGhostOverlay(ctx, flight, ghostFlight);
      if (now - hudAt > 90) {
        hudAt = now;
        const ghostChecks = ghostFlight ? missionChecks(ghostFlight) : null;
        setHud({
          alt: flight.heroAlt,
          maxAlt: flight.maxAlt,
          score: flightScore(flight),
          speed: flight.heroSpeed,
          phase: flight.phase,
          countdown: countdownLabel(flight),
          events: flight.events.slice(-4),
          pilotText: flight.pilotText,
          pilotMood: flight.pilotMood,
          pilotSeq: flight.pilotSeq,
          hasCat: flight.hasCat,
          checks: missionChecks(flight),
          radar: radarState(flight),
          fuel: flightFuel(flight),
          gacha: flightChallengeRef.current
            ? evaluateChallenge(
                flightChallengeRef.current,
                summarizeFlight(flight, flightScore(flight)),
              ).results
            : null,
          ghost: ghostFlight && ghostChecks
            ? {
                alt: ghostFlight.mainY,
                ok: ghostChecks.filter((c) => c.ok).length,
                total: ghostChecks.length,
                missionClear: ghostFlight.missionClear,
                fuel: flightFuel(ghostFlight),
              }
            : null,
        });
      }
      if (flight.phase === "done" && savedForRef.current !== flight) {
        if (!doneAtRef.current) doneAtRef.current = now;
        // Let the wreck/confetti play for a beat before the result panel.
        if (now - doneAtRef.current > 800) {
          savedForRef.current = flight;
          const r: Result = {
            score: flightScore(flight),
            maxAlt: flight.maxAlt,
            rotations: flight.rotations,
            detachments: flight.detachments,
            explosions: flight.explosions,
            faults: flight.faults,
            duration: flight.t,
            reachedMoon: flight.reachedTarget || flight.mainReached,
            title: flightTitle(flight),
            design: flight.design,
            pilotFinal: flight.pilotFinal || flight.pilotText,
            pilotMood: flight.pilotMood,
            hasCat: flight.hasCat,
            stageId: flight.stage.id,
            cost: designCost(flight.design),
            thrustEndAt: flight.thrustEndAt,
            missionClear: flight.missionClear,
            mainReached: flight.mainReached,
            checks: missionChecks(flight),
            usedPilotLines: flight.usedPilotLines,
            rankPoints: flight.missionClear
              ? clearRank({
                  stage: flight.stage, nextStage: null, design: flight.design,
                  cost: designCost(flight.design), score: flightScore(flight),
                  maxAlt: flight.maxAlt, rotations: flight.rotations,
                  detachments: flight.detachments, explosions: flight.explosions,
                  faults: flight.faults, duration: flight.t, reached: true,
                  missionClear: true, failedChecks: [],
                  thrustEndAt: flight.thrustEndAt, hasCat: flight.hasCat,
                }).points
              : 0,
            dailyDone: false,
            dailyDate: todayJst(),
            maxSpeed: flight.maxMainSpeed,
            maxDownSpeed: flight.maxDownSpeed,
            maxLateral: flight.maxLateral,
            finishTiltDeg: flight.mainTiltDeg,
            firstExplosionSec: flight.firstExplosionAt,
            fuel: flight.fuelAtFinish ?? flightFuel(flight),
            gacha: null,
            ghost: null,
          };
          // Muchaburi judging + ghost versus (ghost fast-forwards to its
          // own finish so the comparison is over complete flights).
          const summary = summarizeFlight(flight, r.score);
          if (flightChallengeRef.current) {
            const judged = evaluateChallenge(flightChallengeRef.current, summary);
            r.gacha = {
              challenge: flightChallengeRef.current,
              results: judged.results,
              cleared: judged.cleared,
              multipliedScore: Math.round(r.score * flightChallengeRef.current.multiplier),
            };
            if (judged.cleared) completeRef.current(flightChallengeRef.current);
          }
          const ghostFlight = ghostFlightRef.current;
          if (ghostFlight) {
            let guard = 0;
            while (ghostFlight.phase !== "done" && guard++ < 20000) {
              stepFlight(ghostFlight, ghostFlight.stage.pace / 60);
              ghostFlight.sounds.length = 0;
            }
            const ghostSummary = summarizeFlight(ghostFlight, flightScore(ghostFlight));
            const outcome = versusOutcome(summary, ghostSummary);
            r.ghost = {
              outcome,
              mineArt: artisticScore(summary, flight.stage),
              ghostArt: artisticScore(ghostSummary, flight.stage),
              ghostScore: ghostSummary.score,
              ghostParts: ghostFlight.design.length,
              ghostMissionClear: ghostSummary.missionClear,
              ghostMaxAlt: ghostSummary.maxAlt,
              label: flightGhostLabelRef.current,
            };
            ghostRecordRef.current(outcome);
          }
          r.dailyDone = evaluateDaily(
            dailyChallengeFor(r.dailyDate, [flight.stage]),
            flight.stage,
            {
              stageId: r.stageId, missionClear: r.missionClear, cost: r.cost,
              rotations: r.rotations, detachments: r.detachments,
              explosions: r.explosions, hasCat: r.hasCat,
            },
          ) && dailyChallengeFor(r.dailyDate, ALL_STAGES.filter((st) => isStageUnlocked(st)))?.stageId === r.stageId;
          try {
            const raw = localStorage.getItem(PILOT_RECENT_KEY);
            const prev: string[] = raw ? JSON.parse(raw) as string[] : [];
            const merged = [...prev, ...flight.usedPilotLines].slice(-80);
            localStorage.setItem(PILOT_RECENT_KEY, JSON.stringify(merged));
          } catch { /* ignore */ }
          setResult(r);
          setSaveState("saving");
          recordRef.current(r);
          if (!flight.missionClear) sound.play("fanfare");
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      sound.stopFlight();
    };
  }, [screen, flightSeq]);

  const abortFlight = () => {
    if (flightRef.current) finishFlight(flightRef.current, "abort");
  };

  const overBudget = cost > budget;

  const adviceRef = useRef<{ result: Result; advice: Advice[] } | null>(null);
  const resultAdvice: Advice[] = (() => {
    if (!result) return [];
    if (adviceRef.current?.result === result) return adviceRef.current.advice;
    let avoid: string[] = [];
    try {
      const raw = localStorage.getItem(ADVICE_KEY);
      if (raw) avoid = JSON.parse(raw) as string[];
    } catch { /* ignore */ }
    const rStage = stageById(result.stageId);
    const rIdx = stageIndex(result.stageId);
    const advice = buildAdvice({
      stage: rStage,
      nextStage: rIdx + 1 < ALL_STAGES.length ? ALL_STAGES[rIdx + 1]! : null,
      design: result.design,
      cost: result.cost,
      score: result.score,
      maxAlt: result.maxAlt,
      rotations: result.rotations,
      detachments: result.detachments,
      explosions: result.explosions,
      faults: result.faults,
      duration: result.duration,
      reached: result.reachedMoon,
      missionClear: result.missionClear,
      failedChecks: result.checks.filter((c) => !c.ok).map((c) => ({ label: c.label, detail: c.detail })),
      thrustEndAt: result.thrustEndAt,
      hasCat: result.hasCat,
      maxSpeed: result.maxSpeed,
      maxDownSpeed: result.maxDownSpeed,
      maxLateral: result.maxLateral,
      finishTiltDeg: result.finishTiltDeg,
      firstExplosionSec: result.firstExplosionSec,
      // Saved progress so that, after the full clear, the experiment
      // and the cat's challenge can quietly aim at unfinished goals.
      postgame: bestQuery.data ? {
        stages: ALL_STAGES,
        progress,
        stats,
        titleStats,
        totalFlights: bestQuery.data.totalFlights,
        dailyLabel: daily?.label ?? null,
        dailyDoneToday: dailyDoneToday || result.dailyDone,
        dailyDoneThisFlight: result.dailyDone && !dailyDoneToday,
      } : undefined,
    }, avoid);
    adviceRef.current = { result, advice };
    try {
      // Remember the last few flights' suggestions so the same target
      // or wording does not come back right away.
      const ids = advice.map((a) => a.id);
      const history = [...avoid.filter((id) => !ids.includes(id)), ...ids].slice(-12);
      localStorage.setItem(ADVICE_KEY, JSON.stringify(history));
    } catch { /* ignore */ }
    return advice;
  })();
  const resultRank = result && result.missionClear
    ? clearRank({
        stage: stageById(result.stageId),
        nextStage: null,
        design: result.design,
        cost: result.cost,
        score: result.score,
        maxAlt: result.maxAlt,
        rotations: result.rotations,
        detachments: result.detachments,
        explosions: result.explosions,
        faults: result.faults,
        duration: result.duration,
        reached: true,
        missionClear: true,
        failedChecks: [],
        thrustEndAt: result.thrustEndAt,
        hasCat: result.hasCat,
      })
    : null;

  const newTitles = result && saveState === "saved" && titleBaseline
    ? titlesFor(stats, progress, bestQuery.data?.totalFlights ?? 0, ALL_STAGES, titleStats, playTitleStats)
        .filter((title) => title.achieved && !titleBaseline.includes(title.id))
    : [];

  const selectStage = (target: StageDef) => {
    if (!isStageUnlocked(target)) {
      showToast(target.group === "extra"
        ? "🔒 外伝コースは冥王星ミッション制覇後に解放されるよ"
        : `🔒 ${STAGES[STAGES.findIndex((x) => x.id === target.id) - 1]!.name}をミッション制覇すると${target.name}が解放されるよ`);
      navigator.vibrate?.(40);
      return;
    }
    if (target.id === stage.id) return;
    sound.play("click");
    setStageId(target.id);
    setMissionOpen(false);
    showToast(
      cost > target.budget
        ? `${target.emoji}${target.name}（予算${target.budget}円）今の設計は予算オーバー中`
        : `${target.emoji}${target.name}「${target.mission.title}」条件：${target.mission.condition}`,
    );
  };
  const switchTab = (tab: "planet" | "extra") => {
    sound.play("click");
    setCourseTab(tab);
    try { localStorage.setItem("rocket-course-tab-v1", tab); } catch { /* ignore */ }
    if (tab === "extra" && !extraUnlocked) {
      showToast("🔒 外伝コースは冥王星ミッション制覇後に解放されるよ");
    }
  };
  const tabStages = courseTab === "extra" ? EXTRA_STAGES : STAGES;

  // Small breathing margin only. OneScreen's height is 100dvh minus the
  // host header, top inset and max(bottom bar, safe-area-inset-bottom), so
  // the column already ends above Muse's bottom bar / the home indicator
  // (and, in a future GitHub Pages build, above Safari's toolbar via dvh).
  // The old 84px Muse-menu clearance double-counted that and starved the
  // design grid; the freed height now goes to bigger grid cells.
  const bottomSpacer = <div aria-hidden className="h-2 shrink-0" />;

  return (
    <OneScreen maxWidth="34rem" className="relative bg-[#101a33] text-[#fff8ec]">
      {screen === "build" ? (
        <>
          {/* Header: goal + budget + history/sound. Short labels, never truncated. */}
          <div className="flex items-center gap-2 px-3 pt-1">
            <div className="min-w-0 flex-1">
              <div className="flex min-w-0 items-baseline gap-1.5">
                <span className="shrink-0 text-base leading-none">{stage.emoji}</span>
                <span className="min-w-0 truncate text-[14px] font-extrabold">{stage.group === "extra" ? stage.shortName : `${stage.name}まで${fmt(stage.targetAlt)}m`}</span>
                <span className="shrink-0 whitespace-nowrap text-[10px] font-bold text-[#8fb3e8]">制覇{conquered + extraConquered}/15</span>
              </div>
              <div className="mt-0.5 flex items-center gap-1.5">
                <div className="h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-white/15">
                  <div
                    className={`h-full rounded-full transition-all ${overBudget ? "bg-[#e63b2e]" : "bg-[#ffc93c]"}`}
                    style={{ width: `${Math.min(100, (cost / budget) * 100)}%` }}
                  />
                </div>
                <span className={`shrink-0 text-[12px] font-extrabold tabular-nums ${overBudget ? "text-[#ff8a7a]" : ""}`}>
                  {cost}/{budget}円
                </span>
                <span
                  role="status"
                  aria-label={partsCap === null
                    ? `現在のパーツ総数 ${design.length}個`
                    : `現在のパーツ総数 ${design.length}個、無茶振りの上限 ${partsCap}個${partsCapState === "over" ? `、${design.length - partsCap}個超過` : partsCapState === "exact" ? "、上限ちょうどで達成" : `、あと${partsCap - design.length}個まで`}`}
                  className={`shrink-0 whitespace-nowrap rounded-full px-1.5 py-0.5 text-[11px] font-black leading-tight tabular-nums ${
                    partsCapState === "over"
                      ? "bg-[#e63b2e] text-white"
                      : partsCapState === "exact"
                        ? "bg-[#3f9e4d] text-white"
                        : "bg-white/10 text-[#c9d6f2]"
                  }`}
                >
                  {partsCap === null
                    ? <>🧩パーツ <b className="text-white">{design.length}個</b></>
                    : <>🧩パーツ {design.length}/上限{partsCap}個{partsCapState === "over" ? " ⚠️" : partsCapState === "exact" ? " ✓" : ""}</>}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => { sound.play("click"); setShowHistory(true); }}
              className="flex h-9 shrink-0 items-center gap-1 rounded-2xl bg-[#ffc93c] px-2.5 text-[13px] font-extrabold text-[#23202b] active:scale-95"
              aria-label="ベスト5履歴を見る"
            >
              🏆 履歴
            </button>
            <button
              type="button"
              onClick={() => { sound.play("click"); setShowCollection(true); }}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-base active:scale-95"
              aria-label="コレクション（メダルと称号）を見る"
            >
              🎖️
            </button>
            <button
              type="button"
              onClick={() => setSoundOn((v) => !v)}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl bg-white/10 text-base active:scale-95"
              aria-label={soundOn ? "音を消す" : "音を出す"}
            >
              {soundOn ? "🔊" : "🔇"}
            </button>
          </div>

          {/* Course tabs: planet tour / extra courses, plus the muchaburi
              gacha and ghost-versus entries in the same row (grid height
              is untouched). */}
          <div className="flex gap-1 px-3 pt-0.5" role="tablist" aria-label="コースの種類と遊びモード">
            <button
              type="button" role="tab" aria-selected={courseTab === "planet"}
              aria-label={`惑星制覇コース（制覇${conquered}/9）`}
              onClick={() => switchTab("planet")}
              className={`h-7 min-h-0 flex-1 whitespace-nowrap rounded-full text-[11px] font-black active:scale-95 ${courseTab === "planet" ? "bg-[#ffc93c] text-[#23202b]" : "bg-white/10 text-[#c9d6f2]"}`}
            >
              🪐惑星 {conquered}/9
            </button>
            <button
              type="button" role="tab" aria-selected={courseTab === "extra"}
              aria-label={extraUnlocked ? `外伝コース（制覇${extraConquered}/6）` : "外伝コース（冥王星ミッション制覇後に解放）"}
              onClick={() => switchTab("extra")}
              className={`h-7 min-h-0 flex-1 whitespace-nowrap rounded-full text-[11px] font-black active:scale-95 ${courseTab === "extra" ? "bg-[#ff7bac] text-[#23202b]" : "bg-white/10 text-[#c9d6f2]"}`}
            >
              {extraUnlocked ? `✨外伝 ${extraConquered}/6` : "🔒外伝"}
            </button>
            <button
              type="button"
              aria-label={currentChallenge
                ? `猫の無茶振りガチャ：${stageById(currentChallenge.stageId).shortName}で${currentChallenge.rarity}の挑戦中。スタンプ${playState.stamps.length}/${PARTS.length}`
                : "猫の無茶振りガチャを開く"}
              onClick={() => { sound.play("click"); setShowMuchaburi(true); }}
              className="relative h-7 min-h-0 flex-1 whitespace-nowrap rounded-full bg-[#7a4a12] text-[11px] font-black text-[#ffc93c] active:scale-95"
            >
              🎰無茶振り
              {currentChallenge && (
                <span aria-hidden className="absolute -right-0.5 -top-1 rounded-full bg-[#e63b2e] px-1 text-[8px] font-black leading-tight text-white">
                  {currentChallenge.rarity}
                </span>
              )}
            </button>
            <button
              type="button"
              aria-label={ghostSetting
                ? `ゴースト対戦：${stageById(ghostSetting.stageId).shortName}にゴースト設定中。設計図コードもここ`
                : "ゴースト対戦と設計図コードを開く"}
              onClick={() => { sound.play("click"); setGhostExportCode(""); setShowGhost(true); }}
              className="relative h-7 min-h-0 flex-1 whitespace-nowrap rounded-full bg-[#274b73] text-[11px] font-black text-[#a8e0e4] active:scale-95"
            >
              👻ゴースト
              {ghostSetting && (
                <span aria-hidden className="absolute -right-0.5 -top-1 rounded-full bg-[#3d7bd6] px-1 text-[8px] font-black leading-tight text-white">
                  ON
                </span>
              )}
            </button>
          </div>

          {/* Stage strip: the conquest tour at a glance. Cleared planets
              carry a stamp, the next one glows, later ones stay locked. */}
          <div
            className="flex items-end gap-0.5 px-3 pt-0.5"
            role="listbox"
            aria-label={courseTab === "extra" ? "外伝コース選択" : "ステージ選択（月から冥王星）"}
          >
            {tabStages.map((st) => {
              const cleared = missionClearedIds.has(st.id);
              const reachedOnly = !cleared && clearedIds.has(st.id);
              const unlocked = isStageUnlocked(st);
              const selected = st.id === stage.id;
              const isNext = unlocked && !cleared;
              return (
                <button
                  key={st.id}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  aria-label={`${st.shortName} 目標${fmt(st.targetAlt)}メートル 予算${st.budget}円 ミッション「${st.mission.title}」${st.mission.condition}${cleared ? " 制覇済み" : reachedOnly ? " 到達済み・ミッション未完" : unlocked ? "" : " ロック中"}`}
                  onClick={() => selectStage(st)}
                  className={`relative flex min-w-0 flex-1 flex-col items-center rounded-xl px-0 pb-0.5 pt-0.5 active:scale-95 ${
                    selected
                      ? "bg-[#ffc93c] text-[#23202b]"
                      : unlocked
                        ? "bg-white/[0.08] text-[#fff8ec]"
                        : "bg-white/[0.04] text-[#8fb3e8] opacity-60"
                  }`}
                >
                  <span className="relative text-[16px] leading-none">
                    {unlocked ? st.emoji : "🔒"}
                    {cleared && (
                      <span
                        aria-hidden
                        className="absolute -right-2.5 -top-1 rotate-[-12deg] rounded-sm border border-[#c22e20] bg-[#101a33]/70 px-0.5 text-[7.5px] font-black leading-tight text-[#ff6b5e]"
                      >
                        制覇
                      </span>
                    )}
                    {reachedOnly && (
                      <span
                        aria-hidden
                        className="absolute -right-3 -top-1 rotate-[-12deg] rounded-sm border border-[#7ec8f7] bg-[#16213d]/70 px-0.5 text-[7px] font-black leading-tight text-[#7ec8f7]"
                      >
                        到達済
                      </span>
                    )}
                    {isNext && !selected && (
                      <span aria-hidden className="absolute -right-2.5 -top-1 text-[9px]">✨</span>
                    )}
                  </span>
                  <span className="max-w-full truncate whitespace-nowrap text-[9px] font-extrabold leading-tight">
                    {st.shortName}
                  </span>
                  <span className={`whitespace-nowrap text-[8px] font-bold leading-tight tabular-nums ${selected ? "text-[#7a4a12]" : "text-[#8fb3e8]"}`}>
                    {st.targetAlt >= 10000 ? `${st.targetAlt / 1000}km` : `${fmt(st.targetAlt)}m`}
                  </span>
                </button>
              );
            })}
          </div>

          {/* Stats strip */}
          <div className="flex items-center justify-between gap-1 overflow-hidden px-3 pt-0.5 text-[10.5px] font-bold leading-tight text-[#c9d6f2]">
            <span className="shrink-0 whitespace-nowrap">重さ <b className="text-white tabular-nums">{mass}</b></span>
            <span className="shrink-0 whitespace-nowrap">推力比 <b className={`tabular-nums ${twr >= 1 ? "text-[#8fe388]" : "text-[#ff8a7a]"}`}>{twr.toFixed(2)}</b></span>
            <span className="shrink-0 whitespace-nowrap" style={{ color: stability.color }}>{stability.label}</span>
            <span
              role="status"
              aria-label={fuelInfo.consumers === 0
                ? `燃料を使うパーツなし${fuelInfo.tanks > 0 ? `、燃料タンク${fuelInfo.tanks}個だけでは飛べません` : ""}`
                : `燃料合計${fmtSec(fuelInfo.totalSeconds)}秒分、燃料を使うパーツ${fuelInfo.consumers}個、タンク${fuelInfo.tanks}個、推定燃焼時間は最長${fmtSec(fuelInfo.longestBurn)}秒${fuelInfo.warning ? `。${fuelInfo.warning}` : ""}`}
              title="燃料はパーツごとの燃焼秒数の合計（このコースの燃料性能込み）"
              className={`shrink-0 whitespace-nowrap tabular-nums ${fuelInfo.warning ? "text-[#ffc93c]" : ""}`}
            >
              ⛽{fuelInfo.consumers === 0
                ? <b className="text-[#8fb3e8]">燃料なし</b>
                : <><b className="text-white">{fmtSec(fuelInfo.totalSeconds)}秒分</b>・消費{fuelInfo.consumers}個</>}
            </span>
            {bestScore !== undefined && (
              <span className="min-w-0 truncate whitespace-nowrap text-[#ffc93c]">ベスト <b className="tabular-nums">{fmt(bestScore)}点</b></span>
            )}
          </div>

          {/* Dedicated slot under the stats: completion toasts live here so
              they never cover 重さ・推力比・パーツ数. When idle it shows the
              balance guide (centre of mass vs thrust centre). */}
          <div className="flex h-[22px] items-center gap-2 px-3 pt-[1px]">
            <div className="min-w-0 flex-1">
              {toast ? (
                <span
                  key={toast}
                  className="toast-in inline-block max-w-full truncate rounded-full bg-[#fff3d6] px-3 py-0.5 text-[11px] font-extrabold leading-tight text-[#23202b] shadow"
                  role="status"
                >
                  {toast}
                </span>
              ) : currentChallenge ? (
                <button
                  type="button"
                  onClick={() => { sound.play("click"); setShowMuchaburi(true); }}
                  aria-label={`無茶振り挑戦中：${stageById(currentChallenge.stageId).shortName} ${currentChallenge.conditions.map((c) => c.label).join("、")}。ガチャを開く`}
                  className="block min-h-0 max-w-full truncate text-left text-[11px] font-extrabold leading-tight text-[#ff9ecb]"
                >
                  🎰{currentChallenge.rarity} {stageById(currentChallenge.stageId).shortName}：
                  {PART_BY_ID.get(currentChallenge.heroPartId)?.emoji}
                  {PART_BY_ID.get(currentChallenge.heroPartId)?.name}が主役
                  {partsCap !== null && (
                    <span className={partsCapState === "over" ? "text-[#ff8a7a]" : partsCapState === "exact" ? "text-[#8fe388]" : "text-white"}>
                      ・🧩{design.length}/上限{partsCap}個{partsCapState === "over" ? "⚠️" : partsCapState === "exact" ? "✓" : ""}
                    </span>
                  )}
                  {currentChallenge.stageId === stage.id ? "（このコースで挑戦中）" : "（コースが違うよ）"}
                  {playState.gachaStreak > 0 ? ` 🔥${playState.gachaStreak}連続` : ""}
                </button>
              ) : ghostSetting ? (
                <button
                  type="button"
                  onClick={() => { sound.play("click"); setShowGhost(true); }}
                  aria-label={`ゴースト設定中：${stageById(ghostSetting.stageId).shortName}。ゴースト対戦を開く`}
                  className="block min-h-0 max-w-full truncate text-left text-[11px] font-extrabold leading-tight text-[#a8e0e4]"
                >
                  👻 {stageById(ghostSetting.stageId).shortName}にゴースト設定中
                  {ghostSetting.stageId === stage.id ? "（発射で対戦！）" : "（コースが違うよ）"}
                </button>
              ) : daily ? (
                <button
                  type="button"
                  onClick={() => { sound.play("click"); setShowCollection(true); }}
                  aria-label={`今日の日替わりチャレンジ：${daily.label}${dailyDoneToday ? "（達成済み）" : ""}。コレクションを開く`}
                  className="block min-h-0 max-w-full truncate text-left text-[11px] font-extrabold leading-tight text-[#ffc93c]"
                >
                  📅 {daily.label}{dailyDoneToday ? " ✅達成" : ""}{stats.dailyStreak > 0 ? ` 🔥${stats.dailyStreak}日連続` : ""}
                </button>
              ) : (
                <span className="block truncate text-[11px] font-bold text-[#8fb3e8]">
                  {stage.flavor}（燃料×{stage.fuelMul}）
                </span>
              )}
            </div>
            <div
              className="flex shrink-0 items-center gap-1.5"
              title="重心（白）と推力の中心（橙）の偏り。目安だよ"
              aria-label={`バランス ${balanceLabel}`}
            >
              <span className="text-[10px] font-extrabold text-[#8fb3e8]">バランス</span>
              <span className="relative h-2.5 w-[58px] rounded-full bg-white/15">
                <span className="absolute left-1/2 top-[-2px] h-[14px] w-px bg-white/50" />
                {balance.thrustX !== null && (
                  <span
                    className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#23202b] bg-[#ff8a3c]"
                    style={{ left: `${(balance.thrustX / (COLS - 1)) * 100}%` }}
                  />
                )}
                <span
                  className="absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#23202b] bg-white"
                  style={{ left: `${(balance.comX / (COLS - 1)) * 100}%` }}
                />
              </span>
              <span
                className="whitespace-nowrap text-[10px] font-extrabold"
                style={{
                  color: balance.offset === null || Math.abs(balance.offset) >= 0.9
                    ? "#ff8a7a"
                    : Math.abs(balance.offset) >= 0.35 ? "#ffc93c" : "#8fe388",
                }}
              >
                {balanceLabel}
              </span>
            </div>
          </div>

          {/* Mission card: why we go there + the clear condition. Reaching
              the altitude alone is not conquest. Compact so the design
              grid keeps its height on a phone: the story is one truncated
              line (tap to read it in full), while the condition and hint
              below are always shown in full. */}
          <div className="mx-3 mt-0.5 rounded-xl bg-[#fff3d6] px-2.5 py-[3px] text-[#23202b]" aria-label={`ミッション ${stage.mission.title} ${stage.mission.condition}`}>
            <button
              type="button"
              onClick={() => setMissionOpen((v) => !v)}
              aria-expanded={missionOpen}
              aria-label={missionOpen ? "ミッションの物語を閉じる" : "ミッションの物語を全文読む"}
              className="flex min-h-0 w-full min-w-0 items-baseline gap-1.5 text-left"
            >
              <span className="shrink-0 whitespace-nowrap text-[12px] font-black leading-tight">🎯 {stage.mission.title}</span>
              <span className={`shrink-0 whitespace-nowrap rounded-full px-1.5 py-px text-[9px] font-black leading-tight ${missionClearedIds.has(stage.id) ? "bg-[#c22e20] text-white" : clearedIds.has(stage.id) ? "bg-[#3d7bd6] text-white" : "bg-[#e8dcc0] text-[#7a4a12]"}`}>
                {missionClearedIds.has(stage.id) ? "制覇済み" : clearedIds.has(stage.id) ? "到達済・ミッション未完" : "ミッション未制覇"}
              </span>
              {!missionOpen && (
                <span className="min-w-0 flex-1 truncate text-[10.5px] font-bold leading-tight text-[#7a4a12]">{stage.mission.story}</span>
              )}
              <span aria-hidden className="ml-auto shrink-0 text-[10px] font-black leading-tight text-[#b3541e]">{missionOpen ? "▲" : "▼"}</span>
            </button>
            {missionOpen && (
              <div className="text-[11px] font-bold leading-snug text-[#7a4a12]">{stage.mission.story}</div>
            )}
            <div className="text-[11px] font-extrabold leading-snug">
              条件：{stage.mission.condition}
              <span className="font-bold text-[#8a7a5c]">（{stage.mission.hint}）</span>
            </div>
          </div>

          {/* Design grid — the hero. Paint by dragging. */}
          <OneScreen.Fill className="px-3 pt-0.5">
            <div ref={gridBoxRef} className="flex h-full min-h-0 items-center justify-center overflow-hidden">
              <div
                role="application"
                aria-label="ロケット設計グリッド。なぞってパーツを置けます"
                className="relative touch-none select-none overflow-hidden rounded-2xl border-2 border-[#3d5a99] bg-[#16213d]"
                style={{
                  width: cellPx * COLS,
                  height: cellPx * ROWS,
                  backgroundImage:
                    "linear-gradient(rgba(126,200,247,0.14) 1px, transparent 1px), linear-gradient(90deg, rgba(126,200,247,0.14) 1px, transparent 1px)",
                  backgroundSize: `${cellPx}px ${cellPx}px`,
                }}
                onPointerDown={onGridPointerDown}
                onPointerMove={onGridPointerMove}
                onPointerUp={onGridPointerUp}
                onPointerCancel={onGridPointerUp}
                onContextMenu={(e) => e.preventDefault()}
              >
                {design.map((p) => {
                  const d = PART_BY_ID.get(p.partId);
                  if (!d) return null;
                  return (
                    <div
                      key={`${p.x},${p.y}`}
                      className="absolute flex items-center justify-center rounded-[22%] border-2 border-[#23202b]/70"
                      style={{
                        left: p.x * cellPx + 1,
                        top: p.y * cellPx + 1,
                        width: cellPx - 2,
                        height: cellPx - 2,
                        background: d.color,
                        fontSize: cellPx * 0.58,
                        lineHeight: 1,
                      }}
                    >
                      <span
                        style={
                          d.directional && p.dir !== 0
                            ? { display: "inline-block", transform: `rotate(${p.dir * 90}deg)` }
                            : undefined
                        }
                      >
                        {d.emoji}
                      </span>
                      {d.directional && (
                        <span
                          className="absolute flex items-center justify-center rounded-full bg-[#23202b] font-extrabold text-white"
                          style={{
                            width: Math.max(13, cellPx * 0.34),
                            height: Math.max(13, cellPx * 0.34),
                            fontSize: Math.max(9, cellPx * 0.26),
                            right: -2,
                            top: -2,
                          }}
                        >
                          {DIR_ARROWS[p.dir]}
                        </span>
                      )}
                    </div>
                  );
                })}
                {/* Balance guide: centre of mass (cyan) vs thrust centre
                    (orange). Aligned lines ≈ flies straight; apart ≈ spins.
                    A rough guide, not a prediction. */}
                {design.length > 0 && (
                  <>
                    <div
                      aria-hidden
                      className="pointer-events-none absolute top-0 h-full border-l-2 border-dashed border-[#7ec8f7]/80"
                      style={{ left: (balance.comX + 0.5) * cellPx }}
                    >
                      <span className="absolute left-0.5 top-0.5 whitespace-nowrap rounded bg-[#101a33]/85 px-1 text-[9px] font-extrabold text-[#7ec8f7]">
                        重心
                      </span>
                    </div>
                    {balance.thrustX !== null && (
                      <div
                        aria-hidden
                        className="pointer-events-none absolute top-0 h-full border-l-2 border-dashed border-[#ff8a3c]/85"
                        style={{ left: (balance.thrustX + 0.5) * cellPx }}
                      >
                        <span className="absolute left-0.5 top-[18px] whitespace-nowrap rounded bg-[#101a33]/85 px-1 text-[9px] font-extrabold text-[#ff8a3c]">
                          推力
                        </span>
                      </div>
                    )}
                  </>
                )}
                {design.length === 0 && (
                  <div className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm font-bold text-[#8fb3e8]">
                    下のパーツを選んで、ここをなぞって置いてね
                  </div>
                )}
                <div className="pointer-events-none absolute inset-x-0 bottom-0 h-[7%] bg-gradient-to-t from-[#3f9e4d]/50 to-transparent" />
              </div>
            </div>
          </OneScreen.Fill>

          {/* Selected part info */}
          <div className="flex min-h-[19px] items-center gap-1.5 px-3 pt-[1px] text-[11.5px] leading-tight">
            <span className="shrink-0 font-extrabold">
              {tool === "erase" ? "🧽 消しゴム" : tool === "rotate" ? "🔄 回す" : `${selectedDef.emoji} ${selectedDef.name}`}
            </span>
            <span className="min-w-0 flex-1 truncate text-[#c9d6f2]">
              {tool === "erase"
                ? "なぞったパーツを消す"
                : tool === "rotate"
                  ? "推力パーツをタップで向き変更"
                  : `${selectedDef.desc}${selectedDef.directional ? `（${DIR_NAMES[dir]}）` : ""}`}
            </span>
            {fuelInfo.warning ? (
              <span
                role="alert"
                className="shrink-0 whitespace-nowrap rounded-full bg-[#e63b2e] px-1.5 py-0.5 text-[10px] font-black leading-tight text-white"
              >
                {fuelInfo.warning}
              </span>
            ) : fuelInfo.consumers > 0 ? (
              <span
                role="status"
                aria-label={`推定燃焼時間：最後の推力が止まるまで約${fmtSec(fuelInfo.longestBurn)}秒（タンク${fuelInfo.tanks}個）`}
                title="推定燃焼時間（最後の推力が止まるまで）"
                className="shrink-0 whitespace-nowrap rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-black leading-tight text-[#ffc93c] tabular-nums"
              >
                ⛽最長{fmtSec(fuelInfo.longestBurn)}秒
              </span>
            ) : null}
          </div>

          {/* Parts palette */}
          <div className="no-scrollbar flex gap-1.5 overflow-x-auto px-3 pb-[1px] pt-[1px]" aria-label="パーツ棚">
            {PARTS.map((p) => {
              const active = tool === "place" && selectedPart === p.id;
              const used = partCounts.get(p.id) ?? 0;
              const isHero = challengeHere?.heroPartId === p.id && heroNeed !== null;
              const heroMet = isHero && used >= (heroNeed ?? 0);
              const fuelNote = p.id === "tank"
                ? "。燃料タンク：エンジン全部の燃焼+4秒、ブースター全部+2秒（1個あたり）"
                : p.fuel > 0
                  ? `。燃料消費あり：基本${p.fuel}秒分${TANK_BONUS[p.id] ? `、タンク1個で+${TANK_BONUS[p.id]}秒` : "、タンクでは伸びない"}`
                  : "。燃料なし";
              return (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`${p.name} ${p.cost}円、現在の設計で${used}個使用中${fuelNote}${isHero ? `。無茶振りの主役で${heroNeed}個以上必要、${heroMet ? "達成中" : `あと${(heroNeed ?? 0) - used}個`}` : ""}`}
                  aria-pressed={active}
                  onClick={() => { setSelectedPart(p.id); setTool("place"); sound.play("click"); }}
                  className={`relative flex w-[56px] shrink-0 flex-col items-center rounded-xl border-2 px-0.5 py-[1px] active:scale-95 ${
                    active ? "border-[#ffc93c] bg-[#fff3d6] text-[#23202b]" : "border-white/10 bg-white/[0.07] text-[#fff8ec]"
                  } ${isHero && !active ? "border-[#ff7bac]" : ""}`}
                >
                  {(p.fuel > 0 || p.id === "tank") && (
                    <span
                      aria-hidden
                      title={p.id === "tank" ? "エンジン+4秒・ブースター+2秒/個" : `燃料消費：基本${p.fuel}秒分`}
                      className="absolute left-0.5 top-0.5 z-10 whitespace-nowrap rounded-full bg-[#7a4a12] px-1 text-[8.5px] font-black leading-[14px] text-[#ffc93c] ring-1 ring-[#ffc93c]/50"
                    >
                      {p.id === "tank" ? "⛽+4秒" : "⛽"}
                    </span>
                  )}
                  {(used > 0 || isHero) && (
                    <span
                      aria-hidden
                      className={`absolute right-0.5 top-0.5 z-10 whitespace-nowrap rounded-full px-1 text-[9px] font-black leading-[14px] tabular-nums ${
                        isHero
                          ? heroMet ? "bg-[#3f9e4d] text-white" : "bg-[#e63b2e] text-white"
                          : "bg-[#101a33] text-[#ffc93c] ring-1 ring-white/35"
                      }`}
                    >
                      {isHero ? `${used}/${heroNeed}${heroMet ? "✓" : ""}` : `×${used}`}
                    </span>
                  )}
                  <span className="text-[17px] leading-none">{p.emoji}</span>
                  <span className="w-full truncate text-center text-[10px] font-extrabold leading-tight">{p.name}</span>
                  <span className={`text-[10px] font-bold leading-tight tabular-nums ${active ? "text-[#b3541e]" : "text-[#ffc93c]"}`}>
                    {p.cost}円
                  </span>
                </button>
              );
            })}
          </div>

          {/* Tools row */}
          <div className="flex items-center gap-1 px-3 pt-[1px]">
            <select
              aria-label="プリセットを選ぶ"
              className="h-9 w-[88px] shrink-0 rounded-xl bg-white/10 px-2 text-[12px] font-extrabold text-[#fff8ec] [&>option]:text-[#23202b]"
              value=""
              onChange={(e) => {
                const preset = PRESETS.find((p) => p.id === e.target.value);
                if (!preset) return;
                // Same preset personality, reinforced to this stage's
                // budget — the total rises on later stages.
                const design = presetDesign(preset.id, stage);
                replaceDesign(
                  design,
                  `${preset.name}をセットしたよ（🧩${design.length}パーツ・${designCost(design)}円・残り${budget - designCost(design)}円で改良してね）`,
                );
              }}
            >
              <option value="">プリセット</option>
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <button type="button" aria-label="おまかせで組み立てる"
              onClick={() => { const d = randomDesign(budget); replaceDesign(d, `おまかせ暴走ロケット完成！（🧩${d.length}パーツ・${designCost(d)}円）`); }}
              className="h-9 shrink-0 rounded-xl bg-white/10 px-1.5 text-[11px] font-extrabold active:scale-95">🎲 おまかせ</button>
            <button type="button" aria-label={`向きを変える。今は${DIR_NAMES[dir]}`}
              onClick={() => { setDir((d) => (d + 1) % 4); sound.play("click"); }}
              className="h-9 w-9 shrink-0 rounded-xl bg-white/10 text-base font-extrabold active:scale-95">{DIR_ARROWS[dir]}</button>
            <button type="button" aria-label="消しゴム" aria-pressed={tool === "erase"}
              onClick={() => { setTool(tool === "erase" ? "place" : "erase"); sound.play("click"); }}
              className={`h-9 w-9 shrink-0 rounded-xl text-base active:scale-95 ${tool === "erase" ? "bg-[#ffc93c]" : "bg-white/10"}`}>🧽</button>
            <button type="button" aria-label="向きを回すツール" aria-pressed={tool === "rotate"}
              onClick={() => { setTool(tool === "rotate" ? "place" : "rotate"); sound.play("click"); }}
              className={`h-9 w-9 shrink-0 rounded-xl text-base active:scale-95 ${tool === "rotate" ? "bg-[#ffc93c]" : "bg-white/10"}`}>🔄</button>
            <button type="button" aria-label="元に戻す" onClick={undo}
              disabled={undoRef.current.length === 0}
              className="h-9 w-9 shrink-0 rounded-xl bg-white/10 text-base active:scale-95 disabled:opacity-35">↩️</button>
            <button type="button" aria-label="全部消す"
              onClick={() => { if (design.length) replaceDesign([], "まっさらにしたよ"); }}
              className="h-9 w-9 shrink-0 rounded-xl bg-white/10 text-base active:scale-95">🗑️</button>
          </div>

          {/* Launch */}
          <div className="px-3 pt-1">
            <button
              type="button"
              disabled={design.length === 0 || overBudget}
              onClick={() => launch(design)}
              className="h-[48px] w-full rounded-2xl bg-[#e63b2e] text-[18px] font-black tracking-wide text-white shadow-[0_5px_0_#9c2318] transition active:translate-y-1 active:shadow-none disabled:bg-[#5b5f6b] disabled:shadow-none"
            >
              {design.length === 0 ? "パーツを置いてね" : overBudget ? "予算オーバー中" : "🚀 発射！"}
            </button>
          </div>
          {bottomSpacer}
        </>
      ) : (
        <>
          {/* HUD bar above the flight view — never over the rocket. */}
          <div className="flex items-stretch gap-1.5 px-3 pt-2">
            <div className="min-w-0 flex-[1.7] rounded-xl bg-white/[0.08] px-2.5 py-1">
              <div className="text-[10px] font-bold text-[#8fb3e8]">高度</div>
              <div
                className="whitespace-nowrap font-black leading-tight tabular-nums"
                style={{ fontSize: hudFontSize(`${fmt(hud.alt)}m`, 21) }}
              >
                {fmt(hud.alt)}<span style={{ fontSize: hudFontSize(`${fmt(hud.alt)}m`, 21) * 0.62 }}>m</span>
              </div>
            </div>
            <div className="min-w-0 flex-1 rounded-xl bg-white/[0.08] px-2 py-1">
              <div className="text-[10px] font-bold text-[#8fb3e8]">スコア</div>
              <div
                className="whitespace-nowrap font-black leading-tight tabular-nums text-[#ffc93c]"
                style={{ fontSize: hudFontSize(fmt(hud.score), 16) }}
              >
                {fmt(hud.score)}
              </div>
            </div>
            <div className="min-w-0 flex-1 rounded-xl bg-white/[0.08] px-2 py-1">
              <div className="text-[10px] font-bold text-[#8fb3e8]">速度</div>
              <div
                className="whitespace-nowrap font-black leading-tight tabular-nums"
                style={{
                  fontSize: hudFontSize(`${fmt(hud.speed)}m/s`, 16),
                  color: hud.speed > flightStage.speedCap * 0.64 ? "#ff8a3c" : hud.speed > flightStage.speedCap * 0.34 ? "#ffc93c" : undefined,
                }}
              >
                {fmt(hud.speed)}<span style={{ fontSize: hudFontSize(`${fmt(hud.speed)}m/s`, 16) * 0.66 }}>m/s</span>
              </div>
            </div>
            {!result && (
              <button
                type="button"
                onClick={abortFlight}
                aria-label="飛行を終えて結果を見る"
                className="flex w-11 shrink-0 items-center justify-center rounded-xl bg-white/10 text-base active:scale-95"
              >
                ⏹️
              </button>
            )}
          </div>
          {/* Fuel meter: full-width bar under the HUD, outside the canvas
              so it never covers the rocket, radar or angle dial. Colour
              shifts green -> yellow -> red; empty is called out. */}
          <div className="shrink-0 px-3 pt-1.5">
            {(() => {
              const fuel = hud.fuel;
              const pct = Math.round(fuel.ratio * 100);
              const empty = fuel.total > 0 && fuel.ratio <= 0;
              const low = fuel.total > 0 && !empty && fuel.ratio < 0.35;
              const color = fuelColor(fuel);
              return (
                <div
                  role="status"
                  aria-label={fuel.total <= 0
                    ? "燃料なし（燃料を使うパーツがありません）"
                    : empty
                      ? "燃料が空になりました。あとは惰性で進みます"
                      : `燃料残量${pct}%、${fmtSec(fuel.remaining)}秒分/${fmtSec(fuel.total)}秒分${low ? "、少なくなっています" : ""}`}
                  className="flex items-center gap-2 rounded-xl bg-white/[0.08] px-2.5 py-1"
                >
                  <span className={`shrink-0 whitespace-nowrap text-[11px] font-black ${empty ? "text-[#ff8a7a] motion-safe:animate-pulse" : ""}`}>
                    {fuel.total <= 0 ? "⛽燃料なし" : empty ? "⛽燃料切れ！" : "⛽燃料"}
                  </span>
                  <div aria-hidden className="relative h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-white/15">
                    <div
                      className="h-full rounded-full transition-[width] duration-150"
                      style={{ width: `${fuel.ratio * 100}%`, background: color }}
                    />
                    {[25, 50, 75].map((tick) => (
                      <span
                        key={tick}
                        className="absolute top-0 h-full w-px bg-[#101a33]/50"
                        style={{ left: `${tick}%` }}
                      />
                    ))}
                  </div>
                  <span
                    className={`shrink-0 whitespace-nowrap text-[13px] font-black tabular-nums ${empty ? "motion-safe:animate-pulse" : ""}`}
                    style={{ color }}
                  >
                    {fuel.total <= 0 ? "—" : `${low ? "⚠️" : ""}${pct}%`}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[10px] font-bold tabular-nums text-[#c9d6f2]">
                    {fuel.total <= 0
                      ? "消費パーツなし"
                      : empty
                        ? "あとは惰性"
                        : `${fmtSec(fuel.remaining)}/${fmtSec(fuel.total)}秒分`}
                  </span>
                </div>
              );
            })()}
          </div>
          {/* Flight view + vertical Moon gauge beside it (Earth at the
              bottom, Moon at the top) so climbing reads as climbing. The
              gauge sits outside the canvas: it never covers the rocket. */}
          <OneScreen.Fill className="px-3 pt-1.5">
            <div className="flex h-full gap-1.5">
              <div ref={canvasBoxRef} className="relative h-full min-w-0 flex-1 overflow-hidden rounded-2xl border-2 border-[#3d5a99]">
                <canvas ref={canvasRef} className="block" aria-label="ロケットの飛行画面" />
                {hud.phase === "countdown" && (
                  <div
                    key={hud.countdown}
                    className="countdown-pop pointer-events-none absolute left-1/2 top-2 -translate-x-1/2 rounded-full bg-[#e63b2e] px-5 py-1.5 text-[19px] font-black text-white shadow-lg"
                  >
                    {hud.countdown}…
                  </div>
                )}
              </div>
              <FlightRadar stage={flightStage} radar={hud.radar} bestAlt={flightBestAlt} />
            </div>
          </OneScreen.Fill>

          {/* Dedicated strip below the flight view: live log, then result.
              Nothing here ever covers the rocket. */}
          {result ? (
            <div className="max-h-[58%] shrink-0 overflow-y-auto px-3 pt-2">
              <div className="rounded-2xl bg-[#fff8ec] p-3 text-[#23202b]">
                <div className="flex items-baseline justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[17px] font-black">
                        {result.missionClear
                          ? `${stageById(result.stageId).emoji} ${stageById(result.stageId).shortName}ミッション制覇！`
                          : result.reachedMoon
                            ? `${stageById(result.stageId).emoji} ${stageById(result.stageId).shortName}到達…でも未制覇`
                            : `最高 ${fmt(result.maxAlt)}m`}
                      </span>
                      {result.missionClear && (
                        <span className="stamp-in shrink-0 rotate-[-10deg] rounded-md border-[2.5px] border-[#c22e20] px-1.5 py-0.5 text-[13px] font-black leading-none text-[#c22e20]">
                          {stageById(result.stageId).shortName}制覇
                        </span>
                      )}
                      {result.reachedMoon && !result.missionClear && (
                        <span className="shrink-0 rotate-[-6deg] rounded-md border-[2.5px] border-[#3d7bd6] px-1.5 py-0.5 text-[12px] font-black leading-none text-[#3d7bd6]">
                          到達・未制覇
                        </span>
                      )}
                      {resultRank && (
                        <span
                          className="shrink-0 rounded-md px-1.5 py-0.5 text-[13px] font-black leading-none text-white"
                          style={{
                            background: resultRank.rank === "S" ? "#e8a13a"
                              : resultRank.rank === "A" ? "#3f9e4d"
                              : resultRank.rank === "B" ? "#3d7bd6" : "#8a7a5c",
                          }}
                          aria-label={`クリアランク${resultRank.rank}`}
                        >
                          ランク{resultRank.rank}
                        </span>
                      )}
                    </div>
                    <div className="line-clamp-2 text-[12px] font-bold leading-snug text-[#b3541e]">
                      称号「{result.title}」
                      {resultRank
                        ? `・${resultRank.reasons.join("・")}`
                        : result.reachedMoon
                          ? `・足りない条件：${result.checks.filter((c) => !c.ok).map((c) => `${c.label}（${c.detail}）`).join("、")}`
                          : `・${stageById(result.stageId).name}まであと${fmt(Math.max(0, stageById(result.stageId).targetAlt - result.maxAlt))}m（到達率${Math.round((result.maxAlt / stageById(result.stageId).targetAlt) * 100)}%）`}
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="text-[10px] font-bold text-[#8a7a5c]">スコア</div>
                    <div className="text-[22px] font-black leading-none tabular-nums">{fmt(result.score)}</div>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-6 gap-1 text-center text-[10.5px] font-bold">
                  {(() => {
                    const cap = result.gacha?.challenge.conditions.find((c) => c.kind === "partsCap")?.value ?? null;
                    const n = result.design.length;
                    return (
                      <div
                        className={`rounded-lg py-1 ${cap === null ? "bg-[#f3e8cf]" : n > cap ? "bg-[#fde3de] text-[#a3271a]" : n === cap ? "bg-[#e8f3e2] text-[#2e5b26]" : "bg-[#f3e8cf]"}`}
                        aria-label={cap === null ? `使用パーツ合計 ${n}個` : `使用パーツ合計 ${n}個、無茶振りの上限 ${cap}個${n > cap ? "、超過" : n === cap ? "、上限ちょうど" : ""}`}
                      >
                        🧩 パーツ<br />
                        <span className="text-[13px] tabular-nums">{cap === null ? `${n}個` : `${n}/${cap}個`}</span>
                      </div>
                    );
                  })()}
                  <div className="rounded-lg bg-[#f3e8cf] py-1">🌀 回転<br /><span className="text-[13px] tabular-nums">{result.rotations.toFixed(1)}</span></div>
                  <div className="rounded-lg bg-[#f3e8cf] py-1">🧩 脱落<br /><span className="text-[13px] tabular-nums">{result.detachments}</span></div>
                  <div className="rounded-lg bg-[#f3e8cf] py-1">💥 爆発<br /><span className="text-[13px] tabular-nums">{result.explosions}</span></div>
                  <div className="rounded-lg bg-[#f3e8cf] py-1">🔧 故障<br /><span className="text-[13px] tabular-nums">{result.faults}</span></div>
                  <div className="rounded-lg bg-[#f3e8cf] py-1">⏱️ 飛行<br /><span className="text-[13px] tabular-nums">{result.duration.toFixed(0)}秒</span></div>
                </div>
                <div
                  className="mt-1.5 flex items-center gap-2 rounded-lg bg-[#f3e8cf] px-2 py-1.5"
                  role="status"
                  aria-label={result.fuel.total <= 0
                    ? "燃料なし（燃料を使うパーツがありませんでした）"
                    : `飛行終了時の燃料残量${Math.round(result.fuel.ratio * 100)}%、${fmtSec(result.fuel.remaining)}秒分/${fmtSec(result.fuel.total)}秒分`}
                >
                  <span className="shrink-0 whitespace-nowrap text-[11px] font-black">⛽ 燃料残量</span>
                  <div aria-hidden className="relative h-2.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[#e3d3ae]">
                    <div
                      className="h-full rounded-full"
                      style={{ width: `${result.fuel.ratio * 100}%`, background: fuelColor(result.fuel) }}
                    />
                  </div>
                  <span className="shrink-0 whitespace-nowrap text-[12px] font-black tabular-nums" style={{ color: result.fuel.total > 0 && result.fuel.ratio <= 0 ? "#c22e20" : undefined }}>
                    {result.fuel.total <= 0
                      ? "燃料なし"
                      : `${Math.round(result.fuel.ratio * 100)}%（${fmtSec(result.fuel.remaining)}/${fmtSec(result.fuel.total)}秒分）${result.fuel.ratio <= 0 ? "・空っぽ" : ""}`}
                  </span>
                </div>
                <div className="mt-2 rounded-lg bg-[#fff3d6] px-2 py-1.5">
                  <div className="text-[11px] font-black">
                    🎯 {stageById(result.stageId).mission.title}
                    <span className="ml-1 font-bold text-[#7a4a12]">{stageById(result.stageId).mission.story}</span>
                  </div>
                  <div className="mt-1 flex flex-wrap gap-1">
                    {result.checks.map((c) => (
                      <span
                        key={c.id}
                        className={`rounded-full px-1.5 py-0.5 text-[10.5px] font-extrabold leading-tight ${
                          c.ok ? "bg-[#e8f3e2] text-[#2e5b26]" : "bg-[#fde3de] text-[#a3271a]"
                        }`}
                      >
                        {c.ok ? "✓" : "✗"} {c.label}（{c.detail}）
                      </span>
                    ))}
                  </div>
                  {!result.missionClear && (
                    <div className="mt-1 text-[11px] font-bold text-[#7a4a12]">
                      ヒント：{stageById(result.stageId).mission.hint}
                    </div>
                  )}
                </div>
                {result.gacha && (
                  <div className={`mt-2 rounded-lg px-2 py-1.5 ${result.gacha.cleared ? "bg-[#5b2a4a] text-[#ffe3f1]" : "bg-[#fdeeda] text-[#7a4a12]"}`}>
                    <div className="flex flex-wrap items-baseline gap-x-2 text-[12px] font-black">
                      <span>🎰 無茶振り{result.gacha.challenge.rarity}（×{result.gacha.challenge.multiplier}）</span>
                      <span>{result.gacha.cleared ? "クリア！🎉" : "未クリア…挑戦は残ってるよ"}</span>
                      <span className="tabular-nums">倍率込み {fmt(result.gacha.multipliedScore)}点</span>
                    </div>
                    <div className="mt-1 flex flex-col gap-0.5">
                      {result.gacha.results.map((c, i) => (
                        <div key={i} className="text-[11px] font-bold leading-snug">
                          {c.ok ? "✓" : "✗"} {c.label}（{c.detail}）
                        </div>
                      ))}
                    </div>
                    {result.gacha.cleared && (
                      <div className="mt-1 text-[11.5px] font-black">
                        {gachaReward
                          ? `${gachaReward.newStamp ? `🐾 ${PART_BY_ID.get(result.gacha.challenge.heroPartId)?.name}のスタンプ獲得！` : "🐾 スタンプ済みアイテム"}（${gachaReward.stampCount}/${PARTS.length}）・🔥${gachaReward.streak}連続クリア・コレクション${gachaReward.collectionCount}種`
                          : "記録中…"}
                      </div>
                    )}
                  </div>
                )}
                {result.ghost && (
                  <div className="mt-2 rounded-lg bg-[#274b73] px-2 py-1.5 text-[#e2ecf9]">
                    <div className="flex flex-wrap items-baseline gap-x-2 text-[12px] font-black">
                      <span>👻 ゴースト対戦</span>
                      <span>
                        {result.ghost.outcome === "win" ? "勝ち！🏆" : result.ghost.outcome === "lose" ? "負け…次こそ！" : "引き分け"}
                      </span>
                      <span className="text-[11px] font-bold text-[#a8e0e4]">
                        自分{fmt(result.score)}点{result.missionClear ? "・制覇" : ""} vs ゴースト{fmt(result.ghost.ghostScore)}点
                        {result.ghost.ghostMissionClear ? "・制覇" : `・最高${fmt(result.ghost.ghostMaxAlt)}m`}
                        ・🧩パーツ 自分{result.design.length}個/ゴースト{result.ghost.ghostParts}個
                      </span>
                    </div>
                    <div className="mt-1 grid grid-cols-2 gap-1 text-[10.5px] font-bold leading-snug">
                      {([
                        ["🚀自分", result.ghost.mineArt],
                        ["👻ゴースト", result.ghost.ghostArt],
                      ] as const).map(([label, art]) => (
                        <div key={label} className="rounded-md bg-white/10 px-1.5 py-1">
                          <div className="font-black">{label} 芸術点 {art.total}/100</div>
                          <div className="tabular-nums">
                            回転{art.spin}・爆発{art.boom}・姿勢{art.landing}・種類{art.variety}・ドラマ{art.drama}
                          </div>
                          <div>🐱「{art.comment}」</div>
                        </div>
                      ))}
                    </div>
                    <div className="mt-1 text-[11px] font-bold text-[#a8e0e4]">
                      通算 {playState.ghostWins}勝{playState.ghostLosses}敗{playState.ghostDraws}分
                      {playState.ghostWinStreak > 1 ? `・🔥${playState.ghostWinStreak}連勝中` : ""}
                    </div>
                  </div>
                )}
                <div className="mt-2 flex items-start gap-1.5 rounded-lg bg-white px-2 py-1.5">
                  <span className="shrink-0 text-[20px] leading-none" aria-hidden>{result.pilotMood}</span>
                  <div className="min-w-0">
                    <div className="text-[9px] font-extrabold leading-tight text-[#b3541e]">
                      {result.hasCat ? "パイロットねこの最終感想" : "見学ねこの感想"}
                    </div>
                    <div className="text-[13px] font-extrabold leading-snug">「{result.pilotFinal}」</div>
                  </div>
                </div>
                {firstClear && unlockedStageId && result.stageId === "pluto" && (
                  <div className="toast-in mt-1.5 rounded-lg bg-[#23202b] px-2.5 py-2 text-center text-[13px] font-black text-[#ffc93c]">
                    🏆 太陽系完全制覇！そして✨外伝コース6つが解放された！
                  </div>
                )}
                {firstClear && unlockedStageId && result.stageId !== "pluto" && (
                  <div className="toast-in mt-1.5 rounded-lg bg-[#23202b] px-2.5 py-2 text-center text-[13px] font-black text-[#ffc93c]">
                    🎉 新ステージ解放！{stageById(unlockedStageId).emoji}{stageById(unlockedStageId).name}
                    （{fmt(stageById(unlockedStageId).targetAlt)}m・予算{stageById(unlockedStageId).budget}円）
                  </div>
                )}
                {firstClear && result.stageId === "earthreturn" && (
                  <div className="toast-in mt-1.5 rounded-lg bg-[#23202b] px-2.5 py-2 text-center text-[13px] font-black text-[#ffc93c]">
                    🌍 地球帰還成功！外伝の旅も大詰めだね
                  </div>
                )}
                {newMedals.length > 0 && (
                  <div className="toast-in mt-1.5 rounded-lg bg-[#fff3d6] px-2.5 py-2 text-center text-[13px] font-black text-[#7a4a12]">
                    🎖️ 新メダル獲得！{newMedals.map((m) => m === "clean" ? "🛡️ノーダメージメダル" : "💰節約メダル").join("・")}
                  </div>
                )}
                {newTitles.length > 0 && (
                  <div className="toast-in mt-1.5 rounded-lg bg-[#23202b] px-2.5 py-2 text-center text-[13px] font-black leading-snug text-[#ffc93c]">
                    👑 新称号獲得！{newTitles.slice(0, 6).map((title) => `${title.icon}${title.name}`).join("・")}
                    {newTitles.length > 6 ? ` ほか${newTitles.length - 6}種` : ""}
                  </div>
                )}
                {dailyInfo?.completed && (
                  <div className="toast-in mt-1.5 rounded-lg bg-[#e8f3e2] px-2.5 py-2 text-center text-[13px] font-black text-[#2e5b26]">
                    📅 日替わりチャレンジ達成！🔥{dailyInfo.streak}日連続
                  </div>
                )}
                <div className="mt-1.5 flex flex-col gap-1">
                  {resultAdvice.map((a) => (
                    <div
                      key={a.id}
                      className={`flex items-start gap-1.5 rounded-lg px-2 py-1.5 text-[12px] font-bold leading-snug ${
                        a.kind === "main"
                          ? "bg-[#e8f3e2] text-[#2e5b26]"
                          : a.kind === "experiment"
                            ? "bg-[#e2ecf9] text-[#274b73]"
                            : "bg-[#fdeeda] text-[#7a4a12]"
                      }`}
                    >
                      <span aria-hidden className="shrink-0">{a.icon}</span>
                      <span className="min-w-0">
                        <b>{a.label}：</b>{a.text}
                      </span>
                    </div>
                  ))}
                </div>
                <div className="mt-1.5 min-h-[18px] text-[12px] font-bold">
                  {saveState === "saving" && <span className="text-[#8a7a5c]">履歴に保存中…</span>}
                  {saveState === "saved" && (
                    <span className="text-[#3f7d2e]">
                      🏆 履歴に保存しました{savedRank !== null && savedRank <= 5 ? `（${stageById(result.stageId).shortName}ベスト${savedRank}位！）` : savedRank !== null ? `（${stageById(result.stageId).shortName}歴代${savedRank}位）` : ""}
                    </span>
                  )}
                  {saveState === "error" && (
                    <span className="text-[#c22e20]">
                      保存に失敗しました{" "}
                      <button type="button" className="underline" onClick={() => { setSaveState("saving"); recordMutation.mutate(result); }}>
                        もう一度保存
                      </button>
                    </span>
                  )}
                </div>
                <div className="mt-1 flex gap-1.5">
                  {result.missionClear && stageIndex(result.stageId) + 1 < ALL_STAGES.length && (
                    <button
                      type="button"
                      onClick={() => {
                        const next = ALL_STAGES[stageIndex(result.stageId) + 1]!;
                        sound.play("click");
                        setStageId(next.id);
                        setCourseTab(next.group);
                        setScreen("build");
                        showToast(`${next.emoji}${next.shortName}「${next.mission.title}」条件：${next.mission.condition}`);
                      }}
                      className="h-11 min-w-0 flex-1 rounded-xl bg-[#3f9e4d] text-[14px] font-black text-white shadow-[0_4px_0_#2e7d3b] active:translate-y-0.5 active:shadow-none"
                    >
                      {ALL_STAGES[stageIndex(result.stageId) + 1]!.emoji} 次の{ALL_STAGES[stageIndex(result.stageId) + 1]!.shortName}へ
                    </button>
                  )}
                  <button type="button" onClick={() => launch(result.design)}
                    className="h-11 min-w-0 flex-1 rounded-xl bg-[#e63b2e] text-[14px] font-black text-white shadow-[0_4px_0_#9c2318] active:translate-y-0.5 active:shadow-none">
                    🚀 もう一度飛ばす
                  </button>
                  <button type="button" onClick={() => { sound.play("click"); setScreen("build"); }}
                    className="h-11 min-w-0 flex-1 rounded-xl bg-[#23202b] text-[14px] font-black text-white active:scale-95">
                    🔧 設計に戻る
                  </button>
                  <button type="button" onClick={() => { sound.play("click"); setShowHistory(true); }}
                    aria-label="ベスト5履歴を見る"
                    className="h-11 shrink-0 rounded-xl bg-[#ffc93c] px-3 text-[14px] font-black text-[#23202b] active:scale-95">
                    🏆
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <>
            {/* Mission checklist, compressed to free vertical room for
                the log: title + reach progress on one line, condition
                chips in a two-column grid with short label + value.
                Below the flight view so it never covers the rocket. */}
            <div className="shrink-0 px-3 pt-1.5" aria-live="polite" aria-label="ミッション条件の達成状況">
              {(() => {
                const reach = hud.checks.find((c) => c.id === "reach");
                const conds = hud.checks.filter((c) => c.id !== "reach");
                const chipClass = (c: MissionCheck) =>
                  `flex min-w-0 items-center justify-center gap-1 whitespace-nowrap rounded-lg px-1.5 py-[3px] text-[10.5px] font-extrabold leading-tight tabular-nums ${
                    c.ok
                      ? "bg-[#2e5b26] text-[#b7f0c2]"
                      : c.settled
                        ? "bg-[#7a1f16] text-[#ffb3a7]"
                        : "bg-white/[0.10] text-[#c9d6f2]"
                  }`;
                const chipMark = (c: MissionCheck) => (c.ok ? "✓" : c.settled ? "✗" : "…");
                return (
                  <>
                    <div className="flex items-center gap-1.5">
                      <span className="shrink-0 whitespace-nowrap text-[11px] font-black text-[#ffc93c]">
                        🎯{flightStage.mission.title}
                      </span>
                      {reach && (
                        <span className={`${chipClass(reach)} flex-1`} aria-label={`${reach.label}（${reach.detail}）`}>
                          {chipMark(reach)} {reach.short}
                        </span>
                      )}
                    </div>
                    {conds.length > 0 && (
                      <div className="mt-1 grid grid-cols-2 gap-1">
                        {conds.map((c, i) => (
                          <span
                            key={c.id}
                            className={`${chipClass(c)} ${conds.length % 2 === 1 && i === conds.length - 1 ? "col-span-2" : ""}`}
                            aria-label={`${c.label}（${c.detail}）`}
                          >
                            {chipMark(c)} {c.short}
                          </span>
                        ))}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
            {hud.gacha && (
              <div className="shrink-0 px-3 pt-1" aria-label="無茶振り条件の達成状況">
                <div className="grid grid-cols-3 gap-1">
                  {hud.gacha.map((c, i) => (
                    <span
                      key={i}
                      className={`truncate rounded-lg px-1.5 py-[3px] text-center text-[10px] font-extrabold leading-tight ${
                        c.ok ? "bg-[#5b2a4a] text-[#ff9ecb]" : "bg-white/[0.10] text-[#c9d6f2]"
                      }`}
                      aria-label={`${c.label}（${c.detail}）`}
                    >
                      {c.ok ? "✓" : "🎰"} {c.detail}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {hud.ghost && (
              <div
                className="shrink-0 px-3 pt-1"
                aria-label={`ゴースト比較：自分${fmt(hud.alt)}メートル、ゴースト${fmt(hud.ghost.alt)}メートル、条件達成はゴースト${hud.ghost.ok}/${hud.ghost.total}、ゴーストの燃料残量${hud.ghost.fuel.total > 0 ? `${Math.round(hud.ghost.fuel.ratio * 100)}%` : "なし"}`}
              >
                <div className="flex items-center justify-between gap-1 overflow-hidden rounded-lg bg-[#274b73]/70 px-2 py-[3px] text-[10px] font-extrabold leading-tight text-[#a8e0e4] tabular-nums">
                  <span className="shrink-0 whitespace-nowrap">🚀自分 {fmt(hud.alt)}m</span>
                  <span className="shrink-0 whitespace-nowrap">{hud.alt >= hud.ghost.alt ? "リード中！" : "追いかけ中…"}</span>
                  <span className="shrink-0 whitespace-nowrap">👻{fmt(hud.ghost.alt)}m・条件{hud.ghost.ok}/{hud.ghost.total}{hud.ghost.missionClear ? "・制覇" : ""}</span>
                  <span className="flex shrink-0 items-center gap-1 whitespace-nowrap" aria-hidden>
                    ⛽
                    <span className="relative h-1.5 w-9 overflow-hidden rounded-full bg-white/20">
                      <span
                        className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-150"
                        style={{ width: `${hud.ghost.fuel.ratio * 100}%`, background: fuelColor(hud.ghost.fuel) }}
                      />
                    </span>
                    <span style={{ color: fuelColor(hud.ghost.fuel) }}>
                      {hud.ghost.fuel.total > 0 ? `${Math.round(hud.ghost.fuel.ratio * 100)}%` : "なし"}
                    </span>
                  </span>
                </div>
              </div>
            )}
            {/* Pilot impressions as a full-width strip: the line wraps
                over two lines instead of being cut off. */}
            <div className="shrink-0 px-3 pt-1.5">
              <div
                className="flex h-[42px] items-center gap-2 overflow-hidden rounded-xl bg-[#fff8ec] px-2.5 py-1 text-[#23202b]"
                aria-live="polite"
                aria-label="パイロットの感想"
              >
                <span className="shrink-0 text-[24px] leading-none" aria-hidden>{hud.pilotMood}</span>
                <div key={hud.pilotSeq} className="pilot-pop line-clamp-2 min-w-0 text-[12.5px] font-extrabold leading-snug">
                  <span className="mr-1.5 text-[9.5px] font-extrabold text-[#b3541e]">
                    {hud.hasCat ? "パイロットねこ" : "見学ねこ（地上）"}
                  </span>
                  {hud.pilotText}
                </div>
              </div>
            </div>
            {/* Factual event log, full width, latest four entries. */}
            <div className="shrink-0 px-3 pt-1.5">
              <div
                className="flex h-[92px] flex-col gap-[2px] overflow-hidden rounded-xl bg-white/[0.08] px-2.5 py-1.5"
                aria-live="polite"
                aria-label="実況ログ"
              >
                <div className="text-[9px] font-extrabold leading-tight text-[#8fb3e8]">実況</div>
                {hud.events.length === 0 ? (
                  <div className="text-[12px] font-bold leading-snug text-[#c9d6f2]">
                    発射後は完全自動。傾く・回る・ちぎれるもスコア
                  </div>
                ) : (
                  hud.events.map((ev, i) => (
                    <div
                      key={ev.id}
                      className={`whitespace-nowrap text-[12px] leading-[1.35] ${i === hud.events.length - 1 ? "font-extrabold text-[#ffc93c]" : "font-bold text-[#c9d6f2]"}`}
                    >
                      {ev.icon} {ev.text}
                    </div>
                  ))
                )}
              </div>
            </div>
            </>
          )}
          {bottomSpacer}
        </>
      )}

      {showMuchaburi && (
        <MuchaburiDrawer
          playState={playState}
          challenge={currentChallenge}
          design={design}
          currentStage={stage}
          unlockedStages={ALL_STAGES.filter((st) => isStageUnlocked(st))}
          drawing={drawMutation.isPending}
          onDraw={(challenge, redraw) => drawMutation.mutate({ challenge, redraw })}
          onPickStage={(st) => {
            setShowMuchaburi(false);
            setCourseTab(st.group);
            selectStage(st);
          }}
          onClose={() => setShowMuchaburi(false)}
        />
      )}
      {showGhost && (
        <GhostDrawer
          playState={playState}
          currentStage={stage}
          currentDesign={design}
          bestFlight={stageBest?.flights[0] ?? null}
          ghostSetting={ghostSetting}
          exportCode={ghostExportCode}
          onSetGhost={(setting) => {
            setGhostSetting(setting);
            try {
              if (setting) {
                localStorage.setItem(GHOST_CODE_KEY, encodeDesign(setting.stageId, setting.design));
              } else {
                localStorage.removeItem(GHOST_CODE_KEY);
              }
            } catch { /* ignore */ }
            showToast(setting
              ? `👻 ${stageById(setting.stageId).shortName}にゴーストを設定したよ。発射で同時飛行！`
              : "ゴーストを解除したよ");
          }}
          onUseDesign={(st, imported) => {
            pushUndo(design);
            setDesign(imported);
            setCourseTab(st.group);
            setStageId(st.id);
            setScreen("build");
            setShowGhost(false);
            showToast(`${st.emoji}${st.shortName}の設計を読み込んだよ（🧩${imported.length}パーツ・${designCost(imported)}円）`);
          }}
          onPickStage={(st) => {
            setShowGhost(false);
            setCourseTab(st.group);
            selectStage(st);
          }}
          onClose={() => setShowGhost(false)}
        />
      )}
      {showCollection && (
        <CollectionDrawer
          progress={progress}
          stats={stats}
          titleStats={titleStats}
          playState={playState}
          totalFlights={bestQuery.data?.totalFlights ?? 0}
          daily={daily}
          dailyDoneToday={dailyDoneToday}
          extraUnlocked={extraUnlocked}
          onClose={() => setShowCollection(false)}
          onPickStage={(st) => {
            setShowCollection(false);
            setCourseTab(st.group);
            selectStage(st);
          }}
        />
      )}
      {showHistory && (
        <HistoryDrawer
          bestByStage={bestByStage}
          initialStageId={screen === "flight" && result ? result.stageId : stage.id}
          progress={progress}
          totalFlights={bestQuery.data?.totalFlights ?? 0}
          loading={bestQuery.isLoading}
          error={bestQuery.isError}
          onRetry={() => void bestQuery.refetch()}
          onClose={() => setShowHistory(false)}
          onRestore={(flight) => {
            const dest = stageById(flight.stageId || "moon");
            setDesign(flight.design);
            setCourseTab(dest.group);
            // Switch destination together with the design so the budget
            // and target distance match the record it came from.
            setStageId(dest.id);
            setScreen("build");
            setShowHistory(false);
            showToast(`${dest.emoji}${dest.name}の設計を復元したよ（🧩${flight.design.length}パーツ・予算${dest.budget}円）。改良して再挑戦！`);
          }}
          onCleared={() => void queryClient.invalidateQueries({ queryKey: ["best-flights"] })}
          onCode={(flight) => {
            setGhostExportCode(encodeDesign(flight.stageId || "moon", flight.design));
            setShowHistory(false);
            setShowGhost(true);
          }}
        />
      )}
    </OneScreen>
  );
}

function fmtDistance(m: number): string {
  const abs = Math.abs(m);
  return abs >= 1000 ? `${(abs / 1000).toFixed(abs >= 10000 ? 0 : 1)}km` : `${fmt(abs)}m`;
}

function directionArrow(dx: number, dy: number): string {
  if (Math.hypot(dx, dy) < 1) return "◎";
  const arrows = ["→", "↗", "↑", "↖", "←", "↙", "↓", "↘"];
  const idx = Math.round(Math.atan2(dy, dx) / (Math.PI / 4));
  return arrows[((idx % 8) + 8) % 8]!;
}

interface RadarObjective { label: string; detail: string; color: string }

/** Nearest thing the player should care about, with distance + direction. */
function radarObjective(stage: StageDef, radar: RadarState): RadarObjective {
  const target = stage.targetAlt;
  const destination = (): RadarObjective => {
    const dy = target - radar.y;
    return {
      label: stage.id === "earthreturn" ? "最高点" : `${stage.name}まで`,
      detail: dy <= 0 ? "到達！" : `${directionArrow(-radar.x, dy)} ${fmtDistance(Math.hypot(radar.x, dy))}`,
      color: "#ffc93c",
    };
  };
  switch (stage.id) {
    case "asteroid": {
      let best: { i: number; dx: number; dy: number; dist: number } | null = null;
      MISSION.asteroidPoints.forEach((pt, i) => {
        if (radar.collected[i]) return;
        const dx = pt.x - radar.x;
        const dy = target * pt.altRatio - radar.y;
        const dist = Math.hypot(dx, dy);
        if (!best || dist < best.dist) best = { i, dx, dy, dist };
      });
      if (!best) return destination();
      const b: { i: number; dx: number; dy: number; dist: number } = best;
      return {
        label: `🪨 鉄くず${b.i + 1}`,
        detail: b.dist <= radar.collectionRadius
          ? "回収範囲！"
          : `${directionArrow(b.dx, b.dy)} ${fmtDistance(b.dist)}`,
        color: b.dist <= radar.collectionRadius * 1.4 ? "#8fe388" : b.dist <= 3200 ? "#ffc93c" : "#8fb3e8",
      };
    }
    case "saturn": {
      if (radar.gatePassed === true) return destination();
      if (radar.gatePassed === false) return { label: "🪐 ゲート外した", detail: destination().detail, color: "#ff8a7a" };
      const lo = MISSION.gateCenterX - MISSION.gateHalfWidth;
      const hi = MISSION.gateCenterX + MISSION.gateHalfWidth;
      const dx = radar.x < lo ? lo - radar.x : radar.x > hi ? hi - radar.x : 0;
      const dy = target * MISSION.gateAltRatio - radar.y;
      return {
        label: "🪐 輪ゲート",
        detail: `${directionArrow(dx, dy)} ${fmtDistance(Math.hypot(dx, dy))}`,
        color: Math.abs(dy) < 2500 && dx === 0 ? "#8fe388" : "#ffc93c",
      };
    }
    case "comet": {
      if (radar.wallCrossed === true) return destination();
      const dy = target * MISSION.cometWallRatio - radar.y;
      if (radar.wallBroken) {
        return { label: "🧊 壊れた氷壁", detail: `${directionArrow(0, dy)} ${fmtDistance(dy)}`, color: "#8fe388" };
      }
      if (Math.abs(radar.x) > MISSION.cometWallHalfWidth) {
        return { label: "🧊 氷壁の横", detail: `${directionArrow(0, dy)} ${fmtDistance(dy)}`, color: "#7ec8f7" };
      }
      const edgeDx = (radar.x >= 0 ? 1 : -1) * (MISSION.cometWallHalfWidth - Math.abs(radar.x));
      return {
        label: "🧊 氷壁の端",
        detail: `${directionArrow(edgeDx, dy)} ${fmtDistance(Math.hypot(edgeDx, dy))}`,
        color: "#7ec8f7",
      };
    }
    case "earthreturn": {
      if (!radar.mainReached) return destination();
      if (radar.returnGatePassed !== null) {
        return { label: "🌍 帰還ゲート", detail: radar.returnGatePassed ? "通過！" : "速く通過…", color: radar.returnGatePassed ? "#8fe388" : "#ff8a7a" };
      }
      const dy = target * MISSION.returnGateRatio - radar.y;
      return { label: "🌍 帰還ゲート", detail: `${directionArrow(-radar.x, dy)} ${fmtDistance(Math.abs(dy))}`, color: "#7ec8f7" };
    }
    case "venus":
    case "titan":
    case "europa": {
      const band = stage.id === "venus"
        ? { lo: MISSION.venusBandLo, hi: MISSION.venusBandHi, label: "☁️ 雲層", inside: radar.inCloudBand }
        : stage.id === "titan"
          ? { lo: MISSION.titanBandLo, hi: MISSION.titanBandHi, label: "🌫️ 観測帯", inside: radar.inHoverBand }
          : { lo: MISSION.europaHotLo, hi: MISSION.europaHotHi, label: "🔥 熱い帯", inside: radar.inHotBand };
      if (band.inside) return { label: band.label, detail: stage.id === "europa" ? `熱 ${radar.heat.toFixed(1)}` : "帯の中！", color: stage.id === "europa" ? "#ff8a3c" : "#8fe388" };
      if (radar.y < target * band.lo) {
        const dy = target * band.lo - radar.y;
        return { label: band.label, detail: `↑ ${fmtDistance(dy)}`, color: "#ffc93c" };
      }
      return destination();
    }
    case "hanabi": {
      const idx = radar.hanabiHits.findIndex((hit) => !hit);
      if (idx < 0) return destination();
      const [lo, hi] = MISSION.hanabiBands[idx]!;
      const names = ["低い帯", "中の帯", "高い帯"];
      if (radar.y >= target * lo && radar.y <= target * hi) {
        return { label: `🎆 ${names[idx]}`, detail: "帯の中！", color: "#ff7bac" };
      }
      const dy = target * lo - radar.y;
      return { label: `🎆 ${names[idx]}`, detail: `${directionArrow(0, dy)} ${fmtDistance(dy)}`, color: "#ff7bac" };
    }
    case "mars": {
      const over = Math.abs(radar.x) > MISSION.marsMaxLateral;
      return {
        label: "↔️ 横ずれ",
        detail: over ? `${fmtDistance(Math.abs(radar.x))} 超過` : `あと${fmtDistance(MISSION.marsMaxLateral - Math.abs(radar.x))}余裕`,
        color: over ? "#ff8a7a" : "#8fe388",
      };
    }
    case "neptune": {
      const left = MISSION.neptuneMinLateral - radar.maxLateral;
      return left <= 0
        ? { label: "↔️ 横移動", detail: "達成！", color: "#8fe388" }
        : { label: "↔️ 横移動", detail: `あと${fmtDistance(left)}`, color: "#7ec8f7" };
    }
    default:
      return destination();
  }
}

function angleArc(startDeg: number, endDeg: number, r: number, cx: number, cy: number): string {
  const point = (deg: number) => {
    const rad = (deg * Math.PI) / 180;
    return `${(cx + r * Math.sin(rad)).toFixed(2)} ${(cy - r * Math.cos(rad)).toFixed(2)}`;
  };
  const large = Math.abs(endDeg - startDeg) > 180 ? 1 : 0;
  return `M ${point(startDeg)} A ${r} ${r} 0 ${large} 1 ${point(endDeg)}`;
}

/**
 * Whole-course radar evolved from the old vertical gauge: altitude runs
 * bottom→top, lateral position left→right. It shows the destination,
 * best altitude, milestones, the flight trail and every mission object
 * (iron asteroids, Saturn's ring gate, the ice wall, return gate and
 * altitude bands), plus a constant body-angle dial underneath. It sits
 * outside the canvas, so it never covers the rocket.
 */
function FlightRadar({ stage, radar, bestAlt }: {
  stage: StageDef; radar: RadarState; bestAlt: number;
}) {
  const target = stage.targetAlt;
  const objectiveHalf = stage.id === "saturn" ? 5600
    : stage.id === "comet" ? 8000
    : stage.id === "neptune" ? 9000
    : stage.id === "asteroid" ? 2600
    : stage.id === "mars" ? 1800
    : Math.max(1600, target * 0.05);
  const desiredHalf = Math.max(objectiveHalf, Math.min(Math.abs(radar.x) * 1.12, 12000));
  const halfRange = [1200, 1800, 2600, 3500, 5000, 7000, 9000, 12000, 16000]
    .find((step) => step >= desiredHalf) ?? 16000;
  const xPct = (x: number) => Math.max(0, Math.min(100, 50 + (x / (halfRange * 2)) * 100));
  const yPct = (y: number) => Math.max(0, Math.min(100, (y / (target * 1.06)) * 100));
  const rocketX = xPct(radar.x);
  const rocketY = yPct(radar.y);
  const clampedX = Math.abs(radar.x) > halfRange;
  const clampedY = radar.y > target * 1.06;
  const objective = radarObjective(stage, radar);
  const trailPoints = radar.trail
    .map((pt) => `${xPct(pt.x).toFixed(1)},${(100 - yPct(pt.y)).toFixed(1)}`)
    .join(" ");

  const band = (
    lo: number, hi: number, fill: string, stroke: string, label: string, key: string,
  ) => (
    <div
      key={key}
      aria-hidden
      className="absolute left-0 right-0 border-y border-dashed"
      style={{
        bottom: `${yPct(target * lo)}%`,
        height: `${Math.max(2, yPct(target * hi) - yPct(target * lo))}%`,
        background: fill,
        borderColor: stroke,
      }}
    >
      <span className="absolute left-0.5 top-0 text-[8px] font-black leading-tight" style={{ color: stroke }}>
        {label}
      </span>
    </div>
  );

  const angle = radar.angleDeg;
  const absAngle = Math.abs(angle);
  const targetArcs: [number, number][] = stage.id === "jupiter"
    ? [[35, 180], [-180, -35]]
    : stage.id === "uranus"
      ? [[45, 135], [-135, -45]]
      : [[-30, 30]];
  const angleInTarget = stage.id === "jupiter"
    ? absAngle >= 35
    : stage.id === "uranus"
      ? absAngle >= 45 && absAngle <= 135
      : absAngle <= 30;
  const angleLabel = stage.id === "jupiter"
    ? "目標35°+"
    : stage.id === "uranus"
      ? "横向き目標"
      : stage.id === "moon"
        ? "回転1.5以下"
        : "右傾き+";
  const spinArrow = Math.abs(radar.angVelDeg) > 18
    ? (radar.angVelDeg > 0 ? "↻" : "↺")
    : radar.rotationDirection > 0 ? "↻" : radar.rotationDirection < 0 ? "↺" : "・";

  return (
    <div
      className="flex w-[82px] shrink-0 flex-col rounded-2xl bg-white/[0.06] px-1 py-1.5"
      role="img"
      aria-label={`${stage.name}全体レーダー。現在高度${fmt(radar.y)}メートル、横位置${fmt(radar.x)}メートル、機体角度${Math.round(angle)}度、回転${radar.rotations.toFixed(1)}回。${objective.label} ${objective.detail}`}
    >
      <div className="flex items-center justify-center gap-1 leading-none">
        <span className="text-[15px]">{stage.emoji}</span>
        <span className="min-w-0 truncate text-[10px] font-black text-[#ffc93c]">
          {stage.group === "extra" ? stage.shortName : stage.name}
        </span>
      </div>
      <div className="mt-0.5 text-center text-[8.5px] font-extrabold leading-tight tabular-nums text-[#8fb3e8]">
        {fmt(target)}m・横±{fmtDistance(halfRange)}
      </div>

      <div className="relative my-1 min-h-0 w-full flex-1 overflow-hidden rounded-xl bg-[#0b1430]">
        {/* progress wash + grid */}
        <div
          aria-hidden
          className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-[#7ec8f7]/25 via-[#ffc93c]/12 to-transparent transition-[height] duration-150"
          style={{ height: `${yPct(radar.maxAlt)}%` }}
        />
        {[0.25, 0.5, 0.75].map((f) => (
          <div key={f} aria-hidden className="absolute left-0 right-0 border-t border-white/12" style={{ bottom: `${yPct(target * f)}%` }}>
            <span className="absolute left-0.5 top-0 text-[7.5px] font-bold tabular-nums text-[#8fb3e8]/80">
              {fmt(target * f)}
            </span>
          </div>
        ))}
        <div aria-hidden className="absolute bottom-0 top-0 border-l border-dashed border-white/25" style={{ left: "50%" }} />
        <svg aria-hidden className="absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
          <polyline points={trailPoints} fill="none" stroke="rgba(255,248,236,0.55)" strokeWidth="1.6" vectorEffect="non-scaling-stroke" />
        </svg>

        {/* mission scenery */}
        {stage.id === "mars" && (
          <div aria-hidden className="absolute bottom-0 top-0 border-x border-dashed"
            style={{
              left: `${xPct(-MISSION.marsMaxLateral)}%`,
              width: `${xPct(MISSION.marsMaxLateral) - xPct(-MISSION.marsMaxLateral)}%`,
              background: Math.abs(radar.x) > MISSION.marsMaxLateral ? "rgba(255,138,122,0.10)" : "rgba(143,227,136,0.10)",
              borderColor: Math.abs(radar.x) > MISSION.marsMaxLateral ? "#ff8a7a" : "#8fe388",
            }} />
        )}
        {stage.id === "neptune" && [-1, 1].map((side) => (
          <div key={side} aria-hidden className="absolute bottom-0 top-0 border-l border-dashed"
            style={{
              left: `${xPct(side * MISSION.neptuneMinLateral)}%`,
              borderColor: radar.maxLateral >= MISSION.neptuneMinLateral ? "#8fe388" : "#7ec8f7",
            }} />
        ))}
        {stage.id === "venus" && band(MISSION.venusBandLo, MISSION.venusBandHi,
          radar.inCloudBand ? "rgba(255,214,120,0.34)" : "rgba(255,214,120,0.18)", "#ffc93c", "☁️雲層", "venus")}
        {stage.id === "europa" && band(MISSION.europaHotLo, MISSION.europaHotHi,
          radar.inHotBand ? "rgba(230,59,46,0.34)" : "rgba(230,59,46,0.18)", "#ff8a3c", "🔥熱い帯", "europa")}
        {stage.id === "titan" && band(MISSION.titanBandLo, MISSION.titanBandHi,
          radar.inHoverBand ? "rgba(255,214,120,0.34)" : "rgba(255,214,120,0.18)", "#ffc93c", "🌫️観測帯", "titan")}
        {stage.id === "hanabi" && MISSION.hanabiBands.map(([lo, hi], i) => band(lo, hi,
          radar.hanabiHits[i] ? "rgba(143,227,136,0.20)" : "rgba(255,123,172,0.16)",
          radar.hanabiHits[i] ? "#8fe388" : "#ff7bac",
          `${radar.hanabiHits[i] ? "✓" : "🎆"}${["低", "中", "高"][i]}`, `hanabi-${i}`))}
        {stage.id === "saturn" && (() => {
          const gy = yPct(target * MISSION.gateAltRatio);
          const lo = xPct(MISSION.gateCenterX - MISSION.gateHalfWidth);
          const hi = xPct(MISSION.gateCenterX + MISSION.gateHalfWidth);
          const color = radar.gatePassed === true ? "#8fe388" : radar.gatePassed === false ? "#ff8a7a" : "#ffc93c";
          return (
            <div aria-hidden className="absolute left-0 right-0" style={{ bottom: `${gy}%` }}>
              <div className="absolute left-0 h-[3px] -translate-y-1/2 rounded bg-white/35" style={{ width: `${lo}%` }} />
              <div className="absolute right-0 h-[3px] -translate-y-1/2 rounded bg-white/35" style={{ width: `${100 - hi}%` }} />
              <div className="absolute h-[7px] -translate-y-1/2 rounded-full border-2"
                style={{ left: `${lo}%`, width: `${hi - lo}%`, borderColor: color, background: `${color}33` }} />
              <span className="absolute -translate-x-1/2 translate-y-[3px] text-[10px] leading-none" style={{ left: `${(lo + hi) / 2}%` }}>🪐</span>
            </div>
          );
        })()}
        {stage.id === "comet" && (() => {
          const wy = yPct(target * MISSION.cometWallRatio);
          const lo = xPct(-MISSION.cometWallHalfWidth);
          const hi = xPct(MISSION.cometWallHalfWidth);
          return (
            <div aria-hidden className="absolute left-0 right-0" style={{ bottom: `${wy}%` }}>
              <div
                className={`absolute h-[8px] -translate-y-1/2 rounded ${radar.wallBroken ? "border border-dashed border-[#8fe388] bg-[#8fe388]/15" : "border border-[#dff4ff] bg-[#a0d7f5]/80"}`}
                style={{ left: `${lo}%`, width: `${hi - lo}%` }}
              />
              <span className="absolute left-1/2 -translate-x-1/2 translate-y-[4px] whitespace-nowrap text-[8px] font-black text-[#dff4ff]">
                {radar.wallBroken ? "🧊砕けた" : "🧊氷の壁"}
              </span>
              <span className="absolute left-0 -translate-y-1/2 text-[9px] text-[#7ec8f7]">◀</span>
              <span className="absolute right-0 -translate-y-1/2 text-[9px] text-[#7ec8f7]">▶</span>
            </div>
          );
        })()}
        {stage.id === "earthreturn" && (
          <div aria-hidden className="absolute left-0 right-0 border-t-[3px] border-dashed"
            style={{
              bottom: `${yPct(target * MISSION.returnGateRatio)}%`,
              borderColor: radar.returnGatePassed === true ? "#8fe388" : radar.returnGatePassed === false ? "#ff8a7a" : "#7ec8f7",
            }}>
            <span className="absolute left-0.5 top-0.5 text-[8px] font-black text-[#7ec8f7]">🌍帰還ゲート</span>
          </div>
        )}
        {stage.id === "asteroid" && MISSION.asteroidPoints.map((pt, i) => {
          const px = xPct(pt.x);
          const py = yPct(target * pt.altRatio);
          const got = radar.collected[i];
          const dist = Math.hypot(pt.x - radar.x, target * pt.altRatio - radar.y);
          const near = !got && dist <= radar.collectionRadius * 1.4;
          const color = got ? "#8fe388" : near ? "#8fe388" : dist <= 3200 ? "#ffc93c" : "#c9ced6";
          return (
            <div key={i} aria-hidden className="absolute" style={{ left: `${px}%`, bottom: `${py}%` }}>
              <div
                className="absolute -translate-x-1/2 translate-y-1/2 rounded-full border border-dashed"
                style={{
                  width: Math.min(70, Math.max(30, (radar.collectionRadius / halfRange) * 74)),
                  height: Math.min(92, Math.max(34, (radar.collectionRadius * 2) / (target * 1.06) * 390)),
                  borderColor: color,
                  background: got ? "rgba(143,227,136,0.10)" : near ? "rgba(143,227,136,0.14)" : "rgba(255,201,60,0.06)",
                }}
              />
              <div
                className={`absolute flex h-[22px] w-[22px] -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full border-2 text-[11px] leading-none ${near ? "animate-pulse" : ""}`}
                style={{ borderColor: color, background: "rgba(11,20,48,0.88)" }}
              >
                {got ? "✓" : "🪨"}
                <span className="absolute -right-1 -top-1 flex h-3 w-3 items-center justify-center rounded-full bg-[#ffc93c] text-[8px] font-black text-[#23202b]">
                  {i + 1}
                </span>
              </div>
            </div>
          );
        })}

        {/* best + destination + ground */}
        {bestAlt > 120 && bestAlt < target && (
          <div aria-hidden className="absolute left-0 right-0 border-t-2 border-dashed border-[#ffc93c]" style={{ bottom: `${yPct(bestAlt)}%` }}>
            <span className="absolute left-0.5 top-0 text-[8px] font-black text-[#ffc93c]">🏆ベスト</span>
          </div>
        )}
        <div aria-hidden className="absolute left-0 right-0 border-t-2 border-[#ffc93c]" style={{ bottom: `${yPct(target)}%` }}>
          <span className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-[13px] text-[13px] leading-none">{stage.emoji}</span>
        </div>
        <div aria-hidden className="absolute bottom-0 left-1/2 -translate-x-1/2 text-[12px] leading-none">🌍</div>

        {/* rocket (main body), nose arrow shows the body angle */}
        <div
          aria-hidden
          className="absolute z-10 flex h-[22px] w-[22px] -translate-x-1/2 translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#e63b2e] shadow-[0_0_0_2px_rgba(230,59,46,0.35)] transition-[left,bottom] duration-150"
          style={{ left: `${Math.max(8, Math.min(92, rocketX))}%`, bottom: `${Math.max(6, Math.min(96, rocketY))}%` }}
        >
          <span className="block text-[13px] font-black leading-none text-white" style={{ transform: `rotate(${angle}deg)` }}>↑</span>
          {(clampedX || clampedY) && (
            <span className="absolute -top-2 left-1/2 -translate-x-1/2 rounded-full bg-[#ffc93c] px-1 text-[8px] font-black leading-tight text-[#23202b]">
              {clampedY ? "▲" : radar.x > 0 ? "▶" : "◀"}
            </span>
          )}
        </div>
        {clampedX && (
          <div aria-hidden className="absolute bottom-0.5 left-0 right-0 text-center text-[7.5px] font-black tabular-nums text-[#ffc93c]">
            横{fmtDistance(radar.x)}{radar.x > 0 ? "→" : "←"}
          </div>
        )}
      </div>

      <div className="rounded-lg bg-white/[0.07] px-1 py-1 text-center leading-tight">
        <div className="truncate text-[9.5px] font-black" style={{ color: objective.color }}>{objective.label}</div>
        <div className="truncate text-[10.5px] font-black tabular-nums">{objective.detail}</div>
      </div>

      {/* constant angle dial */}
      <div className="mt-1 flex items-center gap-0.5 rounded-lg bg-white/[0.07] px-0.5 py-1">
        <svg aria-hidden className="h-[32px] w-[32px] shrink-0" viewBox="0 0 36 36">
          <circle cx="18" cy="18" r="15" fill="rgba(11,20,48,0.9)" stroke="rgba(255,255,255,0.28)" strokeWidth="1.5" />
          {targetArcs.map(([start, end], i) => (
            <path key={i} d={angleArc(start, end, 15, 18, 18)} fill="none"
              stroke={angleInTarget ? "#8fe388" : "rgba(143,227,136,0.55)"} strokeWidth="3" strokeLinecap="round" />
          ))}
          <g transform={`rotate(${angle} 18 18)`}>
            <line x1="18" y1="18" x2="18" y2="5" stroke={angleInTarget ? "#8fe388" : "#ffc93c"} strokeWidth="2.5" strokeLinecap="round" />
            <path d="M18 3 L15.5 8 L20.5 8 Z" fill={angleInTarget ? "#8fe388" : "#ffc93c"} />
          </g>
          <circle cx="18" cy="18" r="2.2" fill="#fff8ec" />
        </svg>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="whitespace-nowrap text-[13px] font-black tabular-nums" style={{ color: angleInTarget ? "#8fe388" : "#fff8ec" }}>
            {angle > 0 ? "+" : ""}{Math.round(angle)}°
          </div>
          <div className="whitespace-nowrap text-[8.5px] font-extrabold tabular-nums text-[#c9d6f2]">
            {spinArrow} {radar.rotations.toFixed(1)}回
          </div>
          <div className="truncate text-[7.5px] font-bold text-[#8fb3e8]">{angleLabel}</div>
        </div>
      </div>
      <div className="mt-1 text-center text-[9px] font-extrabold leading-tight tabular-nums">
        🌍 あと{fmt(Math.max(0, target - radar.maxAlt))}m
      </div>
    </div>
  );
}

type StageProgress = ApiResponse<typeof api, "listBestFlights">["progress"][number];

function HistoryDrawer(props: {
  bestByStage: StageBest[];
  initialStageId: string;
  progress: StageProgress[];
  totalFlights: number;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  onClose: () => void;
  onRestore: (flight: BestFlight) => void;
  onCleared: () => void;
  onCode: (flight: BestFlight) => void;
}) {
  const [confirmClear, setConfirmClear] = useState(false);
  const [histTab, setHistTab] = useState<"planet" | "extra">(
    () => stageById(props.initialStageId).group,
  );
  // One independent best five per destination; the strip below switches
  // which planet's records are shown.
  const [selectedStageId, setSelectedStageId] = useState(props.initialStageId);
  const selectedStage = stageById(selectedStageId);
  const selectedIdx = stageIndex(selectedStageId);
  const selectedBest = props.bestByStage.find((b) => b.stageId === selectedStageId);
  const flights = selectedBest?.flights ?? [];
  const stageFlights = selectedBest?.totalFlights ?? 0;
  const selectedUnlocked = selectedStage.group === "extra"
    ? (props.progress.find((x) => x.stageId === "pluto")?.missionCleared ?? false)
    : selectedIdx === 0
      || (() => { const pr = props.progress.find((x) => x.stageId === STAGES[selectedIdx - 1]!.id); return (pr?.cleared ?? false) || (pr?.missionCleared ?? false); })();
  const clearMutation = useMutation({
    mutationFn: () => api.clearHistory({ stageId: selectedStageId as "moon" }),
    onSuccess: () => {
      setConfirmClear(false);
      props.onCleared();
    },
  });
  const medals = ["🥇", "🥈", "🥉", "4️⃣", "5️⃣"];

  return (
    <div className="absolute inset-0 z-30 flex items-end bg-black/55" role="dialog" aria-label="目的地別ベスト5履歴">
      <div className="flex max-h-[90%] w-full flex-col rounded-t-3xl bg-[#fff8ec] text-[#23202b] shadow-2xl">
        <div className="flex items-center gap-2 px-4 pb-1 pt-3">
          <h2 className="min-w-0 flex-1 truncate text-[17px] font-black">
            🏆 {selectedStage.emoji}{selectedStage.shortName}ベスト5
          </h2>
          <span className="shrink-0 text-[12px] font-bold text-[#8a7a5c]">
            {selectedStage.shortName} {stageFlights}回・全{props.totalFlights}回
          </span>
          <button type="button" onClick={props.onClose} aria-label="履歴を閉じる"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f3e8cf] text-base font-black active:scale-95">
            ✕
          </button>
        </div>
        <div className="px-4 pb-1">
          <p className="pb-1 text-[11px] font-bold text-[#8a7a5c]">
            目的地ごとにベスト5を保存。惑星をタップして切り替え
          </p>
          <div className="flex gap-1 pb-1" role="tablist" aria-label="履歴のコース種類">
            {(["planet", "extra"] as const).map((tab) => (
              <button
                key={tab} type="button" role="tab" aria-selected={histTab === tab}
                aria-label={tab === "planet" ? "惑星コースの履歴" : "外伝コースの履歴"}
                onClick={() => setHistTab(tab)}
                className={`h-7 flex-1 rounded-full text-[12px] font-black active:scale-95 ${histTab === tab ? "bg-[#23202b] text-[#ffc93c]" : "bg-[#f3e8cf] text-[#7a4a12]"}`}
              >
                {tab === "planet" ? "🪐 惑星制覇" : "✨ 外伝コース"}
              </button>
            ))}
          </div>
          <div
            className="flex items-stretch justify-between gap-0.5 rounded-2xl bg-[#16213d] px-1.5 py-1.5"
            role="tablist"
            aria-label="目的地別ベスト5の切り替え（制覇状況）"
          >
            {(histTab === "extra" ? EXTRA_STAGES : STAGES).map((st) => {
              const i = STAGES.findIndex((x) => x.id === st.id);
              const pr = props.progress.find((x) => x.stageId === st.id);
              const cleared = pr?.missionCleared ?? false;
              const reachedOnly = !cleared && (pr?.cleared ?? false);
              const unlocked = st.group === "extra"
                ? (props.progress.find((x) => x.stageId === "pluto")?.missionCleared ?? false)
                : i === 0
                  || (() => { const prev = props.progress.find((x) => x.stageId === STAGES[i - 1]!.id); return (prev?.cleared ?? false) || (prev?.missionCleared ?? false); })();
              const selected = st.id === selectedStageId;
              const recordCount = props.bestByStage.find((b) => b.stageId === st.id)?.totalFlights ?? 0;
              return (
                <button
                  key={st.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  aria-label={`${st.shortName}のベスト5を見る${cleared ? "（ミッション制覇済み）" : reachedOnly ? "（到達済み・ミッション未完）" : unlocked ? "" : "（ロック中）"} 記録${recordCount}件${pr && pr.bestScore > 0 ? ` ベスト${fmt(pr.bestScore)}点` : ""}`}
                  onClick={() => { setSelectedStageId(st.id); setConfirmClear(false); }}
                  className={`relative flex min-w-0 flex-1 flex-col items-center rounded-xl px-0 py-1 active:scale-95 ${
                    selected ? "bg-[#ffc93c]" : "bg-white/[0.05]"
                  }`}
                >
                  <span className={`relative text-[19px] leading-none ${unlocked ? "" : "opacity-45"}`}>
                    {unlocked ? st.emoji : "🔒"}
                    {cleared && (
                      <span
                        aria-hidden
                        className="absolute -right-3 -top-1 rotate-[-12deg] rounded-sm border border-[#ff6b5e] bg-[#16213d]/70 px-0.5 text-[8px] font-black leading-tight text-[#ff6b5e]"
                      >
                        制覇
                      </span>
                    )}
                    {reachedOnly && (
                      <span
                        aria-hidden
                        className="absolute -right-3 -top-1 rotate-[-12deg] rounded-sm border border-[#7ec8f7] bg-[#16213d]/70 px-0.5 text-[7px] font-black leading-tight text-[#7ec8f7]"
                      >
                        到達済
                      </span>
                    )}
                  </span>
                  <span className={`mt-0.5 max-w-full truncate whitespace-nowrap text-[9px] font-extrabold leading-tight ${selected ? "text-[#23202b]" : "text-[#c9d6f2]"}`}>
                    {st.shortName}
                  </span>
                  <span className={`whitespace-nowrap text-[8px] font-bold leading-tight tabular-nums ${selected ? "text-[#7a4a12]" : "text-[#8fb3e8]"}`}>
                    {pr && pr.bestAltitudeM > 0 ? `${fmt(pr.bestAltitudeM)}m` : "—"}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
        <div className="overflow-y-auto px-4 pb-2">
          {props.loading && <p className="py-8 text-center text-sm font-bold text-[#8a7a5c]">読み込み中…</p>}
          {props.error && (
            <div className="py-8 text-center">
              <p className="text-sm font-bold text-[#c22e20]">履歴を読み込めませんでした</p>
              <button type="button" onClick={props.onRetry}
                className="mt-2 rounded-xl bg-[#23202b] px-4 py-2 text-sm font-extrabold text-white active:scale-95">
                もう一度読み込む
              </button>
            </div>
          )}
          {!props.loading && !props.error && flights.length === 0 && (
            <div className="py-8 text-center">
              <div className="text-4xl">{selectedUnlocked ? selectedStage.emoji : "🔒"}</div>
              <p className="mt-2 text-sm font-bold text-[#8a7a5c]">
                {selectedUnlocked ? (
                  <>
                    {selectedStage.shortName}の記録はまだないよ。<br />
                    1回飛ばすと、ここに設計図つきで残ります
                  </>
                ) : (
                  <>
                    {selectedStage.shortName}はまだロック中だよ。<br />
                    {selectedStage.group === "extra"
                      ? "冥王星ミッションを制覇すると外伝が解放されます"
                      : `${STAGES[selectedIdx - 1]!.name}をミッション制覇すると解放されます`}
                  </>
                )}
              </p>
            </div>
          )}
          <div className="flex flex-col gap-2.5">
            {flights.map((flight, i) => (
              <article key={flight.id} className="rounded-2xl border-2 border-[#eadfc4] bg-white p-2.5">
                <div className="flex items-start gap-2.5">
                  <MiniDesign design={flight.design} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline gap-1.5">
                      <span className="text-[17px]">{medals[i] ?? `${i + 1}位`}</span>
                      <span className="whitespace-nowrap text-[19px] font-black tabular-nums">{fmt(flight.score)}点</span>
                      <span className="truncate text-[12px] font-extrabold text-[#b3541e]">
                        {selectedStage.shortName}ベスト{i + 1}位
                        {flight.missionClear ? "・ミッション制覇" : flight.reachedMoon ? "・到達・未制覇" : `・最高${fmt(flight.maxAltitudeM)}m`}
                      </span>
                    </div>
                    <div className="truncate text-[12px] font-bold">「{flight.title}」</div>
                    <div className="text-[11px] font-bold text-[#8a7a5c] tabular-nums">
                      🌀{flight.rotations.toFixed(1)}回転 ・ 🧩脱落{flight.detachments} ・ 💥爆発{flight.explosions} ・ 🔧故障{flight.faults} ・ ⏱️{flight.durationSec.toFixed(0)}秒
                    </div>
                    <div className="text-[11px] font-bold text-[#8a7a5c]">
                      {flight.cost > 0 ? `${flight.cost}円・🧩${flight.design.length}パーツの設計 ・ ` : `🧩${flight.design.length}パーツの設計 ・ `}
                      {new Date(flight.createdAt).toLocaleString("ja-JP", {
                        month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit",
                      })}
                    </div>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span className="rounded-full bg-[#23202b] px-1.5 py-0.5 text-[10px] font-black text-[#ffc93c] tabular-nums">
                        🧩 合計{flight.design.length}個
                      </span>
                      {partsSummary(flight.design).map((s) => (
                        <span key={s.name} className="rounded-full bg-[#f3e8cf] px-1.5 py-0.5 text-[10px] font-extrabold">
                          {s.emoji}{s.name}×{s.count}
                        </span>
                      ))}
                    </div>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => props.onRestore(flight)}
                        className="h-9 rounded-xl bg-[#e63b2e] px-3 text-[12px] font-black text-white shadow-[0_3px_0_#9c2318] active:translate-y-0.5 active:shadow-none"
                      >
                        🔧 この設計を復元する
                      </button>
                      <button
                        type="button"
                        onClick={() => props.onCode(flight)}
                        aria-label="この設計の設計図コードとゴースト対戦を開く"
                        className="h-9 rounded-xl bg-[#274b73] px-3 text-[12px] font-black text-[#a8e0e4] active:scale-95"
                      >
                        📋コード/👻
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>
          {stageFlights > 0 && (
            <div className="py-3 text-center">
              {confirmClear ? (
                <span className="text-[12px] font-extrabold">
                  {selectedStage.shortName}の記録を全部消す？{" "}
                  <button type="button" disabled={clearMutation.isPending}
                    onClick={() => clearMutation.mutate()}
                    className="rounded-lg bg-[#c22e20] px-2.5 py-1.5 text-white active:scale-95">
                    消す
                  </button>{" "}
                  <button type="button" onClick={() => setConfirmClear(false)}
                    className="rounded-lg bg-[#f3e8cf] px-2.5 py-1.5 active:scale-95">
                    やめる
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => setConfirmClear(true)}
                  className="text-[12px] font-bold text-[#b09a6e] underline">
                  {selectedStage.name}の履歴を全部消す（他の目的地と制覇スタンプは残ります）
                </button>
              )}
              {clearMutation.isError && (
                <p className="mt-1 text-[12px] font-bold text-[#c22e20]">消去に失敗しました</p>
              )}
            </div>
          )}
        </div>
        {/* OneScreen already ends above the host bottom bar / home
            indicator, so only a small margin is needed here. */}
        <div aria-hidden className="h-3 shrink-0" />
      </div>
    </div>
  );
}

type StatsShape = ApiResponse<typeof api, "listBestFlights">["stats"];

/**
 * Collection: per-course medals (conquest / no-damage / thrifty), best
 * clear rank, lifetime titles and today's daily challenge. Everything is
 * derived from server-saved progress + stats.
 */
function CollectionDrawer(props: {
  progress: StageProgress[];
  stats: StatsShape;
  titleStats: TitleStats;
  playState: PlayState;
  totalFlights: number;
  daily: { label: string; stageId: string } | null;
  dailyDoneToday: boolean;
  extraUnlocked: boolean;
  onClose: () => void;
  onPickStage: (stage: StageDef) => void;
}) {
  const [titleFilter, setTitleFilter] = useState<"all" | "achieved" | "locked">("all");
  const [confirmReset, setConfirmReset] = useState(false);
  const titles = titlesFor(
    props.stats, props.progress, props.totalFlights, ALL_STAGES, props.titleStats,
    {
      stamps: props.playState.stamps,
      stampTotal: PARTS.length,
      gachaClears: props.playState.gachaClearCount,
      ghostWins: props.playState.ghostWins,
    },
  );
  const visibleTitles = titles.filter((title) =>
    titleFilter === "all" || (titleFilter === "achieved") === title.achieved);
  const titleCategories = [...new Set(visibleTitles.map((title) => title.category))];
  const achieved = titles.filter((t) => t.achieved);
  const medalCount = props.progress.reduce(
    (sum, pr) => sum + (pr.missionCleared ? 1 : 0) + (pr.medalClean ? 1 : 0) + (pr.medalThrifty ? 1 : 0),
    0,
  );
  const courseRow = (st: StageDef) => {
    const pr = props.progress.find((x) => x.stageId === st.id);
    const locked = st.group === "extra" && !props.extraUnlocked;
    const medal = (got: boolean, icon: string, label: string) => (
      <span
        key={label}
        className={`rounded-full px-1.5 py-0.5 text-[10px] font-extrabold leading-tight ${got ? "bg-[#fff3d6] text-[#7a4a12]" : "bg-[#f3e8cf]/60 text-[#b8a888]"}`}
        aria-label={`${label}${got ? "獲得済み" : "未獲得"}`}
      >
        {got ? icon : "・"}{label}
      </span>
    );
    return (
      <button
        key={st.id}
        type="button"
        disabled={locked}
        onClick={() => props.onPickStage(st)}
        aria-label={locked
          ? `${st.shortName}はロック中。冥王星ミッション制覇後に解放`
          : `${st.shortName}を選ぶ。制覇${pr?.missionCleared ? "済み" : "未完"}、ベストランク${rankLabel(pr?.bestRankPoints ?? 0)}`}
        className="flex w-full items-center gap-2 rounded-2xl border-2 border-[#eadfc4] bg-white px-2.5 py-2 text-left active:scale-[0.99] disabled:opacity-55"
      >
        <span className="shrink-0 text-[20px] leading-none">{locked ? "🔒" : st.emoji}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-black leading-tight">
            {st.shortName}
            <span className="ml-1 text-[10px] font-bold text-[#8a7a5c]">{st.mission.title}</span>
          </span>
          <span className="mt-1 flex flex-wrap gap-1">
            {medal(pr?.missionCleared ?? false, "🏆", "制覇")}
            {medal(pr?.medalClean ?? false, "🛡️", "ノーダメージ")}
            {medal(pr?.medalThrifty ?? false, "💰", "節約")}
          </span>
        </span>
        <span
          className="shrink-0 rounded-md px-1.5 py-0.5 text-[12px] font-black leading-none text-white"
          style={{
            background: (pr?.bestRankPoints ?? 0) >= 82 ? "#e8a13a"
              : (pr?.bestRankPoints ?? 0) >= 65 ? "#3f9e4d"
              : (pr?.bestRankPoints ?? 0) >= 48 ? "#3d7bd6" : "#c9b896",
          }}
        >
          {rankLabel(pr?.bestRankPoints ?? 0)}
        </span>
      </button>
    );
  };
  return (
    <div className="absolute inset-0 z-30 flex items-end bg-black/55" role="dialog" aria-label="コレクション（メダルと称号）">
      <div className="flex max-h-[92%] w-full flex-col rounded-t-3xl bg-[#fff8ec] text-[#23202b] shadow-2xl">
        <div className="flex items-center gap-2 px-4 pb-1 pt-3">
          <h2 className="min-w-0 flex-1 truncate text-[17px] font-black">🎖️ コレクション</h2>
          <span className="shrink-0 text-[12px] font-bold text-[#8a7a5c]">
            メダル{medalCount}/45・称号{achieved.length}/{titles.length}
          </span>
          <button type="button" onClick={props.onClose} aria-label="コレクションを閉じる"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f3e8cf] text-base font-black active:scale-95">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-4">
          {props.daily && (
            <div className="mb-2 rounded-2xl bg-[#23202b] px-3 py-2 text-[#ffc93c]">
              <div className="text-[11px] font-black">📅 今日の日替わりチャレンジ{props.dailyDoneToday ? " ✅達成済み" : ""}</div>
              <div className="text-[14px] font-black leading-snug">{props.daily.label}</div>
              <div className="text-[11px] font-bold text-[#c9d6f2]">
                🔥{props.stats.dailyStreak}日連続・通算{props.stats.dailyDoneCount}回達成
              </div>
            </div>
          )}
          <div className="mb-2 rounded-2xl bg-[#5b2a4a] px-3 py-2 text-[#ffe3f1]">
            <div className="text-[11px] font-black">🎰 無茶振り＆👻ゴースト記録</div>
            <div className="text-[12.5px] font-extrabold leading-snug">
              🐾スタンプ {props.playState.stamps.length}/{PARTS.length}・
              無茶振り {props.playState.gachaClearCount}回クリア（最高{props.playState.gachaBestStreak}連続・コレクション{props.playState.collection.length}種）・
              ゴースト {props.playState.ghostWins}勝{props.playState.ghostLosses}敗{props.playState.ghostDraws}分
            </div>
          </div>
          <h3 className="pb-1 text-[13px] font-black">🪐 惑星制覇コースのメダル</h3>
          <div className="flex flex-col gap-1.5">{STAGES.map(courseRow)}</div>
          <h3 className="pb-1 pt-3 text-[13px] font-black">
            ✨ 外伝コースのメダル{props.extraUnlocked ? "" : "（冥王星ミッション制覇で解放）"}
          </h3>
          <div className="flex flex-col gap-1.5">{EXTRA_STAGES.map(courseRow)}</div>
          <p className="pt-1.5 text-[11px] font-bold leading-snug text-[#8a7a5c]">
            メダルは別々の飛行で集めてOK。ノーダメージ＝脱落・爆発なしで制覇（花火・彗星は脱落なしでOK）、節約＝予算70%以下で制覇。ランクは残予算・事故の少なさ・安定飛行で決まり、S狙いがやり込みだよ。
          </p>
          <h3 className="pb-1 pt-3 text-[13px] font-black">
            👑 称号（{achieved.length}/{titles.length}種）
          </h3>
          <div className="flex gap-1 pb-2" role="tablist" aria-label="称号の絞り込み">
            {([
              ["all", `すべて ${titles.length}`],
              ["achieved", `獲得済み ${achieved.length}`],
              ["locked", `未獲得 ${titles.length - achieved.length}`],
            ] as const).map(([filter, label]) => (
              <button
                key={filter} type="button" role="tab" aria-selected={titleFilter === filter}
                aria-label={`称号を${label}で表示`}
                onClick={() => setTitleFilter(filter)}
                className={`h-8 flex-1 rounded-full text-[11.5px] font-black active:scale-95 ${titleFilter === filter ? "bg-[#23202b] text-[#ffc93c]" : "bg-[#f3e8cf] text-[#7a4a12]"}`}
              >
                {label}
              </button>
            ))}
          </div>
          {titleCategories.map((category) => {
            const inCategory = visibleTitles.filter((title) => title.category === category);
            const gotInCategory = titles.filter(
              (title) => title.category === category && title.achieved,
            ).length;
            const totalInCategory = titles.filter((title) => title.category === category).length;
            return (
              <div key={category} className="pb-2.5">
                <h4 className="pb-1 text-[12px] font-black text-[#7a4a12]">
                  {category}
                  <span className="ml-1 text-[10px] font-extrabold text-[#b09a6e]">
                    {gotInCategory}/{totalInCategory}
                  </span>
                </h4>
                <div className="grid grid-cols-2 gap-1.5">
                  {inCategory.map((title) => (
                    <div
                      key={title.id}
                      className={`rounded-2xl border-2 px-2.5 py-2 ${title.achieved ? "border-[#ffc93c] bg-[#fff3d6]" : "border-[#eadfc4] bg-white opacity-70"}`}
                      aria-label={`称号${title.name}：${title.desc}（${title.progress}）${title.achieved ? "獲得済み" : "未獲得"}`}
                    >
                      <div className="text-[12.5px] font-black leading-tight">
                        {title.achieved ? title.icon : "🔒"} {title.name}
                      </div>
                      <div className="text-[10.5px] font-bold leading-snug text-[#8a7a5c]">
                        {title.achieved ? title.desc : `条件：${title.desc}`}
                      </div>
                      <div className="text-[10.5px] font-extrabold leading-snug text-[#b3541e]">
                        {title.progress}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {visibleTitles.length === 0 && (
            <p className="py-4 text-center text-[12px] font-bold text-[#8a7a5c]">
              この条件の称号はまだないよ
            </p>
          )}
          <p className="pt-2 text-[11px] font-bold text-[#8a7a5c]">
            累計爆発{Math.max(props.stats.totalExplosions, props.titleStats.totalExplosions)}回・最大回転{props.stats.maxRotations.toFixed(1)}回・使用パーツ{new Set([...props.stats.partsUsed, ...Object.keys(props.titleStats.partFlightCounts)]).size}/{PARTS.length}種・全{props.totalFlights}回飛行
          </p>
          <div className="pt-4 text-center">
            {confirmReset ? (
              <span className="text-[12px] font-extrabold text-[#c22e20]">
                履歴・制覇・メダル・称号・無茶振り・スタンプを全部消して最初からにする？{" "}
                <button type="button"
                  onClick={() => {
                    resetAllData();
                    try {
                      ["rocket-moon-design-v1", "rocket-stage-v1", "rocket-course-tab-v1",
                        "rocket-advice-last-v1", "rocket-pilot-recent-v1", "rocket-ghost-code-v1"]
                        .forEach((k) => localStorage.removeItem(k));
                    } catch { /* ignore */ }
                    window.location.reload();
                  }}
                  className="rounded-lg bg-[#c22e20] px-2.5 py-1.5 text-white active:scale-95">
                  全部消す
                </button>{" "}
                <button type="button" onClick={() => setConfirmReset(false)}
                  className="rounded-lg bg-[#f3e8cf] px-2.5 py-1.5 text-[#23202b] active:scale-95">
                  やめる
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmReset(true)}
                className="text-[12px] font-bold text-[#b09a6e] underline">
                セーブデータをリセットする（このブラウザの記録を全部消す）
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const RARITY_STYLE: Record<string, string> = {
  N: "bg-[#8a7a5c] text-white",
  R: "bg-[#3d7bd6] text-white",
  SR: "bg-[#8a4fd6] text-white",
  UR: "bg-[#e8a13a] text-[#23202b]",
};

/**
 * 猫の無茶振りガチャ drawer: current challenge (course + 3 conditions),
 * draw/redraw, streak & collection records, and the item stamp rally.
 * Hero draws prioritise unstamped parts, so the rally always progresses.
 */
function MuchaburiDrawer(props: {
  playState: PlayState;
  challenge: MuchaburiChallenge | null;
  design: PlacedPart[];
  currentStage: StageDef;
  unlockedStages: StageDef[];
  drawing: boolean;
  onDraw: (challenge: MuchaburiChallenge, redraw: boolean) => void;
  onPickStage: (stage: StageDef) => void;
  onClose: () => void;
}) {
  const [confirmRedraw, setConfirmRedraw] = useState(false);
  const [selectedStamp, setSelectedStamp] = useState<string | null>(null);
  const [catLineIdx, setCatLineIdx] = useState(() => Math.floor(Math.random() * 6));
  const { playState, challenge } = props;
  const stamps = new Set(playState.stamps);
  const remaining = PARTS.filter((p) => !stamps.has(p.id));
  const catLines = PILOT_LINES.gacha ?? [];
  const draw = (redraw: boolean) => {
    const next = drawChallenge(props.unlockedStages, playState.stamps);
    if (!next) return;
    sound.play("fanfare");
    setCatLineIdx((i) => (i + 1) % Math.max(1, catLines.length));
    setConfirmRedraw(false);
    props.onDraw(next, redraw);
  };
  const challengeStage = challenge ? stageById(challenge.stageId) : null;
  const designStatus = challenge
    ? designConditionStatus(challenge, props.design)
    : [];
  const selectedTemplate = selectedStamp ? HERO_TEMPLATES[selectedStamp] : null;
  const selectedPart = selectedStamp ? PART_BY_ID.get(selectedStamp) : null;

  return (
    <div className="absolute inset-0 z-30 flex items-end bg-black/55" role="dialog" aria-label="猫の無茶振りガチャとアイテムスタンプラリー">
      <div className="flex max-h-[92%] w-full flex-col rounded-t-3xl bg-[#fff8ec] text-[#23202b] shadow-2xl">
        <div className="flex items-center gap-2 px-4 pb-1 pt-3">
          <h2 className="min-w-0 flex-1 text-[15px] font-black leading-tight">🎰 猫の無茶振りガチャ</h2>
          <span className="shrink-0 text-[12px] font-bold text-[#8a7a5c]">
            🔥{playState.gachaStreak}連続・コレクション{playState.collection.length}種
          </span>
          <button type="button" onClick={props.onClose} aria-label="無茶振りガチャを閉じる"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f3e8cf] text-base font-black active:scale-95">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-4">
          <div className="flex items-start gap-1.5 rounded-2xl bg-white px-2.5 py-2">
            <span className="shrink-0 text-[22px] leading-none" aria-hidden>😼</span>
            <div className="min-w-0 text-[12.5px] font-extrabold leading-snug">
              「{catLines[catLineIdx % Math.max(1, catLines.length)] ?? "無茶振りするにゃ"}」
              <div className="text-[11px] font-bold text-[#8a7a5c]">
                コース＋縛り3つを引いて、ミッション制覇と全部の条件を同時に満たすにゃ。
                主役は未スタンプのアイテムを優先して出すから、遊べば必ず全アイテムを使うことになるにゃ。
              </div>
            </div>
          </div>

          {challenge && challengeStage ? (
            <div className="mt-2 rounded-2xl bg-[#5b2a4a] px-3 py-2.5 text-[#ffe3f1]">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className={`rounded-md px-1.5 py-0.5 text-[13px] font-black leading-none ${RARITY_STYLE[challenge.rarity]}`}>
                  {challenge.rarity}
                </span>
                <span className="text-[15px] font-black">
                  {challengeStage.emoji}{challengeStage.shortName}「{challengeStage.mission.title}」
                </span>
                <span className="text-[12px] font-extrabold text-[#ff9ecb]">
                  スコア×{challenge.multiplier}
                </span>
              </div>
              <div className="mt-1.5 flex flex-col gap-1">
                {challenge.conditions.map((cond, i) => {
                  const status = designStatus[i];
                  const sameCourse = challenge.stageId === props.currentStage.id;
                  // Parts cap: under = normal, exactly at cap = achieved
                  // green, over = warning red (status.ok alone can't tell
                  // under from exact).
                  const capState = cond.kind === "partsCap" && cond.value !== undefined
                    ? props.design.length > cond.value ? "over"
                      : props.design.length === cond.value ? "exact" : "under"
                    : null;
                  return (
                    <div key={i} className="rounded-lg bg-white/10 px-2 py-1.5 text-[12px] font-bold leading-snug">
                      <span aria-hidden>{["①", "②", "③"][i]} </span>
                      {cond.label}
                      {status && (sameCourse || status.ok !== null) && (
                        <span className={`ml-1 font-black tabular-nums ${
                          capState === "over" ? "text-[#ffb3a7]"
                            : capState === "exact" ? "text-[#8fe388]"
                              : capState === "under" ? "text-white"
                                : status.ok === null ? "text-[#c9d6f2]" : status.ok ? "text-[#8fe388]" : "text-[#ffb3a7]"
                        }`}>
                          {status.ok === null ? "" : status.ok ? "✓" : "✗"} {status.detail}
                          {capState === "exact" ? "（上限ちょうど！）" : capState === "over" ? `（${props.design.length - (cond.value ?? 0)}個オーバー）` : ""}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
              <div className="mt-1 text-[11px] font-bold tabular-nums text-white/85">
                今の設計：🧩パーツ合計{props.design.length}個・{designCost(props.design)}円
                {challenge.stageId !== props.currentStage.id ? "（コースが違うけど、設計側の条件は今の設計で判定中）" : ""}
              </div>
              <div className="mt-1 text-[11px] font-bold text-[#ff9ecb]">
                {HERO_TEMPLATES[challenge.heroPartId]?.hint}
              </div>
              <div className="mt-2 flex gap-1.5">
                {challenge.stageId !== props.currentStage.id && (
                  <button type="button" onClick={() => props.onPickStage(challengeStage)}
                    className="h-10 min-w-0 flex-1 rounded-xl bg-[#ffc93c] text-[13px] font-black text-[#23202b] active:scale-95">
                    {challengeStage.emoji} {challengeStage.shortName}へ行く
                  </button>
                )}
                <button type="button" onClick={props.onClose}
                  className="h-10 min-w-0 flex-1 rounded-xl bg-[#e63b2e] text-[13px] font-black text-white active:scale-95">
                  🔧 設計して挑戦
                </button>
                {confirmRedraw ? (
                  <button type="button" disabled={props.drawing} onClick={() => draw(true)}
                    className="h-10 min-w-0 flex-1 rounded-xl bg-white text-[12px] font-black text-[#c22e20] active:scale-95">
                    連続記録リセットで引き直す
                  </button>
                ) : (
                  <button type="button" onClick={() => setConfirmRedraw(true)}
                    aria-label="引き直す（連続クリア記録がリセットされます）"
                    className="h-10 shrink-0 rounded-xl bg-white/15 px-3 text-[13px] font-black text-white active:scale-95">
                    🎲引き直す
                  </button>
                )}
              </div>
              {confirmRedraw && (
                <div className="mt-1 text-center text-[11px] font-bold text-[#ffb3a7]">
                  引き直すと🔥連続クリア記録（現在{playState.gachaStreak}）が0に戻るよ
                </div>
              )}
            </div>
          ) : (
            <button type="button" disabled={props.drawing} onClick={() => draw(false)}
              className="mt-2 h-14 w-full rounded-2xl bg-[#e63b2e] text-[17px] font-black text-white shadow-[0_5px_0_#9c2318] active:translate-y-1 active:shadow-none disabled:opacity-50">
              🎰 無茶振りを引く！
            </button>
          )}

          <div className="mt-2 grid grid-cols-4 gap-1 text-center text-[11px] font-bold">
            <div className="rounded-lg bg-[#f3e8cf] py-1">🔥連続<br /><span className="text-[14px] tabular-nums">{playState.gachaStreak}</span></div>
            <div className="rounded-lg bg-[#f3e8cf] py-1">最高連続<br /><span className="text-[14px] tabular-nums">{playState.gachaBestStreak}</span></div>
            <div className="rounded-lg bg-[#f3e8cf] py-1">通算クリア<br /><span className="text-[14px] tabular-nums">{playState.gachaClearCount}</span></div>
            <div className="rounded-lg bg-[#f3e8cf] py-1">コレクション<br /><span className="text-[14px] tabular-nums">{playState.collection.length}種</span></div>
          </div>

          <h3 className="pb-1 pt-3 text-[13px] font-black">
            🐾 アイテムスタンプラリー（{stamps.size}/{PARTS.length}）
            {remaining.length > 0
              ? <span className="ml-1 text-[11px] font-extrabold text-[#b3541e]">あと{remaining.length}種：{remaining.map((p) => p.name).join("・")}</span>
              : <span className="ml-1 text-[11px] font-extrabold text-[#3f7d2e]">全スタンプ達成！称号「スタンプラリー制覇」🎉</span>}
          </h3>
          <div className="grid grid-cols-5 gap-1.5" role="list" aria-label="アイテムスタンプ一覧">
            {PARTS.map((part) => {
              const stamped = stamps.has(part.id);
              return (
                <button
                  key={part.id}
                  type="button"
                  role="listitem"
                  aria-label={`${part.name}：${stamped ? "スタンプ済み" : "未スタンプ"}。主役条件を見る`}
                  aria-pressed={selectedStamp === part.id}
                  onClick={() => { sound.play("click"); setSelectedStamp(part.id); }}
                  className={`relative flex flex-col items-center rounded-xl border-2 px-0.5 py-1.5 active:scale-95 ${
                    selectedStamp === part.id
                      ? "border-[#e63b2e] bg-white"
                      : stamped ? "border-[#ffc93c] bg-[#fff3d6]" : "border-[#eadfc4] bg-white opacity-55"
                  }`}
                >
                  <span className="text-[19px] leading-none">{part.emoji}</span>
                  <span className="w-full truncate text-center text-[9.5px] font-extrabold leading-tight">{part.name}</span>
                  {stamped && (
                    <span aria-hidden className="absolute -right-1 -top-1 rotate-[-14deg] rounded-sm border border-[#c22e20] bg-white/85 px-0.5 text-[8px] font-black leading-tight text-[#c22e20]">
                      🐾済
                    </span>
                  )}
                </button>
              );
            })}
          </div>
          {selectedPart && selectedTemplate && (
            <div className="mt-2 rounded-2xl bg-white px-3 py-2 text-[12px] font-bold leading-snug">
              <div className="font-black">
                {selectedPart.emoji}{selectedPart.name}
                {stamps.has(selectedPart.id) ? "（スタンプ済み🐾）" : "（未スタンプ）"}
                <span className="ml-1 text-[#b3541e]">{selectedPart.cost}円</span>
              </div>
              <div>効果：{selectedPart.desc}</div>
              <div>主役条件：{selectedTemplate.label(props.currentStage)}</div>
              <div className="text-[#8a7a5c]">ヒント：{selectedTemplate.hint}</div>
            </div>
          )}
          <p className="pt-2 text-[11px] font-bold leading-snug text-[#8a7a5c]">
            レア度は条件の難しさで決まり、スコア倍率はN×1.2・R×1.5・SR×2・UR×3。
            引いた挑戦はクリアするか引き直すまで残るよ。失敗しても挑戦と連続記録はそのまま。
          </p>
        </div>
      </div>
    </div>
  );
}

/**
 * 設計図コード & ゴースト対戦 drawer: export the current/best design as
 * a copyable code, import a code (with checksum validation), restore it
 * or set it as the ghost that flies the same course simultaneously.
 */
function GhostDrawer(props: {
  playState: PlayState;
  currentStage: StageDef;
  currentDesign: PlacedPart[];
  bestFlight: BestFlight | null;
  ghostSetting: GhostSetting | null;
  exportCode: string;
  onSetGhost: (setting: GhostSetting | null) => void;
  onUseDesign: (stage: StageDef, design: PlacedPart[]) => void;
  onPickStage: (stage: StageDef) => void;
  onClose: () => void;
}) {
  const [importText, setImportText] = useState("");
  const [importError, setImportError] = useState("");
  const [imported, setImported] = useState<{ stage: StageDef; design: PlacedPart[]; cost: number } | null>(null);
  const [copied, setCopied] = useState("");
  const currentCode = encodeDesign(props.currentStage.id, props.currentDesign);
  const bestCode = props.bestFlight
    ? encodeDesign(props.bestFlight.stageId || props.currentStage.id, props.bestFlight.design)
    : "";
  const shownExport = props.exportCode || currentCode;

  const doCopy = async (code: string, key: string) => {
    const ok = await copyText(code);
    setCopied(ok ? key : "");
    if (!ok) setImportError("コピーできなかったよ。コードを長押ししてコピーしてね");
    sound.play("click");
  };
  const doImport = () => {
    const result = decodeDesign(importText);
    if (!result.ok) {
      setImported(null);
      setImportError(result.error);
      navigator.vibrate?.(40);
      return;
    }
    setImportError("");
    setImported(result);
    sound.play("milestone");
  };

  const codeBox = (label: string, code: string, key: string) => (
    <div className="mt-1.5">
      <div className="flex items-center gap-1.5">
        <span className="min-w-0 flex-1 truncate text-[12px] font-black">{label}</span>
        <button type="button" onClick={() => void doCopy(code, key)}
          aria-label={`${label}をコピーする`}
          className="h-8 shrink-0 rounded-lg bg-[#23202b] px-2.5 text-[11px] font-black text-[#ffc93c] active:scale-95">
          {copied === key ? "✓コピーした" : "📋コピー"}
        </button>
      </div>
      <textarea
        readOnly
        value={code}
        aria-label={`${label}のコード`}
        rows={2}
        onFocus={(e) => e.currentTarget.select()}
        className="mt-1 w-full resize-none break-all rounded-lg bg-[#16213d] px-2 py-1.5 font-mono text-[11px] font-bold leading-snug text-[#a8e0e4]"
      />
    </div>
  );

  return (
    <div className="absolute inset-0 z-30 flex items-end bg-black/55" role="dialog" aria-label="ゴースト対戦と設計図コード">
      <div className="flex max-h-[92%] w-full flex-col rounded-t-3xl bg-[#fff8ec] text-[#23202b] shadow-2xl">
        <div className="flex items-center gap-2 px-4 pb-1 pt-3">
          <h2 className="min-w-0 flex-1 text-[15px] font-black leading-tight">👻 ゴースト対戦＆設計図コード</h2>
          <span className="shrink-0 text-[12px] font-bold text-[#8a7a5c]">
            {props.playState.ghostWins}勝{props.playState.ghostLosses}敗{props.playState.ghostDraws}分
          </span>
          <button type="button" onClick={props.onClose} aria-label="ゴースト対戦を閉じる"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#f3e8cf] text-base font-black active:scale-95">
            ✕
          </button>
        </div>
        <div className="overflow-y-auto px-4 pb-4">
          <p className="text-[12px] font-bold leading-snug text-[#7a4a12]">
            設計をコードにして友達と交換したり、自分のベスト設計をゴーストにして同じコースを同時に飛ばして比べよう。
            勝敗はミッション制覇→スコアの順。回転・爆発・姿勢などの芸術点はねこが審査するにゃ。
          </p>

          {props.ghostSetting ? (
            <div className="mt-2 rounded-2xl bg-[#274b73] px-3 py-2.5 text-[#e2ecf9]">
              <div className="flex items-center gap-2">
                <MiniDesign design={props.ghostSetting.design} />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-black">
                    👻 {stageById(props.ghostSetting.stageId).shortName}にゴースト設定中
                  </div>
                  <div className="truncate text-[11px] font-bold text-[#a8e0e4]">
                    {props.ghostSetting.label}・{designCost(props.ghostSetting.design)}円・🧩パーツ合計{props.ghostSetting.design.length}個
                    {props.ghostSetting.stageId === props.currentStage.id
                      ? "・発射で同時飛行！"
                      : "・コースが違うと対戦にならないよ"}
                  </div>
                </div>
              </div>
              <div className="mt-2 flex gap-1.5">
                {props.ghostSetting.stageId !== props.currentStage.id && (
                  <button type="button"
                    onClick={() => props.onPickStage(stageById(props.ghostSetting!.stageId))}
                    className="h-9 min-w-0 flex-1 rounded-xl bg-[#ffc93c] text-[12px] font-black text-[#23202b] active:scale-95">
                    {stageById(props.ghostSetting.stageId).shortName}へ行く
                  </button>
                )}
                <button type="button" onClick={() => props.onSetGhost(null)}
                  className="h-9 min-w-0 flex-1 rounded-xl bg-white/15 text-[12px] font-black text-white active:scale-95">
                  ゴーストを解除
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-2 rounded-2xl bg-[#e2ecf9] px-3 py-2 text-[12px] font-bold text-[#274b73]">
              ゴーストはまだ設定されてないよ。下でコードを読み込むか、自分のベストをゴーストにしよう。
            </div>
          )}

          <h3 className="pt-3 text-[13px] font-black">📤 設計図コードを書き出す</h3>
          {codeBox(
            props.exportCode
              ? `選んだ飛行の設計${(() => { const d = decodeDesign(props.exportCode); return d.ok ? `（🧩パーツ合計${d.design.length}個・${d.cost}円）` : ""; })()}`
              : `今の設計（${props.currentStage.shortName}・🧩パーツ合計${props.currentDesign.length}個・${designCost(props.currentDesign)}円）`,
            shownExport, "export",
          )}
          {bestCode && !props.exportCode && codeBox(
            `自分のベスト設計（${props.currentStage.shortName}ベスト1位・🧩パーツ合計${props.bestFlight!.design.length}個・${designCost(props.bestFlight!.design)}円）`, bestCode, "best",
          )}
          {props.bestFlight && (
            <button type="button"
              onClick={() => props.onSetGhost({
                stageId: props.bestFlight!.stageId || props.currentStage.id,
                design: props.bestFlight!.design,
                label: "自分のベスト設計",
              })}
              className="mt-2 h-10 w-full rounded-xl bg-[#274b73] text-[13px] font-black text-[#a8e0e4] active:scale-95">
              👻 自分のベスト設計をゴーストにする
            </button>
          )}

          <h3 className="pt-3 text-[13px] font-black">📥 コードを読み込む</h3>
          <textarea
            value={importText}
            onChange={(e) => { setImportText(e.target.value); setImportError(""); }}
            aria-label="設計図コードを貼り付ける"
            placeholder="ROCKET1.… のコードを貼り付けてね"
            rows={3}
            className="mt-1 w-full resize-none break-all rounded-lg border-2 border-[#eadfc4] bg-white px-2 py-1.5 font-mono text-[11px] font-bold leading-snug text-[#23202b]"
          />
          {importError && (
            <div className="mt-1 rounded-lg bg-[#fde3de] px-2 py-1.5 text-[12px] font-extrabold text-[#a3271a]" role="alert">
              ⚠️ {importError}
            </div>
          )}
          <button type="button" onClick={doImport}
            className="mt-1.5 h-10 w-full rounded-xl bg-[#23202b] text-[13px] font-black text-[#ffc93c] active:scale-95">
            コードを検証して読み込む
          </button>
          {imported && (
            <div className="mt-2 rounded-2xl border-2 border-[#3d7bd6] bg-white px-3 py-2.5">
              <div className="flex items-center gap-2">
                <MiniDesign design={imported.design} />
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-black">
                    {imported.stage.emoji}{imported.stage.shortName}の設計（🧩パーツ合計{imported.design.length}個・{imported.cost}円）
                  </div>
                  <div className="text-[11px] font-bold text-[#8a7a5c]">
                    予算{imported.stage.budget}円
                    {imported.cost > imported.stage.budget ? "・⚠️予算オーバー（ゴーストとしては飛べるよ）" : "・予算内"}
                  </div>
                  <div className="mt-0.5 flex flex-wrap gap-1">
                    <span className="rounded-full bg-[#23202b] px-1.5 py-0.5 text-[10px] font-black text-[#ffc93c] tabular-nums">
                      🧩 合計{imported.design.length}個
                    </span>
                    {partsSummary(imported.design).slice(0, 8).map((s) => (
                      <span key={s.name} className="rounded-full bg-[#f3e8cf] px-1.5 py-0.5 text-[10px] font-extrabold">
                        {s.emoji}{s.name}×{s.count}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
              <div className="mt-2 flex gap-1.5">
                <button type="button"
                  onClick={() => props.onSetGhost({
                    stageId: imported.stage.id,
                    design: imported.design,
                    label: "読み込んだ設計",
                  })}
                  className="h-10 min-w-0 flex-1 rounded-xl bg-[#274b73] text-[12.5px] font-black text-[#a8e0e4] active:scale-95">
                  👻 ゴーストに設定
                </button>
                <button type="button"
                  onClick={() => props.onUseDesign(imported.stage, imported.design)}
                  className="h-10 min-w-0 flex-1 rounded-xl bg-[#e63b2e] text-[12.5px] font-black text-white active:scale-95">
                  🔧 この設計を使う
                </button>
              </div>
            </div>
          )}
          <p className="pt-2 text-[11px] font-bold leading-snug text-[#8a7a5c]">
            コードにはコースとパーツ配置・向きが入り、チェックサムで誤りを検出するよ。
            ゴーストは半透明で衝突しない。通算{props.playState.ghostWins}勝{props.playState.ghostLosses}敗{props.playState.ghostDraws}分・
            最高{props.playState.ghostBestStreak}連勝。
          </p>
        </div>
      </div>
    </div>
  );
}
