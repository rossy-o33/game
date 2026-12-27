// 猫の無茶振りガチャ + アイテムスタンプラリー.
//
// A draw is course + 3 conditions: (a) a hero part that must be used for
// its unique effect, (b) a build constraint, (c) a flight condition.
// Generation excludes contradictory / impossible combinations, and hero
// templates are restricted to courses where their effect can actually
// decide the flight. Hero draws prioritise unstamped parts, so playing
// the gacha eventually forces every part in the catalogue to be used.
//
// Everything here is pure logic over a FlightSummary, so it ports to a
// static build unchanged (persistence lives behind the action layer).

import {
  PARTS, PART_BY_ID, designCost, stageById,
  type FlightState, type PlacedPart, type StageDef,
} from "./game";

// ---------------------------------------------------------- flight summary

export interface FlightSummary {
  stageId: string;
  design: PlacedPart[];
  cost: number;
  counts: Record<string, number>;
  missionClear: boolean;
  mainReached: boolean;
  score: number;
  maxAlt: number;
  rotations: number; // main-body rotations
  detachments: number;
  explosions: number;
  explosionKinds: Record<string, number>;
  faults: number;
  duration: number;
  maxLateral: number;
  reachTime: number;
  reachSpeed: number;
  reachTiltDeg: number;
  maxTiltDeg: number;
  catAtReach: boolean;
  catAtReturn: boolean;
  returnGatePassed: boolean | null;
  heat: number;
  collectedCount: number;
  reachPartIds: string[];
  wheelRollM: number;
  fanBurnTime: number;
  balloonLiftTime: number;
  parachuteOpenTime: number;
  umbrellaOpenTime: number;
  umbrellaGlideM: number;
  rubberStretchMax: number;
  springStretchMax: number;
  mainspringSpin: number;
  mainspringReleased: number;
  speedAt5: number;
  thrustDuration: number;
  maxMainSpeed: number;
  duckBounces: number;
  springBounces: number;
}

export function summarizeFlight(s: FlightState, score: number): FlightSummary {
  const counts: Record<string, number> = {};
  for (const p of s.design) counts[p.partId] = (counts[p.partId] ?? 0) + 1;
  const explosionKinds: Record<string, number> = {};
  for (const e of s.explosionLog) explosionKinds[e.kind] = (explosionKinds[e.kind] ?? 0) + 1;
  return {
    stageId: s.stage.id,
    design: s.design,
    cost: designCost(s.design),
    counts,
    missionClear: s.missionClear,
    mainReached: s.mainReached,
    score,
    maxAlt: s.maxAlt,
    rotations: s.mainRotations,
    detachments: s.detachments,
    explosions: s.explosions,
    explosionKinds,
    faults: s.faults,
    duration: s.t,
    maxLateral: s.maxLateral,
    reachTime: s.reachTime,
    reachSpeed: s.reachSpeed,
    reachTiltDeg: s.reachTiltDeg,
    maxTiltDeg: s.maxTiltDeg,
    catAtReach: s.catAtReach,
    catAtReturn: s.catAtReturn,
    returnGatePassed: s.returnGatePassed,
    heat: s.heat,
    collectedCount: s.collected.filter(Boolean).length,
    reachPartIds: s.reachPartIds,
    wheelRollM: s.wheelRollM,
    fanBurnTime: s.fanBurnTime,
    balloonLiftTime: s.balloonLiftTime,
    parachuteOpenTime: s.parachuteOpenTime,
    umbrellaOpenTime: s.umbrellaOpenTime,
    umbrellaGlideM: s.umbrellaGlideM,
    rubberStretchMax: s.rubberStretchMax,
    springStretchMax: s.springStretchMax,
    mainspringSpin: s.mainspringSpin,
    mainspringReleased: s.mainspringReleased,
    speedAt5: s.speedAt5,
    thrustDuration: s.thrustEndAt > 0 ? s.thrustEndAt : Math.max(0, s.reachTime),
    maxMainSpeed: s.maxMainSpeed,
    duckBounces: s.duckBounces,
    springBounces: s.springBounces,
  };
}

// ---------------------------------------------------------- hero templates

export interface HeroTemplate {
  partId: string;
  /** Required number of the hero part in the design. */
  count: number;
  /** 1 easy .. 3 hard, feeds rarity. */
  difficulty: 1 | 2 | 3;
  /** Courses where this effect can decide the flight; null = any. */
  courses: string[] | null;
  /** Courses where it can never work (mission conflicts). */
  excludeCourses?: string[];
  label: (stage: StageDef) => string;
  hint: string;
  check: (sum: FlightSummary, stage: StageDef) => { ok: boolean; detail: string };
}

const NO_EXPLOSION_MISSIONS = ["moon", "neptune", "pluto", "europa", "earthreturn"];
const EXPLOSION_MISSIONS = ["hanabi", "comet"];
const LONG_COURSES = ["jupiter", "saturn", "uranus", "neptune", "pluto", "hanabi", "asteroid", "europa", "titan", "comet", "earthreturn"];

function intact(partId: string) {
  return (sum: FlightSummary) => ({
    ok: sum.mainReached && sum.reachPartIds.includes(partId),
    detail: sum.reachPartIds.includes(partId) ? "無事に届いた" : "途中で離れた/壊れた",
  });
}

export const HERO_TEMPLATES: Record<string, HeroTemplate> = {
  engine: {
    partId: "engine", count: 3, difficulty: 1,
    courses: null, excludeCourses: ["venus", "titan", "earthreturn"],
    label: () => "エンジン3基以上で速く到達（制限時間の85%以内）",
    hint: "エンジンを3基以上並べ、燃料タンクで燃焼を支えよう",
    check: (sum, stage) => ({
      ok: sum.reachTime > 0 && sum.reachTime <= stage.timeoutSec * 0.85,
      detail: sum.reachTime > 0 ? `到達${sum.reachTime.toFixed(0)}秒/${Math.round(stage.timeoutSec * 0.85)}秒` : "未到達",
    }),
  },
  tank: {
    partId: "tank", count: 3, difficulty: 1,
    courses: LONG_COURSES,
    label: () => "燃料タンク3個以上で推力を16秒以上続けて到達",
    hint: "タンクを増やすほどエンジンが長く燃える。軽い機体で長く推そう",
    check: (sum) => ({
      ok: sum.thrustDuration >= 16,
      detail: `推力継続${sum.thrustDuration.toFixed(0)}秒/16秒`,
    }),
  },
  wing: {
    partId: "wing", count: 2, difficulty: 1,
    courses: null, excludeCourses: ["neptune", "saturn", "asteroid"],
    label: () => "翼2枚以上で横ずれ900m以内に収めて到達",
    hint: "翼を左右対称に付け、推力を重心の真下にそろえよう",
    check: (sum) => ({
      ok: sum.maxLateral <= 900,
      detail: `最大横ずれ${Math.round(sum.maxLateral)}m/900m`,
    }),
  },
  booster: {
    partId: "booster", count: 2, difficulty: 1,
    courses: null, excludeCourses: ["earthreturn"],
    label: () => "ブースター2基以上で発射5秒後に最高速度の20%以上へ加速",
    hint: "ブースターの初速で一気に加速。軽い機体ほど効く",
    check: (sum, stage) => ({
      ok: sum.speedAt5 >= stage.speedCap * 0.2,
      detail: `5秒後速度${Math.max(0, Math.round(sum.speedAt5))}m/s/${Math.round(stage.speedCap * 0.2)}m/s`,
    }),
  },
  fan: {
    partId: "fan", count: 2, difficulty: 2,
    courses: null,
    label: () => "扇風機2台以上を10秒以上回し続けて到達",
    hint: "扇風機は弱いけど長く回る。ちぎれないよう本体側に付けよう",
    check: (sum) => ({
      ok: sum.fanBurnTime >= 10,
      detail: `扇風機稼働${sum.fanBurnTime.toFixed(0)}秒/10秒`,
    }),
  },
  bolt: {
    partId: "bolt", count: 3, difficulty: 2,
    courses: null,
    label: () => "ボルト3個以上で脱落1回以下で到達",
    hint: "接続部にボルトを置いて、ちぎれやすい場所を固めよう",
    check: (sum) => ({
      ok: sum.detachments <= 1,
      detail: `脱落${sum.detachments}回`,
    }),
  },
  nose: {
    partId: "nose", count: 2, difficulty: 2,
    courses: ["moon", "mars", "mercury", "hanabi", "comet", "venus"],
    label: () => "ノーズ2個以上で到達速度を最高速度の65%以上に",
    hint: "ノーズで空気抵抗を減らし、速いまま突っ込もう",
    check: (sum, stage) => ({
      ok: sum.mainReached && sum.reachSpeed >= stage.speedCap * 0.65,
      detail: `到達速度${Math.round(sum.reachSpeed)}m/s/${Math.round(stage.speedCap * 0.65)}m/s`,
    }),
  },
  propeller: {
    partId: "propeller", count: 2, difficulty: 2,
    courses: ["saturn", "asteroid", "neptune", "jupiter", "uranus", "comet", "hanabi", "venus", "pluto", "titan"],
    label: () => "横向きプロペラで横移動1,200m以上して到達",
    hint: "プロペラを横向きに付けて、横へ寄せながら登ろう",
    check: (sum) => {
      const sideways = sum.design.some(
        (p) => p.partId === "propeller" && (p.dir === 1 || p.dir === 3),
      );
      return {
        ok: sideways && sum.maxLateral >= 1200,
        detail: sideways ? `横移動${Math.round(sum.maxLateral)}m/1,200m` : "横向きプロペラがない",
      };
    },
  },
  balloon: {
    partId: "balloon", count: 3, difficulty: 1,
    courses: null,
    label: () => "風船3個以上の浮力で5秒以上持ち上げて到達",
    hint: "風船は高い所で割れる。序盤の浮力で稼ごう",
    check: (sum) => ({
      ok: sum.balloonLiftTime >= 5,
      detail: `風船の浮力${sum.balloonLiftTime.toFixed(0)}秒/5秒`,
    }),
  },
  body: {
    partId: "body", count: 3, difficulty: 1,
    courses: null,
    label: () => "本体3個以上を骨組みに、12パーツ以上・脱落2回以下で到達",
    hint: "本体の筒で大きな骨組みを作り、がっちり組もう",
    check: (sum) => ({
      ok: sum.design.length >= 12 && sum.detachments <= 2,
      detail: `${sum.design.length}パーツ・脱落${sum.detachments}回`,
    }),
  },
  cat: {
    partId: "cat", count: 1, difficulty: 1,
    courses: null, excludeCourses: ["jupiter", "uranus"],
    label: () => "ねこを乗せ、回転1.2回以下でねこ無事に到達",
    hint: "ねこを本体の中心に乗せ、穏やかに飛ばそう",
    check: (sum, stage) => {
      const safe = stage.id === "earthreturn" ? sum.catAtReturn : sum.catAtReach;
      return {
        ok: safe && sum.rotations <= 1.2,
        detail: `${safe ? "ねこ無事" : "ねこが離れた"}・回転${sum.rotations.toFixed(1)}回`,
      };
    },
  },
  gyro: {
    partId: "gyro", count: 1, difficulty: 2,
    courses: null, excludeCourses: ["jupiter", "uranus"],
    label: () => "ジャイロで回転0.5回以下・最大の傾き60度以内で到達",
    hint: "ジャイロは回転と傾きを抑える。暴れる設計ほど効く",
    check: (sum) => ({
      ok: sum.rotations <= 0.5 && sum.maxTiltDeg <= 60,
      detail: `回転${sum.rotations.toFixed(2)}回・最大傾き${Math.round(sum.maxTiltDeg)}度/60度`,
    }),
  },
  spring: {
    partId: "spring", count: 2, difficulty: 2,
    courses: null,
    label: () => "バネ2個以上の接続を1.4倍以上伸ばして到達",
    hint: "バネで重いパーツをぶら下げると、推力でぐにゃっと伸びる",
    check: (sum) => ({
      ok: sum.springStretchMax >= 1.4,
      detail: `バネ最大伸び${sum.springStretchMax.toFixed(1)}倍/1.4倍`,
    }),
  },
  duck: {
    partId: "duck", count: 2, difficulty: 1,
    courses: null,
    label: () => "アヒル2羽以上を無事に届ける",
    hint: "アヒルは荷物。ちぎれない場所に乗せて運ぼう",
    check: intact("duck"),
  },
  dynamite: {
    partId: "dynamite", count: 1, difficulty: 2,
    courses: null, excludeCourses: NO_EXPLOSION_MISSIONS,
    label: () => "ダイナマイトを爆発させてから到達",
    hint: "ダイナマイトは上段ほど導火線が長い。爆発で吹っ飛びつつ登ろう",
    check: (sum) => ({
      ok: (sum.explosionKinds.dynamite ?? 0) >= 1,
      detail: `ダイナマイト爆発${sum.explosionKinds.dynamite ?? 0}回`,
    }),
  },
  firework: {
    partId: "firework", count: 2, difficulty: 2,
    courses: null, excludeCourses: NO_EXPLOSION_MISSIONS,
    label: () => "花火2発以上を弾けさせて到達",
    hint: "花火は燃えて遅れてドカン。段を分けて置くと弾ける高さがずれる",
    check: (sum) => ({
      ok: (sum.explosionKinds.firework ?? 0) >= 2,
      detail: `花火の爆発${sum.explosionKinds.firework ?? 0}回/2回`,
    }),
  },
  magnet: {
    partId: "magnet", count: 1, difficulty: 3,
    courses: ["asteroid"],
    label: () => "磁石で鉄の小惑星を2個以上回収して到達（ミッションは3個）",
    hint: "磁石があると回収範囲が広がる。横向き推力で寄せよう",
    check: (sum) => ({
      ok: sum.collectedCount >= 2,
      detail: `回収${sum.collectedCount}/2個`,
    }),
  },
  fridge: {
    partId: "fridge", count: 1, difficulty: 2,
    courses: null,
    label: (stage) => stage.id === "europa"
      ? "冷蔵庫で標本の熱を7.5未満に抑えて到達"
      : "重い冷蔵庫を脱落2回以下で無事に届ける",
    hint: "冷蔵庫は重い荷物。熱い帯では標本を冷やして守る",
    check: (sum, stage) => stage.id === "europa"
      ? { ok: sum.heat < 7.5, detail: `標本の熱${sum.heat.toFixed(1)}/7.5` }
      : {
          ok: sum.mainReached && sum.reachPartIds.includes("fridge") && sum.detachments <= 2,
          detail: `${sum.reachPartIds.includes("fridge") ? "冷蔵庫無事" : "冷蔵庫が離れた"}・脱落${sum.detachments}回`,
        },
  },
  melon: {
    partId: "melon", count: 1, difficulty: 1,
    courses: null,
    label: () => "スイカを割らずに無事に届ける",
    hint: "スイカは強くぶつかると割れる。穏やかな場所に積もう",
    check: intact("melon"),
  },
  wheel: {
    partId: "wheel", count: 2, difficulty: 3,
    courses: null, excludeCourses: ["earthreturn", "titan", "moon", "mars", "mercury"],
    label: () => "車輪2個以上で10m以上滑走してから離陸して到達",
    hint: "車輪を最下段に付け、横向きの扇風機やプロペラで滑走しながら離陸しよう。重い機体ほど長く転がる",
    check: (sum) => ({
      ok: sum.wheelRollM >= 10,
      detail: `滑走${Math.round(sum.wheelRollM)}m/10m`,
    }),
  },
  parachute: {
    partId: "parachute", count: 1, difficulty: 3,
    courses: ["earthreturn", "titan", "venus"],
    label: () => "パラシュートを3秒以上開いて到達",
    hint: "パラシュートは落下時に開く。帰還やホバリングで速度を落とそう",
    check: (sum) => ({
      ok: sum.parachuteOpenTime >= 3,
      detail: `パラシュート開傘${sum.parachuteOpenTime.toFixed(0)}秒/3秒`,
    }),
  },
  rubber: {
    partId: "rubber", count: 2, difficulty: 3,
    courses: null,
    label: () => "ゴムひも2本以上を1.6倍以上伸ばして引き戻し、到達",
    hint: "ゴムひもで重いパーツや風船をぶら下げると、伸びて引き戻す",
    check: (sum) => ({
      ok: sum.rubberStretchMax >= 1.6,
      detail: `ゴムひも最大伸び${sum.rubberStretchMax.toFixed(1)}倍/1.6倍`,
    }),
  },
  mainspring: {
    partId: "mainspring", count: 1, difficulty: 3,
    courses: null, excludeCourses: ["mars"],
    label: () => "ぜんまいの解放で0.2回転以上回ってから到達",
    hint: "ぜんまいは発射数秒後にほどけて機体を回す。上段ほど遅く解放",
    check: (sum) => ({
      ok: sum.mainspringReleased >= 1 && sum.mainspringSpin >= 0.2,
      detail: `ぜんまい回転${sum.mainspringSpin.toFixed(2)}回/0.2回`,
    }),
  },
  umbrella: {
    partId: "umbrella", count: 1, difficulty: 3,
    courses: ["earthreturn", "titan", "venus"],
    label: () => "傘で横へ500m以上滑空して到達",
    hint: "傘は下降時に開いて横へ滑る。向きで滑る方向を決めよう",
    check: (sum) => ({
      ok: sum.umbrellaGlideM >= 500,
      detail: `傘の滑空${Math.round(sum.umbrellaGlideM)}m/500m`,
    }),
  },
  weight: {
    partId: "weight", count: 1, difficulty: 2,
    courses: null, excludeCourses: ["jupiter", "uranus"],
    label: () => "おもりを下段に付け、回転0.25回以下でまっすぐ到達",
    hint: "おもりは下段に付けるほど重心が下がって安定する",
    check: (sum) => {
      const low = sum.design.some((p) => p.partId === "weight" && p.y >= 5);
      return {
        ok: low && sum.rotations <= 0.25 && sum.reachTiltDeg <= 35,
        detail: `${low ? "おもり下段" : "おもりが上段"}・回転${sum.rotations.toFixed(2)}回`,
      };
    },
  },
};

export const HERO_PART_IDS = PARTS.map((p) => p.id).filter((id) => HERO_TEMPLATES[id]);

function heroCourses(t: HeroTemplate, unlocked: StageDef[]): StageDef[] {
  return unlocked.filter((st) =>
    (t.courses === null || t.courses.includes(st.id))
    && !(t.excludeCourses ?? []).includes(st.id));
}

// ---------------------------------------------------------- conditions

export type ConditionKind =
  | "hero" | "banPart" | "budgetCap" | "partsCap" | "noExplosion"
  | "spinMin" | "spinMax" | "lateralMin" | "lateralMax" | "fastReach"
  | "gentleReach" | "catSafe" | "detachMax" | "explosionMin" | "tiltMax";

export interface MuchaburiCondition {
  kind: ConditionKind;
  label: string;
  /** banPart: partId; numeric kinds: value. */
  partId?: string;
  value?: number;
}

export interface MuchaburiChallenge {
  id: string;
  stageId: string;
  heroPartId: string;
  conditions: MuchaburiCondition[]; // [hero, constraint, flight]
  rarity: "N" | "R" | "SR" | "UR";
  multiplier: number;
  createdAt: string;
}

export function challengeSignature(c: MuchaburiChallenge): string {
  return [c.heroPartId, c.stageId, c.conditions[1]?.kind ?? "", c.conditions[2]?.kind ?? ""].join("|");
}

export interface ConditionResult {
  label: string;
  ok: boolean;
  detail: string;
}

export function evaluateCondition(
  cond: MuchaburiCondition,
  challenge: MuchaburiChallenge,
  sum: FlightSummary,
): ConditionResult {
  const stage = stageById(challenge.stageId);
  const done = (ok: boolean, detail: string): ConditionResult => ({ label: cond.label, ok, detail });
  switch (cond.kind) {
    case "hero": {
      const t = HERO_TEMPLATES[challenge.heroPartId];
      if (!t) return done(false, "主役不明");
      const count = sum.counts[challenge.heroPartId] ?? 0;
      if (count < t.count) {
        const name = PART_BY_ID.get(challenge.heroPartId)?.name ?? challenge.heroPartId;
        return done(false, `${name}が${count}/${t.count}個`);
      }
      const r = t.check(sum, stage);
      return done(r.ok, r.detail);
    }
    case "banPart": {
      const n = cond.partId ? (sum.counts[cond.partId] ?? 0) : 0;
      return done(n === 0, n === 0 ? "使ってない" : `${n}個使ってる`);
    }
    case "budgetCap":
      return done(sum.cost <= (cond.value ?? 0), `${sum.cost}円/${cond.value}円`);
    case "partsCap":
      return done(sum.design.length <= (cond.value ?? 0), `パーツ${sum.design.length}個/上限${cond.value}個`);
    case "noExplosion":
      return done(sum.explosions === 0, `爆発${sum.explosions}回`);
    case "spinMin":
      return done(sum.rotations >= (cond.value ?? 0), `回転${sum.rotations.toFixed(1)}回/${cond.value}回`);
    case "spinMax":
      return done(sum.rotations <= (cond.value ?? 0), `回転${sum.rotations.toFixed(2)}回/${cond.value}回`);
    case "lateralMin":
      return done(sum.maxLateral >= (cond.value ?? 0), `横移動${Math.round(sum.maxLateral)}m/${cond.value}m`);
    case "lateralMax":
      return done(sum.maxLateral <= (cond.value ?? 0), `横ずれ${Math.round(sum.maxLateral)}m/${cond.value}m`);
    case "fastReach": {
      const limit = stage.timeoutSec * (cond.value ?? 0.6);
      return done(sum.reachTime > 0 && sum.reachTime <= limit,
        sum.reachTime > 0 ? `到達${sum.reachTime.toFixed(0)}秒/${Math.round(limit)}秒` : "未到達");
    }
    case "gentleReach": {
      const limit = stage.speedCap * (cond.value ?? 0.65);
      return done(sum.mainReached && sum.reachSpeed <= limit,
        `到達速度${Math.round(sum.reachSpeed)}m/s/${Math.round(limit)}m/s`);
    }
    case "catSafe": {
      const safe = stage.id === "earthreturn" ? sum.catAtReturn : sum.catAtReach;
      return done(safe, safe ? "ねこ無事" : "ねこが離れた/乗ってない");
    }
    case "detachMax":
      return done(sum.detachments <= (cond.value ?? 0), `脱落${sum.detachments}回/${cond.value}回`);
    case "explosionMin":
      return done(sum.explosions >= (cond.value ?? 1), `爆発${sum.explosions}回/${cond.value}回`);
    case "tiltMax":
      return done(sum.mainReached && sum.reachTiltDeg <= (cond.value ?? 30),
        `到達傾き${Math.round(sum.reachTiltDeg)}度/${cond.value}度`);
  }
}

export function evaluateChallenge(
  challenge: MuchaburiChallenge,
  sum: FlightSummary,
): { results: ConditionResult[]; cleared: boolean } {
  const results = challenge.conditions.map((c) => evaluateCondition(c, challenge, sum));
  return {
    results,
    cleared: sum.stageId === challenge.stageId && sum.missionClear && results.every((r) => r.ok),
  };
}

/** Design-side pre-checks shown while building (hero count, ban, caps). */
export function designConditionStatus(
  challenge: MuchaburiChallenge,
  design: PlacedPart[],
): { label: string; ok: boolean | null; detail: string }[] {
  const counts: Record<string, number> = {};
  for (const p of design) counts[p.partId] = (counts[p.partId] ?? 0) + 1;
  return challenge.conditions.map((cond) => {
    switch (cond.kind) {
      case "hero": {
        const t = HERO_TEMPLATES[challenge.heroPartId];
        const n = counts[challenge.heroPartId] ?? 0;
        const name = PART_BY_ID.get(challenge.heroPartId)?.name ?? challenge.heroPartId;
        return { label: cond.label, ok: t ? n >= t.count : false, detail: `${name} ${n}/${t?.count ?? 0}個` };
      }
      case "banPart": {
        const n = cond.partId ? (counts[cond.partId] ?? 0) : 0;
        return { label: cond.label, ok: n === 0, detail: n === 0 ? "OK" : `${n}個使用中` };
      }
      case "budgetCap": {
        const cost = designCost(design);
        return { label: cond.label, ok: cost <= (cond.value ?? 0), detail: `${cost}/${cond.value}円` };
      }
      case "partsCap":
        return { label: cond.label, ok: design.length <= (cond.value ?? 0), detail: `現在${design.length}個/上限${cond.value}個` };
      default:
        return { label: cond.label, ok: null, detail: "飛行で判定" };
    }
  });
}

// ---------------------------------------------------------- generation

/** Parts that must never be banned on a course (mission would break). */
const ESSENTIAL: Record<string, string[]> = {
  pluto: ["cat"],
  earthreturn: ["cat", "parachute"],
  hanabi: ["firework"],
};
/** Banning these would make any rocket impossible. */
const NEVER_BAN = new Set(["engine", "tank"]);

type Rng = () => number;
const pick = <T,>(rng: Rng, arr: readonly T[]): T => arr[Math.floor(rng() * arr.length)]!;

function constraintCondition(
  rng: Rng, stage: StageDef, hero: HeroTemplate,
): { cond: MuchaburiCondition; severity: number } {
  const options: { kind: ConditionKind; severity: number; make: () => MuchaburiCondition }[] = [];
  const heroCost = (PART_BY_ID.get(hero.partId)?.cost ?? 0) * hero.count;
  // Ban a part (never the hero, never mission-essential, never engine/tank).
  const bannable = PARTS.filter((p) =>
    p.id !== hero.partId && !NEVER_BAN.has(p.id)
    && !(ESSENTIAL[stage.id] ?? []).includes(p.id)
    && !(hero.partId === "umbrella" && p.id === "parachute" && stage.id === "earthreturn"));
  if (bannable.length > 0) {
    const thrustParts = new Set(["booster", "fan", "propeller", "firework"]);
    options.push({
      kind: "banPart", severity: 1,
      make: () => {
        const part = pick(rng, bannable);
        return { kind: "banPart", partId: part.id, label: `${part.emoji}${part.name}禁止` };
      },
    });
    // Banning a thrust part is a harder severity-2 variant.
    const thrustBannable = bannable.filter((p) => thrustParts.has(p.id) && p.id !== hero.partId);
    if (thrustBannable.length > 0) {
      options.push({
        kind: "banPart", severity: 2,
        make: () => {
          const part = pick(rng, thrustBannable);
          return { kind: "banPart", partId: part.id, label: `${part.emoji}${part.name}禁止` };
        },
      });
    }
  }
  // Budget cap: must still afford the hero parts plus a viable rocket.
  for (const [ratio, severity] of [[0.85, 1], [0.78, 2], [0.7, 3]] as const) {
    const cap = Math.floor(stage.budget * ratio);
    if (cap >= heroCost + 55 && cap >= stage.budget * 0.55 && cap < stage.budget) {
      options.push({
        kind: "budgetCap", severity,
        make: () => ({ kind: "budgetCap", value: cap, label: `予算${cap}円以内（通常${stage.budget}円）` }),
      });
    }
  }
  // Parts cap: must leave room for hero + a real frame.
  for (const [div, severity] of [[20, 1], [25, 2], [31, 3]] as const) {
    const cap = Math.max(10, Math.round(stage.budget / div) + 4);
    if (cap >= hero.count + 7 && cap >= (hero.partId === "body" ? 12 : 0)) {
      options.push({
        kind: "partsCap", severity,
        make: () => ({ kind: "partsCap", value: cap, label: `パーツ${cap}個以内` }),
      });
    }
  }
  if (!EXPLOSION_MISSIONS.includes(stage.id)
    && hero.partId !== "dynamite" && hero.partId !== "firework") {
    options.push({
      kind: "noExplosion", severity: NO_EXPLOSION_MISSIONS.includes(stage.id) ? 1 : 2,
      make: () => ({ kind: "noExplosion", label: "爆発0回" }),
    });
  }
  const chosen = pick(rng, options);
  return { cond: chosen.make(), severity: chosen.severity };
}

function flightCondition(
  rng: Rng, stage: StageDef, hero: HeroTemplate, constraint: MuchaburiCondition,
): { cond: MuchaburiCondition; severity: number } {
  const options: { severity: number; make: () => MuchaburiCondition }[] = [];
  const bannedCat = constraint.kind === "banPart" && constraint.partId === "cat";
  const add = (severity: number, cond: MuchaburiCondition) =>
    options.push({ severity, make: () => cond });

  if (!["mars", "pluto"].includes(stage.id) && !["weight", "gyro"].includes(hero.partId)) {
    add(1, { kind: "spinMin", value: 0.5, label: "0.5回転以上して到達" });
    if (stage.id !== "moon") add(2, { kind: "spinMin", value: 1, label: "1回転以上して到達" });
    if (!["moon", "earthreturn", "titan", "venus"].includes(stage.id)) {
      add(3, { kind: "spinMin", value: 2, label: "2回転以上して到達" });
    }
  }
  if (!["jupiter", "uranus", "earthreturn"].includes(stage.id) && hero.partId !== "mainspring") {
    add(2, { kind: "spinMax", value: 0.5, label: "回転0.5回以下で到達" });
    {
      add(3, { kind: "spinMax", value: 0.2, label: "回転0.2回以下で到達" });
    }
  }
  if (!["mars", "asteroid", "earthreturn"].includes(stage.id) && hero.partId !== "wing") {
    add(1, { kind: "lateralMin", value: 1500, label: "横移動1,500m以上して到達" });
    add(2, { kind: "lateralMin", value: 3000, label: "横移動3,000m以上して到達" });
    if (stage.targetAlt >= 20000) add(3, { kind: "lateralMin", value: 6000, label: "横移動6,000m以上して到達" });
  }
  if (!["neptune", "saturn", "asteroid"].includes(stage.id) && hero.partId !== "propeller") {
    add(2, { kind: "lateralMax", value: 1500, label: "横ずれ1,500m以内で到達" });
    if (stage.id !== "mars") add(3, { kind: "lateralMax", value: 800, label: "横ずれ800m以内で到達" });
  }
  if (!["venus", "titan", "earthreturn"].includes(stage.id) && hero.partId !== "wheel") {
    add(2, { kind: "fastReach", value: 0.6, label: "制限時間の60%以内に到達" });
    if (stage.id !== "mercury") add(3, { kind: "fastReach", value: 0.5, label: "制限時間の50%以内に到達" });
  }
  if (!["mercury", "earthreturn"].includes(stage.id) && hero.partId !== "nose") {
    add(2, { kind: "gentleReach", value: 0.65, label: "穏やかな速度（最高速度の65%以下）で到達" });
  }
  if (!bannedCat && hero.partId !== "cat") {
    add(1, { kind: "catSafe", label: "ねこを乗せて無事に到達" });
  }
  add(2, { kind: "detachMax", value: 1, label: "脱落1回以下で到達" });
  if (!EXPLOSION_MISSIONS.includes(stage.id) && hero.partId !== "bolt") {
    add(3, { kind: "detachMax", value: 0, label: "脱落0回で到達" });
  }
  if (!NO_EXPLOSION_MISSIONS.includes(stage.id)
    && !["dynamite", "firework"].includes(hero.partId)
    && constraint.kind !== "noExplosion") {
    add(1, { kind: "explosionMin", value: 1, label: "爆発1回以上して到達" });
    add(2, { kind: "explosionMin", value: 2, label: "爆発2回以上して到達" });
  }
  if (!["jupiter", "uranus", "earthreturn"].includes(stage.id) && hero.partId !== "mainspring") {
    add(2, { kind: "tiltMax", value: 30, label: "到達時の傾き30度以内" });
  }
  const chosen = pick(rng, options);
  return { cond: chosen.make(), severity: chosen.severity };
}

/**
 * Draw one challenge. Hero selection prioritises unstamped parts (all
 * unstamped heroes whose template has an unlocked course come first);
 * once every part is stamped the draw is uniform. Returns null only if
 * no hero template is playable on the unlocked courses.
 */
export function drawChallenge(
  unlocked: StageDef[],
  stamps: readonly string[],
  rng: Rng = Math.random,
): MuchaburiChallenge | null {
  const playable = HERO_PART_IDS
    .map((id) => HERO_TEMPLATES[id]!)
    .filter((t) => heroCourses(t, unlocked).length > 0);
  if (playable.length === 0) return null;
  const unstamped = playable.filter((t) => !stamps.includes(t.partId));
  const hero = pick(rng, unstamped.length > 0 ? unstamped : playable);
  const stage = pick(rng, heroCourses(hero, unlocked));
  const part = PART_BY_ID.get(hero.partId)!;
  const heroCond: MuchaburiCondition = {
    kind: "hero",
    partId: hero.partId,
    label: `${part.emoji}${part.name}が主役：${hero.label(stage)}`,
  };
  const constraint = constraintCondition(rng, stage, hero);
  const flight = flightCondition(rng, stage, hero, constraint.cond);
  const difficulty = hero.difficulty + constraint.severity + flight.severity;
  const rarity = difficulty >= 8 ? "UR" : difficulty >= 7 ? "SR" : difficulty >= 5 ? "R" : "N";
  const multiplier = rarity === "UR" ? 3 : rarity === "SR" ? 2 : rarity === "R" ? 1.5 : 1.2;
  return {
    id: `${Date.now().toString(36)}-${Math.floor(rng() * 1e9).toString(36)}`,
    stageId: stage.id,
    heroPartId: hero.partId,
    conditions: [heroCond, constraint.cond, flight.cond],
    rarity,
    multiplier,
    createdAt: new Date().toISOString(),
  };
}
