// 自作ロケット月到達ゲーム — parts catalogue + a small ragdoll physics engine.
//
// Design rules from the player:
//  - Bugs are welcome, but only rocket-side accidents (parts twisting, tearing
//    off, engines running away). Nature never changes: gravity always points
//    down with the same strength, time never slows, no magic wind.
//  - Flight is fully automatic. You build, launch, and watch.

import { PILOT_LINES, PILOT_MOODS, STAGE_LINES, PART_LINES, FINAL_LINES } from "./pilot";

export const COLS = 7;
export const ROWS = 9;
const GRAVITY = 9.8; // always down, always this. No exceptions, ever.

// ------------------------------------------------------------------ stages
// Conquest tour: Moon -> Mars -> Venus -> Mercury -> Jupiter -> Saturn ->
// Uranus -> Neptune -> Pluto. Each stage raises the target distance and
// the build budget; the speed cap, flight-time limit and fuel performance
// scale with it so a well-built rocket can just reach, while a sloppy one
// falls well short (tuned by headless simulation of preset / template /
// random designs at each budget). Gravity itself never changes.
export interface StageDef {
  id: string;
  name: string;
  emoji: string;
  targetAlt: number; // metres to the destination
  budget: number; // yen
  speedCap: number; // m/s, stability cap that grows with the stage
  timeoutSec: number; // simulated flight seconds before wrap-up
  pace: number; // simulated seconds per real second while watching
  fuelMul: number; // engine/booster burn-time multiplier ("better fuel")
  planet: string; // main colour of the destination body in the sky
  planetDark: string; // shading / band colour
  ring: boolean; // Saturn-style ring
  bands: boolean; // Jupiter-style stripes
  flavor: string; // one-line stage introduction
  mission: MissionDef;
  group: "planet" | "extra"; // planet tour, or the post-Pluto extra courses
  shortName: string; // label for the compact stage strip
}

export interface MissionDef {
  title: string; // mission name, e.g. 月見団子配達
  story: string; // why we are going there
  condition: string; // the clear condition in plain words
  hint: string; // design hint for meeting it
}

export const STAGES: StageDef[] = [
  { id: "moon", name: "月", emoji: "🌕", targetAlt: 6000, budget: 140, speedCap: 245, timeoutSec: 42, pace: 1.35, fuelMul: 1.08, planet: "#f4ecd8", planetDark: "rgba(190,175,140,0.55)", ring: false, bands: false, flavor: "まずは月から出発", group: "planet", shortName: "月", mission: { title: "月見団子配達", story: "月のうさぎに月見団子を届ける。爆発や大回転で団子が崩れたら台無しだ。", condition: "爆発0回・本体の回転1.5回以下で到達", hint: "花火やダイナマイトを外し、左右対称で安定させよう" } },
  { id: "mars", name: "火星", emoji: "🔴", targetAlt: 9500, budget: 175, speedCap: 285, timeoutSec: 50, pace: 1.6, fuelMul: 1.1, planet: "#e07a4a", planetDark: "rgba(160,70,35,0.55)", ring: false, bands: false, flavor: "赤い星へ挑戦", group: "planet", shortName: "火星", mission: { title: "砂嵐の標本採集", story: "火星の砂嵐の標本を持ち帰る。横に大きく流されると標本瓶が砂で埋まってしまう。", condition: "横ずれ600m以内で到達", hint: "推力を重心の真下にそろえ、翼で姿勢を安定させよう" } },
  { id: "venus", name: "金星", emoji: "🟡", targetAlt: 14000, budget: 290, speedCap: 335, timeoutSec: 68, pace: 1.85, fuelMul: 1.92, planet: "#f2d492", planetDark: "rgba(205,160,80,0.5)", ring: false, bands: true, flavor: "明けの明星へ", group: "planet", shortName: "金星", mission: { title: "金色の雲の標本", story: "金星の分厚い雲の標本を採る。雲層を速く突っ切ると標本が採れない。", condition: "雲層（目標の35〜65%）をゆっくり3秒以上かけて通過して到達", hint: "風船や扇風機でゆっくり登る区間を作ろう。速すぎる機体は苦手だ" } },
  { id: "mercury", name: "水星", emoji: "⚪", targetAlt: 20500, budget: 255, speedCap: 430, timeoutSec: 64, pace: 2.1, fuelMul: 1.42, planet: "#c9c2b8", planetDark: "rgba(130,122,110,0.55)", ring: false, bands: false, flavor: "太陽に一番近い星", group: "planet", shortName: "水星", mission: { title: "灼熱の速達便", story: "太陽に焼かれる前に水星へ荷物を届ける。のんびりしていると荷物が焦げてしまう。", condition: "60秒以内に到達", hint: "ブースターで初速を上げ、軽くて速い機体にしよう" } },
  { id: "jupiter", name: "木星", emoji: "🟠", targetAlt: 24000, budget: 305, speedCap: 500, timeoutSec: 74, pace: 2.5, fuelMul: 1.65, planet: "#e8c39a", planetDark: "rgba(190,120,70,0.55)", ring: false, bands: true, flavor: "しましま巨大惑星", group: "planet", shortName: "木星", mission: { title: "大赤斑サーフィン", story: "木星の大赤斑の渦に乗って観測する。渦に乗るには回転しながら近づく必要がある。", condition: "回転しながら傾き35度以上で到達（渦に乗る）", hint: "横向きのエンジンや扇風機で回転を作りつつ登ろう" } },
  { id: "saturn", name: "土星", emoji: "🪐", targetAlt: 33000, budget: 380, speedCap: 590, timeoutSec: 86, pace: 2.85, fuelMul: 2, planet: "#ecd9a8", planetDark: "rgba(200,165,95,0.5)", ring: true, bands: true, flavor: "輪っかの星・本番", group: "planet", shortName: "土星", mission: { title: "輪のすき間くぐり", story: "土星の輪のすき間をくぐって向こう側を観測する。輪にぶつかると観測どころではない。", condition: "輪ゲート（目標の35%高度・右寄りの窓）を通過して到達", hint: "ゲートの窓に横位置を合わせよう。横向き推力の微調整が鍵だ" } },
  { id: "uranus", name: "天王星", emoji: "🔵", targetAlt: 40000, budget: 420, speedCap: 635, timeoutSec: 92, pace: 3.2, fuelMul: 2.1, planet: "#a8e0e4", planetDark: "rgba(90,165,180,0.5)", ring: true, bands: false, flavor: "青緑色の横倒し星", group: "planet", shortName: "天王星", mission: { title: "横倒し星への挨拶", story: "横倒しで回る天王星に、機体を横向きにして挨拶する。縦のままでは失礼にあたる。", condition: "到達時に機体が横向き（傾き45〜135度）", hint: "回転する設計で、到達の瞬間に横向きになるよう狙おう" } },
  { id: "neptune", name: "海王星", emoji: "🔷", targetAlt: 48000, budget: 490, speedCap: 710, timeoutSec: 100, pace: 3.6, fuelMul: 2.35, planet: "#5a7fe0", planetDark: "rgba(35,55,150,0.55)", ring: false, bands: true, flavor: "深い青の星", group: "planet", shortName: "海王星", mission: { title: "最速の風乗り", story: "海王星の最速の風に乗って観測する。風に乗るには大きく横へ流れる必要がある。", condition: "横移動8,000m以上・爆発0回で到達", hint: "横向きの推力で大きく流されながら登ろう" } },
  { id: "pluto", name: "冥王星", emoji: "🤎", targetAlt: 58000, budget: 570, speedCap: 800, timeoutSec: 110, pace: 4.0, fuelMul: 2.65, planet: "#d9b48f", planetDark: "rgba(160,110,70,0.55)", ring: false, bands: false, flavor: "最終目的地・ハートの星", group: "planet", shortName: "冥王星", mission: { title: "ハートへの手紙", story: "冥王星のハート模様に手紙を届ける。ねこと一緒に、壊さず、穏やかに届けたい。", condition: "ねこ搭乗・爆発0回・脱落2回以下・穏やかな速度で到達", hint: "ねこを乗せ、ボルトで固め、到達時は惰性でそっと近づこう" } },
];

// Extra courses （外伝）: unlocked after conquering Pluto's mission. Each is
// built around parts the planet tour's optimal designs rarely used —
// fireworks, dynamite, the fridge, balloons/fans, lateral thrust and the
// parachute — judged by how the flight behaves, never by part possession.
export const EXTRA_STAGES: StageDef[] = [
  { id: "hanabi", name: "月裏側", emoji: "🎆", targetAlt: 9000, budget: 270, speedCap: 330, timeoutSec: 78, pace: 1.9, fuelMul: 1.55, planet: "#f4ecd8", planetDark: "rgba(190,175,140,0.55)", ring: false, bands: false, flavor: "外伝・月の裏で花火大会", group: "extra", shortName: "花火大会", mission: { title: "月裏側花火大会", story: "月の裏側で花火大会を開く。低・中・高の3つの高度帯で花火を弾けさせて、夜空を三段に照らしたい。", condition: "花火を3つの高度帯（目標の12〜38%・38〜65%・65〜97%）で弾けさせて到達", hint: "花火は上段に置くほど遅く弾ける。段を分けて置き、点火タイミングをずらそう" } },
  { id: "asteroid", name: "小惑星帯", emoji: "🪨", targetAlt: 22000, budget: 360, speedCap: 500, timeoutSec: 92, pace: 2.6, fuelMul: 1.9, planet: "#b8a894", planetDark: "rgba(120,105,85,0.55)", ring: false, bands: false, flavor: "外伝・漂う鉄くずを回収", group: "extra", shortName: "鉄くず回収", mission: { title: "小惑星帯の鉄くず回収", story: "小惑星帯に漂う鉄の小惑星3個を回収してから進む。横にずれた場所に漂っているので、横移動の調整が要る。", condition: "鉄の小惑星3個すべてに近づいて回収してから到達", hint: "プロペラの横向き推力で寄せよう。磁石があると回収範囲が広がる" } },
  { id: "europa", name: "エウロパ", emoji: "❄️", targetAlt: 17000, budget: 430, speedCap: 540, timeoutSec: 98, pace: 2.9, fuelMul: 2.15, planet: "#dceef2", planetDark: "rgba(140,180,200,0.55)", ring: false, bands: false, flavor: "外伝・氷の海の標本を冷やして運ぶ", group: "extra", shortName: "エウロパ", mission: { title: "エウロパ氷の海", story: "エウロパの氷の標本を持ち帰る。途中の熱い帯で標本が溶けてしまう。冷蔵庫があれば熱から守れる。", condition: "熱い帯（目標の38〜62%）で標本を溶かさず、爆発0回・穏やかな速度で到達", hint: "冷蔵庫を積むと熱の蓄積がゆっくりになる。なければ熱い帯を速く抜けよう" } },
  { id: "titan", name: "タイタン", emoji: "🌫️", targetAlt: 15000, budget: 350, speedCap: 430, timeoutSec: 115, pace: 2.4, fuelMul: 2.2, planet: "#e8b96a", planetDark: "rgba(190,130,60,0.55)", ring: false, bands: true, flavor: "外伝・雲海でホバリング観測", group: "extra", shortName: "タイタン", mission: { title: "タイタン雲海ホバリング", story: "タイタンの雲海を観測する。観測帯でゆっくり漂う時間が要る。速く突っ切ると観測できない。", condition: "観測帯（目標の42〜62%）でゆっくり8秒以上とどまってから到達", hint: "風船と扇風機・プロペラで浮力を調整し、観測帯で速度を落とそう" } },
  { id: "comet", name: "彗星", emoji: "☄️", targetAlt: 16000, budget: 330, speedCap: 460, timeoutSec: 88, pace: 2.3, fuelMul: 1.85, planet: "#cfe8f7", planetDark: "rgba(120,170,210,0.55)", ring: false, bands: false, flavor: "外伝・氷の壁を壊して進む", group: "extra", shortName: "彗星の氷壁", mission: { title: "彗星の氷壁", story: "彗星の尾に氷の壁が立ちはだかる。爆発で壁を壊すか、大きく回り込んでから彗星に近づきたい。", condition: "氷の壁（目標の42%高度）を爆発で壊すか回り込んで通過し、到達", hint: "ダイナマイト・花火は上段ほど遅く爆発する。壁の手前で弾ける段に置こう" } },
  { id: "earthreturn", name: "地球帰還", emoji: "🌍", targetAlt: 9000, budget: 280, speedCap: 380, timeoutSec: 190, pace: 3.6, fuelMul: 1.7, planet: "#7ec8f7", planetDark: "rgba(60,130,190,0.55)", ring: false, bands: false, flavor: "外伝・高く上がって穏やかに帰る", group: "extra", shortName: "地球帰還", mission: { title: "地球帰還コース", story: "高く上がったあと、ねこと一緒に穏やかに帰ってくる。落ちる速度を抑えて帰還ゲートをくぐりたい。", condition: "9,000mまで上がり、落下速度を抑えて帰還ゲート（目標の68%高度）を穏やかに通過（ねこ搭乗）", hint: "パラシュートは落下時に開いて速度を落とす。2個あると安心だ" } },
];

export const ALL_STAGES: StageDef[] = [...STAGES, ...EXTRA_STAGES];

export function stageById(id: string): StageDef {
  return ALL_STAGES.find((st) => st.id === id) ?? STAGES[0]!;
}
export function stageIndex(id: string): number {
  const i = ALL_STAGES.findIndex((st) => st.id === id);
  return i < 0 ? 0 : i;
}

// ------------------------------------------------------------- missions
// Reaching the altitude is not enough: each destination has a mission
// born from why we are going there, judged by how the main body (the
// cluster carrying the cat, or the heaviest cluster) actually flew —
// spin, lateral drift, dwell time, arrival posture/speed, gate passage.
// A design that cleared Venus will not automatically satisfy later
// missions; each planet asks for a different kind of flight.
export const MISSION = {
  moonMaxRotations: 1.5,
  marsMaxLateral: 600, // metres of sideways drift allowed
  venusBandLo: 0.35, venusBandHi: 0.65, venusBandSlowSec: 3, venusSlowRatio: 0.95,
  mercuryMaxReachSec: 60,
  jupiterMinRotations: 0.08, jupiterMinTiltDeg: 35,
  gateAltRatio: 0.35, gateCenterX: 3800, gateHalfWidth: 1150,
  uranusTiltLo: 45, uranusTiltHi: 135,
  neptuneMinLateral: 8000,
  plutoMaxDetachments: 2, plutoMaxReachSpeedRatio: 0.75,
  // Extra courses
  hanabiBands: [[0.12, 0.38], [0.38, 0.65], [0.65, 0.97]] as readonly (readonly [number, number])[],
  asteroidPoints: [
    { altRatio: 0.3, x: -700 }, { altRatio: 0.55, x: 700 }, { altRatio: 0.8, x: -500 },
  ] as readonly { altRatio: number; x: number }[],
  asteroidRadius: 1600, asteroidMagnetRadius: 2400,
  europaHotLo: 0.38, europaHotHi: 0.62, europaHeatMax: 10,
  europaHeatRate: 2.2, europaFridgeRate: 0.5, europaMaxReachSpeedRatio: 0.72,
  titanBandLo: 0.42, titanBandHi: 0.62, titanHoverSec: 8, titanSlowRatio: 0.82,
  cometWallRatio: 0.42, cometWallHalfWidth: 7000,
  cometBreakLo: 0.15, cometBreakHi: 0.54, cometBreakHalfWidth: 8000,
  returnGateRatio: 0.68, returnMaxSpeed: 115,
} as const;

export interface MissionCheck {
  id: string;
  label: string;
  ok: boolean;
  /** True once the outcome can no longer change (violated or achieved). */
  settled: boolean;
  detail: string;
  /** Compact label + current value for the in-flight checklist chips,
   * sized to fit a half-width chip without truncation. */
  short: string;
}


/** Legacy aliases for the first stage. */
export const BUDGET = STAGES[0]!.budget;
export const MOON_ALT = STAGES[0]!.targetAlt;

export interface PlacedPart {
  partId: string;
  x: number; // 0..COLS-1
  y: number; // 0..ROWS-1, 0 is the top row
  dir: number; // thrust direction: 0 up, 1 right, 2 down, 3 left
}

export interface PartDef {
  id: string;
  name: string;
  emoji: string;
  cost: number;
  mass: number;
  color: string;
  desc: string;
  thrust: number;
  fuel: number; // seconds of burn
  directional: boolean;
  lift: number; // balloon buoyancy force
  drag: number;
  restitution: number;
}

function def(p: Partial<PartDef> & Pick<PartDef, "id" | "name" | "emoji" | "cost" | "mass" | "color" | "desc">): PartDef {
  return {
    thrust: 0,
    fuel: 0,
    directional: false,
    lift: 0,
    drag: 0.0018,
    restitution: 0.25,
    ...p,
  };
}

// Palette order = most-used first, fixed (not re-sorted per flight).
// Ranked by total pieces placed across the saved flight history
// (240 flights, Dec 2026): engine 1069, wing 1001, tank 971, booster 501,
// fan 496, bolt 370, nose 276, propeller 272, balloon 235, body 187,
// cat 146, gyro 133, spring 115, duck 107, dynamite 104, firework 70,
// magnet 63, fridge 57, melon 35, wheel 30, parachute 2. Engine and tank
// are pinned to the far left by request (tank edges out wing for 2nd).
export const PARTS: PartDef[] = [
  def({ id: "engine", name: "エンジン", emoji: "🚀", cost: 20, mass: 11, color: "#f2762e", desc: "⛽基本9.5秒分＋タンクで+4秒/個。主力の推力", thrust: 482, fuel: 9.5, directional: true, drag: 0.002 }),
  def({ id: "tank", name: "燃料タンク", emoji: "⛽", cost: 11, mass: 9, color: "#ffd23c", desc: "⛽エンジン全部+4秒・ブースター全部+2秒/個", drag: 0.0024 }),
  def({ id: "wing", name: "翼", emoji: "🪽", cost: 7, mass: 2, color: "#b8e6ff", desc: "姿勢を安定させる。横に付けると効く（燃料なし）", drag: 0.005 }),
  def({ id: "booster", name: "ブースター", emoji: "🧨", cost: 16, mass: 6, color: "#e63b2e", desc: "⛽基本3.6秒分＋タンクで+2秒/個。爆発的な推力、暴れやすい", thrust: 820, fuel: 3.6, directional: true, drag: 0.0022 }),
  def({ id: "fan", name: "扇風機", emoji: "🌀", cost: 8, mass: 3, color: "#7ec8f7", desc: "⛽基本20秒分（タンクでは伸びない）。弱く長く回る、ぐらぐら揺れる", thrust: 112, fuel: 20, directional: true, drag: 0.004 }),
  def({ id: "bolt", name: "ボルト", emoji: "🔩", cost: 3, mass: 1, color: "#9aa3ad", desc: "周りの接続が頑丈になる。ちぎれ防止（燃料なし）", drag: 0.001 }),
  def({ id: "nose", name: "ノーズ", emoji: "🔺", cost: 6, mass: 2, color: "#ffcf5c", desc: "先っぽ。空気抵抗が減ってまっすぐ飛びやすい（燃料なし）", drag: 0.0004 }),
  def({ id: "propeller", name: "プロペラ", emoji: "🚁", cost: 12, mass: 4, color: "#a8e0e4", desc: "⛽基本18秒分（タンクでは伸びない）。安定した推力、横向きで微調整", thrust: 190, fuel: 18, directional: true, drag: 0.003 }),
  def({ id: "balloon", name: "風船", emoji: "🎈", cost: 6, mass: 1, color: "#ff5c8a", desc: "燃料なしの浮力で持ち上げる。高い所で割れるかも", lift: 82, drag: 0.01, restitution: 0.5 }),
  def({ id: "body", name: "本体", emoji: "🛢️", cost: 4, mass: 6, color: "#e8e3d8", desc: "ただの筒。つなぎ役にちょうどいい（燃料なし）" }),
  def({ id: "cat", name: "ねこ", emoji: "🐱", cost: 12, mass: 3, color: "#ffe3b3", desc: "搭乗員。たまに変なボタンを押す。+300点（燃料なし）", drag: 0.0016, restitution: 0.45 }),
  def({ id: "gyro", name: "ジャイロ", emoji: "🧭", cost: 11, mass: 4, color: "#d9c7f7", desc: "燃料なしで回転を抑えて姿勢を安定させる", drag: 0.0016 }),
  def({ id: "spring", name: "バネ", emoji: "🪀", cost: 6, mass: 2, color: "#b7f0c2", desc: "接続がぐにゃぐにゃ伸びる。地面で大跳躍（燃料なし）", drag: 0.002, restitution: 0.85 }),
  def({ id: "duck", name: "アヒル", emoji: "🦆", cost: 4, mass: 1, color: "#ffe45c", desc: "よく跳ねる。ぶつかると鳴く（燃料なし）", drag: 0.003, restitution: 0.78 }),
  def({ id: "dynamite", name: "ダイナマイト", emoji: "💣", cost: 9, mass: 3, color: "#8a4b2a", desc: "燃料なし、導火線で大爆発。上段ほど導火線が長く遅い", drag: 0.0016 }),
  def({ id: "firework", name: "花火", emoji: "🎆", cost: 7, mass: 2, color: "#ff7bac", desc: "⛽基本2.2秒分。燃えて遅れてドカン、上段ほど遅く弾ける", thrust: 430, fuel: 2.2, directional: true, drag: 0.0012 }),
  def({ id: "magnet", name: "磁石", emoji: "🧲", cost: 10, mass: 5, color: "#f7a8a8", desc: "燃料なしで近くの鉄くずを引き寄せる。回収範囲が広がる", drag: 0.0018 }),
  def({ id: "fridge", name: "冷蔵庫", emoji: "🧊", cost: 9, mass: 18, color: "#cfe8ef", desc: "重い。熱い帯では標本を冷やして守る（燃料なし）", drag: 0.004, restitution: 0.08 }),
  def({ id: "melon", name: "スイカ", emoji: "🍉", cost: 5, mass: 8, color: "#3f9e4d", desc: "重くて、強くぶつかると割れる（燃料なし）", drag: 0.004, restitution: 0.15 }),
  def({ id: "wheel", name: "車輪", emoji: "🛞", cost: 7, mass: 3, color: "#5b5f6b", desc: "燃料なしで地面を転がって滑走・離陸。着地の衝撃も和らげる", thrust: 0, directional: true, drag: 0.002, restitution: 0.35 }),
  def({ id: "parachute", name: "パラシュート", emoji: "🪂", cost: 9, mass: 2, color: "#ffb3c9", desc: "燃料なし。落下時に開いて速度を落とす。帰還の味方", drag: 0.006, restitution: 0.2 }),
  // New parts (2026-12-27): each has a real flight effect and a
  // muchaburi hero condition that only that effect can satisfy.
  def({ id: "rubber", name: "ゴムひも", emoji: "🧵", cost: 5, mass: 1, color: "#ff9ecb", desc: "隣同士を伸び縮みでつなぐ。脱落しかけたパーツを引き戻す（燃料なし）", drag: 0.002, restitution: 0.6 }),
  def({ id: "mainspring", name: "ぜんまい", emoji: "⚙️", cost: 9, mass: 3, color: "#c9a86a", desc: "燃料なし、ぜんまいがほどけて機体を回す。向きで回転方向が変わる", directional: true, drag: 0.0018 }),
  def({ id: "umbrella", name: "傘", emoji: "☂️", cost: 8, mass: 2, color: "#7ec8f7", desc: "燃料なし。下降時に開いて横へ滑空する。向きで滑る方向が変わる", directional: true, drag: 0.005, restitution: 0.25 }),
  def({ id: "weight", name: "おもり", emoji: "🏋️", cost: 6, mass: 14, color: "#4a4f5c", desc: "重いバラスト。下段に付けると重心が下がり姿勢が安定する（燃料なし）", drag: 0.0012, restitution: 0.05 }),
];

export const PART_BY_ID = new Map(PARTS.map((p) => [p.id, p]));

export function designCost(design: PlacedPart[]): number {
  return design.reduce((sum, p) => sum + (PART_BY_ID.get(p.partId)?.cost ?? 0), 0);
}
export function designMass(design: PlacedPart[]): number {
  return design.reduce((sum, p) => sum + (PART_BY_ID.get(p.partId)?.mass ?? 0), 0);
}
export function designThrust(design: PlacedPart[]): number {
  return design.reduce((sum, p) => {
    const d = PART_BY_ID.get(p.partId);
    if (!d) return sum;
    const vertical = p.dir === 0 ? d.thrust : p.dir === 2 ? -d.thrust : 0;
    return sum + vertical + d.lift;
  }, 0);
}

export interface DesignBalance {
  /** Centre of mass in grid-cell coordinates (0..COLS-1, 0..ROWS-1). */
  comX: number;
  comY: number;
  /** Centre of upward force (engines pointing up + balloon lift), or null. */
  thrustX: number | null;
  thrustY: number | null;
  /** thrustX - comX in cells: positive means thrust sits right of the mass. */
  offset: number | null;
}

/** Rough balance guide for the build screen — a hint, not a prediction. */
export function designBalance(design: PlacedPart[]): DesignBalance {
  let mass = 0, mx = 0, my = 0;
  let force = 0, fx = 0, fy = 0;
  for (const p of design) {
    const d = PART_BY_ID.get(p.partId);
    if (!d) continue;
    mass += d.mass;
    mx += d.mass * p.x;
    my += d.mass * p.y;
    const up = (p.dir === 0 ? d.thrust : 0) + d.lift;
    if (up > 0) {
      force += up;
      fx += up * p.x;
      fy += up * p.y;
    }
  }
  const comX = mass > 0 ? mx / mass : (COLS - 1) / 2;
  const comY = mass > 0 ? my / mass : (ROWS - 1) / 2;
  const thrustX = force > 0 ? fx / force : null;
  return {
    comX,
    comY,
    thrustX,
    thrustY: force > 0 ? fy / force : null,
    offset: thrustX === null ? null : thrustX - comX,
  };
}

// ------------------------------------------------------------------ fuel
// Fuel is per-part burn time, NOT a shared pool: each thrust part carries
// its own seconds of burn (engine 9.5 / booster 3.6 / fan 20 / propeller
// 18 / firework 2.2, all x the stage's fuelMul) and burns 1 second per
// second while ignited (x4 during a leak fault, engine/booster only).
// Each tank adds +4s to every engine and +2s to every booster; fans,
// propellers and fireworks ignore tanks. When a part's fuel hits zero
// only that part stops thrusting (a firework then lights its fuse).
// Everything else (balloon, gyro, mainspring, dynamite, wheel, ...)
// uses no fuel. The helpers below only *report* that model for the
// fuel meter / build-screen readouts; they change no behaviour.

/** Tank bonus per tank, in burn seconds, for the parts tanks feed. */
export const TANK_BONUS: Record<string, number> = { engine: 4, booster: 2 };

/** Burn seconds one placed part gets on a stage with `tanks` tanks. */
export function partBurnSeconds(partId: string, tanks: number, stage: StageDef): number {
  const d = PART_BY_ID.get(partId);
  if (!d || d.fuel <= 0) return 0;
  return (d.fuel + (TANK_BONUS[partId] ?? 0) * tanks) * stage.fuelMul;
}

export interface DesignFuel {
  tanks: number;
  /** Parts that consume fuel (engine/booster/fan/propeller/firework). */
  consumers: number;
  /** Consumers tanks actually feed (engine/booster). */
  tankFed: number;
  /** Sum of every consumer's burn seconds: the design's total fuel. */
  totalSeconds: number;
  /** Longest single burn: estimated seconds until the last thrust stops. */
  longestBurn: number;
  /** Short build-screen warning, or null when the fuel setup is sane. */
  warning: string | null;
}

export function designFuel(design: PlacedPart[], stage: StageDef): DesignFuel {
  const tanks = design.filter((p) => p.partId === "tank").length;
  let consumers = 0;
  let tankFed = 0;
  let totalSeconds = 0;
  let longestBurn = 0;
  for (const p of design) {
    const burn = partBurnSeconds(p.partId, tanks, stage);
    if (burn <= 0) continue;
    consumers += 1;
    if (TANK_BONUS[p.partId]) tankFed += 1;
    totalSeconds += burn;
    longestBurn = Math.max(longestBurn, burn);
  }
  const warning = tanks > 0 && consumers === 0
    ? "⚠️タンクだけでは飛べない"
    : tanks > 0 && tankFed === 0
      ? "⚠️タンクが効くパーツなし"
      : tanks === 0 && tankFed > 0
        ? "⚠️タンクなし・短め燃焼"
        : null;
  return { tanks, consumers, tankFed, totalSeconds, longestBurn, warning };
}

export interface FlightFuel {
  /** Burn seconds still left across all surviving fuel parts. */
  remaining: number;
  /** Burn seconds the rocket launched with (fixed at launch). */
  total: number;
  /** remaining / total, 0 when the design carries no fuel at all. */
  ratio: number;
  /** Fuel parts still burning right now. */
  burning: number;
}

/** Live fuel state for the meter: detached parts keep burning (and
 * counting) until dry; a destroyed part's leftover fuel is lost. */
export function flightFuel(s: FlightState): FlightFuel {
  let remaining = 0;
  let total = 0;
  let burning = 0;
  for (const b of s.bodies) {
    if (b.maxFuel <= 0) continue;
    total += b.maxFuel;
    if (!b.gone) {
      remaining += Math.max(0, b.fuel);
      if (b.fuel > 0) burning += 1;
    }
  }
  return {
    remaining,
    total,
    ratio: total > 0 ? Math.max(0, Math.min(1, remaining / total)) : 0,
    burning,
  };
}

function pp(partId: string, x: number, y: number, dir = 0): PlacedPart {
  return { partId, x, y, dir };
}

// ---------------------------------------------------------------- presets
// Presets are fixed personalities, not per-stage variants: the same
// まとも号 / 暴走号 / 風船まみれ / 爆発号, reinforced as the stage budget
// grows. Each builder adds parts in priority order (core first, then
// fuel, engines and stability in character), so a later stage's version
// of the same preset costs more and carries more — always inside the
// 7x9 grid and the stage budget, and always freely editable afterwards.
// Headless simulation keeps them honest: a preset alone reaches
// roughly half the target distance and does not clear; spending the
// remaining budget on more fuel/engines/stability is what gets a
// well-improved design to the destination a few times in eight.

export interface PresetDef {
  id: string;
  name: string;
  desc: string;
}

export const PRESETS: PresetDef[] = [
  { id: "matomo", name: "まとも号", desc: "エンジン・燃料・翼のバランス型" },
  { id: "bousou", name: "暴走号", desc: "向きバラバラ・回転と事故で稼ぐ" },
  { id: "balloon", name: "風船まみれ", desc: "浮力と扇風機でふわふわ上昇" },
  { id: "bakugeki", name: "爆発号", desc: "花火を抱えて吹っ飛ぶ" },
];

interface PresetBuilder {
  design: PlacedPart[];
  add: (partId: string, x: number, y: number, dir?: number) => boolean;
  pair: (partId: string, x: number, y: number, dir?: number, mirrorDir?: boolean) => void;
}

function presetBuilder(budget: number): PresetBuilder {
  const design: PlacedPart[] = [];
  const occupied = new Set<string>();
  // Strictly nested scaling: steps are added in order and the first step
  // that does not fit stops the build. A larger spend therefore always
  // yields the smaller design plus more parts — never a different design
  // where a cheap later part filled in for an expensive skipped one.
  // That keeps each preset's character (and its reach) changing gradually
  // as the stage surcharge grows, instead of jumping around.
  let stopped = false;
  const add = (partId: string, x: number, y: number, dir = 0): boolean => {
    if (stopped) return false;
    const key = `${x},${y}`;
    if (occupied.has(key) || x < 0 || x >= COLS || y < 0 || y >= ROWS) {
      stopped = true;
      return false;
    }
    if (designCost([...design, pp(partId, x, y, dir)]) > budget) {
      stopped = true;
      return false;
    }
    design.push(pp(partId, x, y, dir));
    occupied.add(key);
    return true;
  };
  const pair = (partId: string, x: number, y: number, dir = 0, mirrorDir = false) => {
    // Add both sides or neither, so scaling never goes lopsided by budget.
    if (stopped) return;
    const cost = (PART_BY_ID.get(partId)?.cost ?? 0) * 2;
    if (designCost(design) + cost > budget) {
      stopped = true;
      return;
    }
    if (occupied.has(`${x},${y}`) || occupied.has(`${COLS - 1 - x},${y}`)) {
      stopped = true;
      return;
    }
    add(partId, x, y, dir);
    // Mirrored sideways thrust: left part points left, right part right.
    add(partId, COLS - 1 - x, y, mirrorDir ? (dir === 3 ? 1 : dir === 1 ? 3 : dir) : dir);
  };
  return { design, add, pair };
}

/** まとも号: compact symmetric core, then widen/lengthen with budget.
 * Ballast and balloons come before wings, and extra thrust arrives
 * together with extra mass, so each stage's surcharge adds a little of
 * everything instead of a sudden jump in stability or power. */
export function matomoDesign(budget: number): PlacedPart[] {
  const { design, add, pair } = presetBuilder(budget);
  add("nose", 3, 1);
  add("cat", 3, 2);
  add("tank", 3, 3);
  pair("engine", 2, 4);
  add("booster", 3, 4);
  pair("body", 2, 2);
  add("balloon", 3, 0);
  pair("balloon", 2, 0);
  pair("wing", 2, 5);
  add("tank", 3, 5);
  pair("tank", 2, 3);
  pair("bolt", 1, 2);
  pair("body", 1, 3);
  pair("balloon", 1, 0);
  add("booster", 3, 6);
  pair("wing", 1, 5);
  pair("bolt", 1, 1);
  pair("body", 2, 6);
  pair("tank", 1, 6);
  pair("bolt", 0, 1);
  pair("duck", 0, 0);
  pair("body", 0, 2);
  pair("melon", 0, 3);
  pair("engine", 2, 7);
  add("booster", 3, 7);
  pair("tank", 1, 8);
  pair("engine", 2, 8);
  add("booster", 3, 8);
  pair("wing", 0, 8);
  pair("tank", 0, 6);
  pair("engine", 1, 7);
  pair("melon", 0, 7);
  return design;
}

/** 暴走号: a flyable frame, but with fireworks, springs and a fan
 * swapped in for the sensible parts. It spins, sheds parts and scores
 * through accidents rather than altitude. Extra thrust arrives together
 * with extra mass, so thrust-to-weight stays in character instead of
 * collapsing (too heavy) or running away (too strong). */
export function bousouDesign(budget: number): PlacedPart[] {
  const { design, add, pair } = presetBuilder(budget);
  add("duck", 3, 1);
  add("body", 3, 2);
  add("tank", 3, 3);
  pair("engine", 2, 4);
  add("booster", 3, 4);
  pair("firework", 2, 3);
  add("fan", 3, 0);
  pair("body", 2, 2);
  add("tank", 3, 5);
  pair("wing", 2, 5);
  pair("bolt", 1, 4);
  // The centre booster arrives early (Venus), so Mercury's longer jump
  // is met with real thrust instead of filler; every later step is
  // braced against the frame, so no part ever flies off on its own
  // (a lone engine or balloon used to steal the altitude record).
  add("booster", 3, 6);
  pair("spring", 2, 6);
  pair("bolt", 1, 2);
  pair("bolt", 0, 2);
  pair("duck", 0, 1);
  pair("tank", 1, 3);
  pair("firework", 1, 1);
  pair("wing", 0, 0);
  pair("balloon", 1, 0);
  pair("balloon", 2, 0);
  pair("body", 0, 3);
  pair("engine", 1, 5);
  pair("wing", 1, 6);
  pair("spring", 1, 7);
  pair("balloon", 1, 8);
  add("booster", 3, 7);
  pair("dynamite", 0, 4);
  pair("engine", 0, 5);
  add("booster", 3, 8);
  return design;
}

/** 風船まみれ: balloons and fans, with real thrust underneath that grows
 * alongside the balloon count — balloons alone drag too much at later
 * stages' speeds, so fans, tanks and extra engines are interleaved
 * instead of piling on more balloons and dead weight. */
export function balloonDesign(budget: number): PlacedPart[] {
  const { design, add, pair } = presetBuilder(budget);
  add("balloon", 3, 0);
  add("body", 3, 1);
  add("cat", 3, 2);
  add("body", 3, 3);
  add("tank", 3, 4);
  add("booster", 3, 5);
  pair("balloon", 2, 0);
  pair("balloon", 2, 2);
  pair("engine", 2, 5);
  pair("bolt", 2, 1);
  pair("fan", 2, 3);
  pair("wing", 2, 6);
  pair("spring", 2, 7);
  pair("balloon", 1, 1);
  pair("balloon", 1, 0);
  pair("balloon", 1, 2);
  pair("wing", 1, 3);
  pair("tank", 2, 4);
  pair("fan", 1, 4);
  pair("body", 1, 5);
  pair("balloon", 0, 1);
  pair("fan", 0, 3);
  pair("melon", 0, 5);
  pair("engine", 1, 6);
  pair("wing", 0, 6);
  pair("balloon", 0, 0);
  pair("tank", 0, 4);
  add("fridge", 3, 6);
  add("duck", 3, 7);
  pair("fan", 0, 7);
  pair("duck", 0, 8);
  add("melon", 3, 8);
  pair("spring", 1, 8);
  pair("wing", 2, 8);
  return design;
}

/** 爆発号: a bolted, winged frame that flies on ordinary engines,
 * tanks and balloons, with fireworks strapped to its upper sides as
 * the show. The fireworks point outward and burst beside the frame,
 * so the explosions shed parts and spin the rocket for laughs instead
 * of acting as an efficient upward chain — dynamite under or inside
 * the frame either wrecked it early or shoved it most of the way to
 * the goal, which is exactly the bimodality this preset must avoid.
 * Thrust, fuel and ballast grow together stage by stage. */
export function bakugekiDesign(budget: number): PlacedPart[] {
  const { design, add, pair } = presetBuilder(budget);
  add("nose", 3, 1);
  add("cat", 3, 2);
  add("tank", 3, 3);
  pair("firework", 2, 3, 3, true);
  add("body", 3, 4);
  pair("wing", 2, 4);
  pair("engine", 2, 5);
  add("booster", 3, 5);
  add("bolt", 3, 6);
  pair("bolt", 1, 4);
  pair("melon", 2, 6);
  pair("tank", 1, 3);
  add("balloon", 3, 0);
  pair("balloon", 2, 0);
  pair("body", 1, 5);
  pair("melon", 0, 5);
  add("booster", 3, 7);
  pair("wing", 0, 4);
  pair("firework", 1, 2, 3, true);
  pair("duck", 0, 2);
  pair("bolt", 0, 3);
  pair("body", 2, 7);
  pair("tank", 1, 7);
  pair("engine", 1, 6);
  pair("body", 2, 8);
  add("booster", 3, 8);
  pair("wing", 1, 8);
  pair("tank", 0, 6);
  pair("melon", 0, 7);
  return design;
}

const PRESET_BUILDERS: Record<string, (budget: number) => PlacedPart[]> = {
  matomo: matomoDesign,
  bousou: bousouDesign,
  balloon: balloonDesign,
  bakugeki: bakugekiDesign,
};

/**
 * Yen a preset spends at each stage (Moon..Pluto). A preset is a design
 * sample: on its own it reaches roughly half the target distance, and
 * the unspent remainder of the stage budget is the player's room to
 * improve it into a clear. The spend still rises stage by stage, so
 * the same preset carries more fuel/engines/stability later on.
 */
const PRESET_SPEND: Record<string, number[]> = {
  matomo: [99, 125, 128, 200, 225, 250, 310, 345, 385, 120, 185, 205, 130, 170, 135],
  bousou: [105, 130, 132, 184, 215, 240, 295, 330, 370, 115, 180, 200, 160, 140, 130],
  balloon: [123, 139, 142, 220, 255, 285, 345, 385, 425, 125, 190, 210, 170, 175, 140],
  bakugeki: [126, 136, 138, 190, 225, 255, 315, 355, 405, 110, 185, 205, 165, 140, 135],
};

/**
 * Build a preset for a stage: same personality, reinforced (and priced)
 * a little more on later stages, always inside the grid and budget and
 * freely editable afterwards.
 */
export function presetDesign(presetId: string, stage: StageDef): PlacedPart[] {
  const build = PRESET_BUILDERS[presetId] ?? matomoDesign;
  const spend = PRESET_SPEND[presetId]?.[stageIndex(stage.id)] ?? stage.budget;
  return build(Math.min(spend, stage.budget));
}

const RANDOM_POOL: [string, number][] = [
  ["body", 5], ["engine", 4], ["booster", 3], ["fan", 3], ["firework", 3],
  ["balloon", 3], ["wing", 2], ["tank", 2], ["bolt", 2], ["fridge", 1],
  ["cat", 1], ["duck", 2], ["spring", 2], ["wheel", 2], ["dynamite", 2],
  ["melon", 2], ["nose", 1], ["parachute", 1], ["propeller", 2],
  ["gyro", 1], ["magnet", 1], ["rubber", 2], ["mainspring", 1],
  ["umbrella", 1], ["weight", 1],
];

/** おまかせ: a random connected-ish blob that spends most of the budget. */
export function randomDesign(budget: number = BUDGET): PlacedPart[] {
  const cells = new Map<string, PlacedPart>();
  const key = (x: number, y: number) => `${x},${y}`;
  const add = (partId: string, x: number, y: number, dir = 0) => {
    cells.set(key(x, y), pp(partId, x, y, dir));
  };
  add("engine", 3, 7);
  add("body", 3, 6);
  add("body", 3, 5);
  let guard = 0;
  while (designCost([...cells.values()]) < budget - 14 && guard++ < 400) {
    const placed = [...cells.values()];
    const anchor = placed[Math.floor(Math.random() * placed.length)];
    if (!anchor) break;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
    const d = dirs[Math.floor(Math.random() * dirs.length)] ?? [0, -1];
    const nx = anchor.x + d[0];
    const ny = anchor.y + d[1];
    if (nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS || cells.has(key(nx, ny))) continue;
    const totalWeight = RANDOM_POOL.reduce((sum, [, w]) => sum + w, 0);
    let roll = Math.random() * totalWeight;
    let chosen = "body";
    for (const [id, w] of RANDOM_POOL) {
      roll -= w;
      if (roll <= 0) { chosen = id; break; }
    }
    const partDef = PART_BY_ID.get(chosen);
    if (!partDef) continue;
    if (designCost(placed) + partDef.cost > budget) continue;
    const dir = partDef.directional && Math.random() < 0.3 ? Math.floor(Math.random() * 4) : 0;
    add(chosen, nx, ny, dir);
  }
  return [...cells.values()];
}

// ---------------------------------------------------------------- physics

export interface Body {
  id: number;
  def: PartDef;
  x: number; y: number; vx: number; vy: number;
  angle: number; angVel: number;
  mass: number; baseMass: number;
  dir: number;
  fuel: number; maxFuel: number;
  gone: boolean;
  grounded: boolean;
  thrusting: boolean;
  popAlt: number;
  fuse: number; // dynamite seconds left, -1 = unlit
  faultKind: string;
  faultUntil: number;
  shrink: number; // balloon lift multiplier
  seed: number;
  spinAccum: number;
  cellX: number; cellY: number;
  /** Firework delayed burst time (sim seconds), -1 = none pending. */
  explodeAt: number;
  parachuteOpen: boolean;
  umbrellaOpen: boolean;
  /** Mainspring release time (sim seconds), -1 = not a mainspring. */
  mainspringAt: number;
  mainspringDone: boolean;
}

interface Joint {
  a: number; b: number;
  rest: number;
  angleDiff: number;
  stiffness: number;
  breakStretch: number;
  broken: boolean;
  /** normal tape / bolted / springy / rubber cord (stretchy, pulls back). */
  kind: "normal" | "bolt" | "spring" | "rubber";
}

interface Particle {
  x: number; y: number; vx: number; vy: number;
  life: number; maxLife: number;
  size: number; color: string; gravity: number; shape: number; // 0 circle 1 rect 2 streak
  rot: number; vr: number;
  grow: number; // size growth per second (smoke billowing)
  drag: number; // velocity damping per second
  alphaMul: number;
}

interface Shockwave {
  x: number; y: number; r: number; vr: number;
  life: number; maxLife: number; color: string;
}

export interface FlightEvent {
  id: number;
  icon: string;
  text: string;
}

export type FlightPhase = "countdown" | "flying" | "done";

export interface FlightState {
  design: PlacedPart[];
  stage: StageDef;
  bodies: Body[];
  joints: Joint[];
  particles: Particle[];
  shockwaves: Shockwave[];
  events: FlightEvent[];
  sounds: string[];
  phase: FlightPhase;
  t: number;
  ignited: boolean;
  maxAlt: number;
  rotations: number;
  detachments: number;
  explosions: number;
  faults: number;
  reachedTarget: boolean;
  /** The main body itself reached the target altitude. */
  mainReached: boolean;
  /** Main body reached AND the stage mission condition was met. */
  missionClear: boolean;
  endReason: string;
  // Mission metrics, tracked on the main cluster (cat cluster / heaviest).
  mainAlt: number;
  mainX: number;
  /** Current centre of the main cluster (mainAlt is its highest point). */
  mainY: number;
  mainSpeed: number;
  mainVx: number;
  mainVy: number;
  mainTiltDeg: number;
  /** Signed body angle: straight up is 0, leaning right is positive. */
  mainAngleDeg: number;
  /** Signed angular velocity in deg/s: clockwise (right) is positive. */
  mainAngVelDeg: number;
  mainRotations: number;
  maxLateral: number;
  maxMainSpeed: number;
  maxDownSpeed: number;
  firstExplosionAt: number;
  radarTrail: { x: number; y: number }[];
  lastRadarTrailAt: number;
  bandSlowTime: number;
  inCloudBand: boolean;
  gatePassed: boolean | null;
  gateX: number | null;
  // Extra-course metrics
  explosionLog: { alt: number; x: number; kind: string }[];
  collected: boolean[];
  collectionRadius: number;
  heat: number;
  inHotBand: boolean;
  hoverTime: number;
  inHoverBand: boolean;
  wallBroken: boolean;
  wallCrossed: boolean | null;
  returnGatePassed: boolean | null;
  returnSpeed: number;
  catAtReturn: boolean;
  reachTime: number; // -1 until the main body reaches
  reachX: number;
  reachSpeed: number;
  reachTiltDeg: number;
  catAtReach: boolean;
  /** Part ids alive in the main cluster at the reach snapshot. */
  reachPartIds: string[];
  // Muchaburi hero-condition metrics (each part's unique effect, measured).
  /** Metres rolled on wheels while grounded before first liftoff. */
  wheelRollM: number;
  liftedOff: boolean;
  maxTiltDeg: number;
  speedAt5: number; // main speed 5s after ignition, -1 until then
  fanBurnTime: number;
  balloonLiftTime: number;
  parachuteOpenTime: number;
  umbrellaOpenTime: number;
  umbrellaGlideM: number;
  rubberStretchMax: number;
  springStretchMax: number;
  boltStretchMax: number;
  mainspringSpin: number; // rotations while a mainspring is unwinding
  mainspringReleased: number;
  duckBounces: number;
  springBounces: number;
  wheelImpactMax: number; // hardest ground impact a wheel absorbed
  prevMainY: number;
  prevMainAngle: number | null;
  mainAngleUnwrapped: number;
  missionAnnounced: Record<string, boolean>;
  usedPilotLines: string[];
  recentPilotLines: string[];
  shake: number;
  camX: number; camY: number; scale: number;
  /** Representative body of the cluster the camera is following (stickiness). */
  camSubjectId: number;
  viewW: number; viewH: number;
  dragMul: number;
  aeroStability: number;
  vibrationScale: number;
  hasCat: boolean;
  /** All-time best altitude before this flight (0 = none yet). */
  bestAlt: number;
  bestBroken: boolean;
  /** Pilot cat's current impression, shown in its own speech bubble. */
  pilotText: string;
  pilotMood: string;
  pilotSeq: number;
  pilotCooldownUntil: number;
  pilotCatAt: Record<string, number>;
  lastPilotText: string;
  pilotFinal: string;
  cruiseAt: number;
  faultTimer: number;
  settledTimer: number;
  milestoneIdx: number;
  fallingAnnounced: boolean;
  eventSeq: number;
  lastEventAt: Record<string, number>;
  /** Sim time when the last thrust part ran dry (-1 while still burning). */
  thrustEndAt: number;
  /** Fuel meter announcements, once per flight each. */
  fuelLowAnnounced: boolean;
  fuelEmptyAnnounced: boolean;
  /** Fuel left at the moment the flight finished (result screen). */
  fuelAtFinish: FlightFuel | null;
  /** Sim time when maxAlt was last improved. */
  maxAltAt: number;
  heroAlt: number;
  heroSpeed: number;
  heroVx: number;
  heroVy: number;
  /** 0..1-ish how hard the engines are pushing right now (audio + rumble). */
  thrustLevel: number;
  /** Fastest spin among alive parts, rad/s (audio warble). */
  spinRate: number;
  /** Always-advancing clock for visual effects, even after the flight ends. */
  wallT: number;
  /** Screen flash intensity 0..1 (explosions, ignition). */
  flash: number;
  /** Banner pinned to the top edge of the flight view for milestones. */
  banner: { icon: string; text: string; until: number } | null;
  lastCountdown: string;
}

function stageMilestones(stage: StageDef): [number, string, string][] {
  const t = stage.targetAlt;
  const near = Math.round(t * 0.92);
  return [
    [60, "🏠", "屋根より高くなった！"],
    [Math.round(t * 0.05), "🐦", "鳥の群れを追い越した！"],
    [Math.round(t * 0.12), "☁️", "雲の中に突入！"],
    [Math.round(t * 0.25), "✈️", "飛行機の高さに到達！"],
    [Math.round(t * 0.5), "🌌", `半分来た！${stage.name}が近づいてる`],
    [Math.round(t * 0.75), stage.emoji, `${stage.name}が見えてきた！あと少し！`],
    [near, "🚀", `${stage.name}まであと${(t - near).toLocaleString()}m！いけるか！？`],
  ];
}

export function createFlight(design: PlacedPart[], bestAlt = 0, stage: StageDef = STAGES[0]!, recentPilotLines: string[] = []): FlightState {
  const tanks = design.filter((p) => p.partId === "tank").length;
  const noses = design.filter((p) => p.partId === "nose").length;
  const bodies: Body[] = design.map((p, i) => {
    const partDef = PART_BY_ID.get(p.partId) ?? PARTS[1]!;
    let fuel = partDef.fuel;
    if (partDef.id === "engine") fuel += tanks * 4;
    if (partDef.id === "booster") fuel += tanks * 2;
    fuel *= stage.fuelMul;
    return {
      id: i,
      def: partDef,
      x: (p.x - (COLS - 1) / 2) * 1.04,
      y: (ROWS - 1 - p.y) * 1.04 + 0.55,
      vx: 0, vy: 0, angle: 0, angVel: 0,
      mass: partDef.mass, baseMass: partDef.mass,
      dir: p.dir,
      fuel, maxFuel: fuel,
      gone: false, grounded: false, thrusting: false,
      popAlt: (650 + Math.random() * 1450) * Math.sqrt(stage.targetAlt / MOON_ALT),
      fuse: -1,
      faultKind: "", faultUntil: 0,
      shrink: 1,
      seed: Math.random() * 100,
      spinAccum: 0,
      cellX: p.x, cellY: p.y,
      explodeAt: -1,
      parachuteOpen: false,
      umbrellaOpen: false,
      // Mainsprings unwind a few seconds after ignition; higher rows
      // are wound tighter and release later (placement = timing).
      mainspringAt: partDef.id === "mainspring"
        ? 2.5 + (ROWS - 1 - p.y) * 1.6
        : -1,
      mainspringDone: false,
    };
  });
  const byCell = new Map(bodies.map((b) => [`${b.cellX},${b.cellY}`, b]));
  const joints: Joint[] = [];
  for (const b of bodies) {
    for (const [dx, dy] of [[1, 0], [0, 1]] as const) {
      const other = byCell.get(`${b.cellX + dx},${b.cellY + dy}`);
      if (!other) continue;
      const bolted = b.def.id === "bolt" || other.def.id === "bolt";
      const springy = b.def.id === "spring" || other.def.id === "spring";
      const rubbery = b.def.id === "rubber" || other.def.id === "rubber";
      // Magnets also clamp their neighbours together magnetically.
      const magnety = b.def.id === "magnet" || other.def.id === "magnet";
      joints.push({
        a: b.id, b: other.id,
        rest: 1.04,
        angleDiff: 0,
        // Rubber cords stretch far and pull back instead of tearing;
        // they only snap under truly extreme stretch.
        stiffness: rubbery ? 0.1 : springy ? 0.2 : bolted || magnety ? 0.9 : 0.78,
        breakStretch: rubbery ? 7.5 : springy ? 3.8 : bolted || magnety ? 3.6 : 3.1,
        broken: false,
        kind: rubbery ? "rubber" : springy ? "spring" : bolted ? "bolt" : "normal",
      });
    }
  }
  const centerY = bodies.reduce((s, b) => s + b.y, 0) / Math.max(1, bodies.length);
  return {
    design,
    stage,
    bodies, joints,
    particles: [], shockwaves: [], events: [], sounds: [],
    phase: "countdown",
    t: 0, ignited: false,
    maxAlt: 0, rotations: 0, detachments: 0, explosions: 0, faults: 0,
    reachedTarget: false, mainReached: false, missionClear: false, endReason: "",
    mainAlt: 0, mainX: 0, mainY: centerY, mainSpeed: 0, mainVx: 0, mainVy: 0,
    mainTiltDeg: 0, mainAngleDeg: 0, mainAngVelDeg: 0, mainRotations: 0,
    maxLateral: 0, maxMainSpeed: 0, maxDownSpeed: 0, firstExplosionAt: -1,
    radarTrail: [{ x: 0, y: centerY }], lastRadarTrailAt: -1,
    bandSlowTime: 0, inCloudBand: false,
    gatePassed: null, gateX: null,
    explosionLog: [], collected: [false, false, false],
    collectionRadius: MISSION.asteroidRadius,
    heat: 0, inHotBand: false, hoverTime: 0, inHoverBand: false,
    wallBroken: false, wallCrossed: null,
    returnGatePassed: null, returnSpeed: 0, catAtReturn: false,
    reachTime: -1, reachX: 0, reachSpeed: 0, reachTiltDeg: 0, catAtReach: false,
    reachPartIds: [],
    wheelRollM: 0, liftedOff: false, maxTiltDeg: 0, speedAt5: -1,
    fanBurnTime: 0, balloonLiftTime: 0, parachuteOpenTime: 0,
    umbrellaOpenTime: 0, umbrellaGlideM: 0,
    rubberStretchMax: 1, springStretchMax: 1, boltStretchMax: 1,
    mainspringSpin: 0, mainspringReleased: 0,
    duckBounces: 0, springBounces: 0, wheelImpactMax: 0,
    prevMainY: 0, prevMainAngle: null, mainAngleUnwrapped: 0,
    missionAnnounced: {}, usedPilotLines: [], recentPilotLines,
    shake: 0,
    camX: 0, camY: centerY, scale: 44, camSubjectId: -1,
    viewW: 390, viewH: 700,
    dragMul: Math.max(0.55, Math.pow(0.85, noses)),
    aeroStability: Math.min(2.8, 0.35 + noses * 0.55 + design.filter((p) => p.partId === "wing").length * 0.4 + design.filter((p) => p.partId === "gyro").length * 0.5),
    vibrationScale: Math.max(0.65, Math.min(2.4, 30 / Math.max(8, designMass(design)))),
    hasCat: design.some((p) => p.partId === "cat"),
    bestAlt,
    bestBroken: false,
    pilotText: design.some((p) => p.partId === "cat")
      ? `搭乗完了！${stage.name}へ出発にゃ`
      : "地上から見守るにゃ！",
    pilotMood: "😺",
    pilotSeq: 0,
    pilotCooldownUntil: 0,
    pilotCatAt: {},
    lastPilotText: "",
    pilotFinal: "",
    cruiseAt: 0,
    faultTimer: 3 + Math.random() * 2,
    settledTimer: 0,
    milestoneIdx: 0,
    fallingAnnounced: false,
    eventSeq: 0,
    lastEventAt: {},
    thrustEndAt: -1, maxAltAt: 0,
    fuelLowAnnounced: false, fuelEmptyAnnounced: false, fuelAtFinish: null,
    heroAlt: 0, heroSpeed: 0, heroVx: 0, heroVy: 0,
    thrustLevel: 0, spinRate: 0,
    wallT: 0, flash: 0, banner: null,
    lastCountdown: "",
  };
}

function pushEvent(s: FlightState, icon: string, text: string, throttleKey?: string) {
  if (throttleKey) {
    const last = s.lastEventAt[throttleKey] ?? -99;
    if (s.t - last < 1.6) return;
    s.lastEventAt[throttleKey] = s.t;
  }
  s.events.push({ id: ++s.eventSeq, icon, text });
  if (s.events.length > 30) s.events.splice(0, s.events.length - 30);
}

function burst(s: FlightState, x: number, y: number, colors: string[], n: number, speed: number, life = 0.9, size = 0.16, gravity = -4) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const v = speed * (0.25 + Math.random() * 0.95);
    s.particles.push({
      x, y,
      vx: Math.cos(a) * v, vy: Math.sin(a) * v,
      life: life * (0.5 + Math.random() * 0.8), maxLife: life,
      size: size * (0.6 + Math.random()),
      color: colors[Math.floor(Math.random() * colors.length)] ?? "#fff",
      gravity, shape: Math.random() < 0.35 ? 2 : Math.random() < 0.4 ? 1 : 0,
      rot: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 12,
      grow: 0, drag: 0.6, alphaMul: 1,
    });
  }
  if (s.particles.length > 900) s.particles.splice(0, s.particles.length - 900);
}

/** Billowing smoke / dust puff: grows, slows down, stays translucent. */
function puff(s: FlightState, x: number, y: number, vx: number, vy: number, color: string, size = 0.5, life = 1.6) {
  s.particles.push({
    x, y, vx, vy,
    life: life * (0.7 + Math.random() * 0.6), maxLife: life,
    size: size * (0.7 + Math.random() * 0.7),
    color, gravity: 0.55, shape: 0, rot: 0, vr: 0,
    grow: size * 1.15, drag: 1.5, alphaMul: 0.34,
  });
  if (s.particles.length > 900) s.particles.splice(0, s.particles.length - 900);
}

function shockwave(s: FlightState, x: number, y: number, color = "255,220,150") {
  s.shockwaves.push({ x, y, r: 0.4, vr: 26, life: 0.55, maxLife: 0.55, color });
  if (s.shockwaves.length > 12) s.shockwaves.splice(0, s.shockwaves.length - 12);
}

function showBanner(s: FlightState, icon: string, text: string, seconds = 2.2) {
  s.banner = { icon, text, until: s.wallT + seconds };
}

// ---- pilot cat impressions -------------------------------------------------
// The pilot reacts to what the flight is doing, in its own speech bubble
// (separate from the factual event log). Lines live in pilot.ts: 20+ per
// situation, plus planet-specific, part-specific and mission lines.
// A line never repeats within a flight, and lines heard in recent flights
// (passed in from the app) are avoided too, so the cat stays fresh.
// Global + per-category cooldowns keep the cat from chattering.

/** Categories that should fire at most about once per flight. */
const PILOT_ONCE = new Set(["bestNear", "destNear", "lowSlow", "dest", "bestBroken", "gatePass", "gateMiss"]);

function pickPilotLine(s: FlightState, pool: string[]): string | null {
  if (pool.length === 0) return null;
  const fresh = pool.filter(
    (l) => l !== s.lastPilotText && !s.usedPilotLines.includes(l) && !s.recentPilotLines.includes(l),
  );
  const choices = fresh.length > 0 ? fresh : pool.filter((l) => l !== s.lastPilotText);
  const picked = choices[Math.floor(Math.random() * choices.length)] ?? pool[0]!;
  return picked.replaceAll("{dest}", s.stage.name);
}

function pilotSay(s: FlightState, category: string, force = false) {
  let pool = PILOT_LINES[category] ?? [];
  // Cruise / milestone moments also draw on planet colour and remarks
  // about the actual parts aboard, so the cat notices this rocket.
  if (category === "cruise" || category === "milestone") {
    pool = [...pool, ...(STAGE_LINES[s.stage.id] ?? [])];
    const aboard = new Set(s.design.map((d) => d.partId));
    for (const id of aboard) pool = [...pool, ...(PART_LINES[id] ?? [])];
  }
  if (pool.length === 0) return;
  const now = s.wallT;
  if (!force && now < s.pilotCooldownUntil) return;
  const catCooldown = PILOT_ONCE.has(category) ? 60 : force ? 2.6 : 6.5;
  if (now - (s.pilotCatAt[category] ?? -999) < catCooldown) return;
  const text = pickPilotLine(s, pool);
  if (!text) return;
  s.pilotText = text;
  s.lastPilotText = text;
  s.usedPilotLines.push(text);
  s.pilotMood = PILOT_MOODS[category] ?? "🐱";
  s.pilotSeq += 1;
  s.pilotCatAt[category] = now;
  s.pilotCooldownUntil = now + (force ? 1.7 : 2.6);
}

// ------------------------------------------------------- mission judging

/** The cluster that IS the rocket for mission purposes: the cat's cluster
 * if it still has real mass, otherwise the heaviest surviving cluster.
 * A lone detached part reaching the target does not deliver anything. */
export function mainCluster(s: FlightState): Body[] {
  const alive = s.bodies.filter((b) => !b.gone);
  if (alive.length === 0) return alive;
  const parent = new Map(alive.map((b) => [b.id, b.id]));
  const find = (id: number): number => {
    let root = id;
    while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
    return root;
  };
  for (const j of s.joints) {
    if (j.broken) continue;
    const a = s.bodies[j.a];
    const b = s.bodies[j.b];
    if (a && b && !a.gone && !b.gone) parent.set(find(a.id), find(b.id));
  }
  const clusters = new Map<number, Body[]>();
  for (const b of alive) {
    const root = find(b.id);
    const list = clusters.get(root) ?? [];
    list.push(b);
    clusters.set(root, list);
  }
  let best = alive;
  let bestScore = -Infinity;
  for (const list of clusters.values()) {
    const mass = list.reduce((sum, b) => sum + b.mass, 0);
    const hasCat = list.some((b) => b.def.id === "cat");
    const score = mass + (hasCat ? 25 : 0);
    if (score > bestScore) { bestScore = score; best = list; }
  }
  return best;
}

function fmtM(n: number): string {
  return `${Math.round(n).toLocaleString("ja-JP")}m`;
}

/** Live mission checklist for the current stage, from flight metrics. */
export function missionChecks(s: FlightState): MissionCheck[] {
  const st = s.stage;
  const reached = s.mainReached;
  const checks: MissionCheck[] = [{
    id: "reach",
    label: st.id === "earthreturn" ? `最高点${fmtM(st.targetAlt)}に到達` : `${st.name}に本体が到達`,
    ok: reached,
    settled: reached,
    detail: reached ? "到達！" : `本体最高 ${fmtM(s.mainAlt)} / ${fmtM(st.targetAlt)}`,
    short: reached
      ? `${st.id === "earthreturn" ? "最高点" : st.name}到達！`
      : `${st.id === "earthreturn" ? "最高点" : `${st.name}到達`} 本体最高${fmtM(s.mainAlt)}/${fmtM(st.targetAlt)}`,
  }];
  const M = MISSION;
  switch (st.id) {
    case "moon":
      checks.push({
        id: "no-explosion", label: "爆発0回（団子を守る）",
        ok: s.explosions === 0, settled: s.explosions > 0,
        detail: `爆発 ${s.explosions}回`, short: `爆発0回 現在${s.explosions}回`,
      }, {
        id: "gentle-spin", label: `回転${M.moonMaxRotations}回以下`,
        ok: s.mainRotations <= M.moonMaxRotations, settled: s.mainRotations > M.moonMaxRotations,
        detail: `本体回転 ${s.mainRotations.toFixed(1)}回`,
        short: `回転${M.moonMaxRotations}回以下 現在${s.mainRotations.toFixed(1)}回`,
      });
      break;
    case "mars":
      checks.push({
        id: "lateral", label: `横ずれ${fmtM(M.marsMaxLateral)}以内`,
        ok: s.maxLateral <= M.marsMaxLateral, settled: s.maxLateral > M.marsMaxLateral,
        detail: `最大横ずれ ${fmtM(s.maxLateral)}`,
        short: `横ずれ${fmtM(M.marsMaxLateral)}以内 最大${fmtM(s.maxLateral)}`,
      });
      break;
    case "venus":
      checks.push({
        id: "cloud-band", label: `雲層をゆっくり${M.venusBandSlowSec}秒以上`,
        ok: s.bandSlowTime >= M.venusBandSlowSec, settled: s.bandSlowTime >= M.venusBandSlowSec,
        detail: `雲層ゆっくり通過 ${s.bandSlowTime.toFixed(1)}秒${s.inCloudBand ? "（雲層の中！）" : ""}`,
        short: `雲層ゆっくり${M.venusBandSlowSec}秒以上 ${s.bandSlowTime.toFixed(1)}秒${s.inCloudBand ? "・雲層内" : ""}`,
      });
      break;
    case "mercury": {
      const t = reached ? s.reachTime : s.t;
      checks.push({
        id: "fast", label: `${M.mercuryMaxReachSec}秒以内に到達`,
        ok: reached ? s.reachTime <= M.mercuryMaxReachSec : s.t <= M.mercuryMaxReachSec,
        settled: reached || s.t > M.mercuryMaxReachSec,
        detail: reached ? `到達 ${s.reachTime.toFixed(1)}秒` : `経過 ${t.toFixed(0)}秒`,
        short: reached ? `${M.mercuryMaxReachSec}秒以内に到達 ${s.reachTime.toFixed(1)}秒` : `${M.mercuryMaxReachSec}秒以内に到達 経過${t.toFixed(0)}秒`,
      });
      break;
    }
    case "jupiter": {
      const tilt = reached ? s.reachTiltDeg : s.mainTiltDeg;
      checks.push({
        id: "spin", label: "回転しながら近づく",
        ok: s.mainRotations >= M.jupiterMinRotations, settled: s.mainRotations >= M.jupiterMinRotations,
        detail: `本体回転 ${s.mainRotations.toFixed(2)}回`, short: `回転しながら接近 ${s.mainRotations.toFixed(2)}回`,
      }, {
        id: "vortex-tilt", label: `渦に傾いて到達（傾き${M.jupiterMinTiltDeg}度以上）`,
        ok: tilt >= M.jupiterMinTiltDeg, settled: reached,
        detail: `傾き ${Math.round(tilt)}度`, short: `傾き${M.jupiterMinTiltDeg}°以上で到達 現在${Math.round(tilt)}°`,
      });
      break;
    }
    case "saturn":
      checks.push({
        id: "gate", label: "輪ゲートを通過",
        ok: s.gatePassed === true, settled: s.gatePassed !== null,
        detail: s.gatePassed === null
          ? `ゲートは${fmtM(st.targetAlt * M.gateAltRatio)}・横位置 ${fmtM(s.mainX)}`
          : s.gatePassed ? `通過！（横位置 ${fmtM(s.gateX ?? 0)}）` : `外した（横位置 ${fmtM(s.gateX ?? 0)}）`,
        short: s.gatePassed === null
          ? `輪ゲート${fmtM(st.targetAlt * M.gateAltRatio)}を通過 横位置${fmtM(s.mainX)}`
          : s.gatePassed ? "輪ゲート通過！" : "輪ゲートを外した",
      });
      break;
    case "uranus": {
      const tilt = reached ? s.reachTiltDeg : s.mainTiltDeg;
      checks.push({
        id: "tilt", label: `到達時に横向き（傾き${M.uranusTiltLo}〜${M.uranusTiltHi}度）`,
        ok: tilt >= M.uranusTiltLo && tilt <= M.uranusTiltHi,
        settled: reached,
        detail: `傾き ${Math.round(tilt)}度`, short: `横向き到達${M.uranusTiltLo}〜${M.uranusTiltHi}° 現在${Math.round(tilt)}°`,
      });
      break;
    }
    case "neptune":
      checks.push({
        id: "lateral", label: `横移動${fmtM(M.neptuneMinLateral)}以上`,
        ok: s.maxLateral >= M.neptuneMinLateral, settled: s.maxLateral >= M.neptuneMinLateral,
        detail: `最大横移動 ${fmtM(s.maxLateral)}`,
        short: `横移動${fmtM(M.neptuneMinLateral)}以上 最大${fmtM(s.maxLateral)}`,
      }, {
        id: "no-explosion", label: "爆発0回（観測機器を守る）",
        ok: s.explosions === 0, settled: s.explosions > 0,
        detail: `爆発 ${s.explosions}回`, short: `爆発0回 現在${s.explosions}回`,
      });
      break;
    case "pluto": {
      const speedLimit = st.speedCap * M.plutoMaxReachSpeedRatio;
      const spd = reached ? s.reachSpeed : s.mainSpeed;
      checks.push({
        id: "cat", label: "ねこが本体に乗って到達",
        ok: reached ? s.catAtReach : s.hasCat,
        settled: reached || !s.hasCat,
        detail: s.hasCat ? (reached ? (s.catAtReach ? "ねこ到達！" : "ねこが離れた…") : "ねこ搭乗中") : "ねこが乗ってない",
        short: s.hasCat ? (reached ? (s.catAtReach ? "ねこ到達！" : "ねこが離れた…") : "ねこ搭乗で到達 搭乗中") : "ねこ搭乗で到達 乗ってない",
      }, {
        id: "no-explosion", label: "爆発0回",
        ok: s.explosions === 0, settled: s.explosions > 0,
        detail: `爆発 ${s.explosions}回`, short: `爆発0回 現在${s.explosions}回`,
      }, {
        id: "detach", label: `脱落${M.plutoMaxDetachments}回以下`,
        ok: s.detachments <= M.plutoMaxDetachments, settled: s.detachments > M.plutoMaxDetachments,
        detail: `脱落 ${s.detachments}回`, short: `脱落${M.plutoMaxDetachments}回以下 現在${s.detachments}回`,
      }, {
        id: "gentle-speed", label: `穏やかな速度で到達（${Math.round(speedLimit)}m/s以下）`,
        ok: spd <= speedLimit, settled: reached,
        detail: `本体速度 ${Math.round(spd)}m/s`, short: `速度${Math.round(speedLimit)}m/s以下 現在${Math.round(spd)}`,
      });
      break;
    }
    case "hanabi": {
      const labels = ["低い帯", "中の帯", "高い帯"];
      M.hanabiBands.forEach(([lo, hi], i) => {
        const hit = s.explosionLog.some(
          (e) => e.kind === "firework" && e.alt >= st.targetAlt * lo && e.alt <= st.targetAlt * hi,
        );
        checks.push({
          id: `hanabi-${i}`, label: `${labels[i]}で花火（${fmtM(st.targetAlt * lo)}〜${fmtM(st.targetAlt * hi)}）`,
          ok: hit, settled: hit,
          detail: hit ? "照らした！" : `花火の爆発 ${s.explosionLog.filter((e) => e.kind === "firework").length}回`,
          short: hit ? `${["低帯", "中帯", "高帯"][i]}で花火 照らした！` : `${["低帯", "中帯", "高帯"][i]}で花火 ${fmtM(st.targetAlt * lo)}〜${fmtM(st.targetAlt * hi)}`,
        });
      });
      break;
    }
    case "asteroid": {
      const got = s.collected.filter(Boolean).length;
      checks.push({
        id: "collect", label: "鉄の小惑星を3個回収",
        ok: got >= 3, settled: got >= 3,
        detail: `回収 ${got}/3個`, short: `鉄小惑星3個回収 ${got}/3個`,
      });
      break;
    }
    case "europa": {
      const speedLimit = st.speedCap * M.europaMaxReachSpeedRatio;
      const spd = reached ? s.reachSpeed : s.mainSpeed;
      checks.push({
        id: "heat", label: "熱い帯で標本を溶かさない",
        ok: s.heat < M.europaHeatMax, settled: s.heat >= M.europaHeatMax,
        detail: `標本の熱 ${s.heat.toFixed(1)}/${M.europaHeatMax}${s.inHotBand ? "（熱い帯の中！）" : ""}`,
        short: `標本の熱${M.europaHeatMax}未満 ${s.heat.toFixed(1)}/${M.europaHeatMax}${s.inHotBand ? "・熱い帯内" : ""}`,
      }, {
        id: "no-explosion", label: "爆発0回（標本を守る）",
        ok: s.explosions === 0, settled: s.explosions > 0,
        detail: `爆発 ${s.explosions}回`, short: `爆発0回 現在${s.explosions}回`,
      }, {
        id: "gentle-speed", label: `穏やかな速度で到達（${Math.round(speedLimit)}m/s以下）`,
        ok: spd <= speedLimit, settled: reached,
        detail: `本体速度 ${Math.round(spd)}m/s`, short: `速度${Math.round(speedLimit)}m/s以下 現在${Math.round(spd)}`,
      });
      break;
    }
    case "titan":
      checks.push({
        id: "hover", label: `観測帯でゆっくり${M.titanHoverSec}秒以上`,
        ok: s.hoverTime >= M.titanHoverSec, settled: s.hoverTime >= M.titanHoverSec,
        detail: `ホバリング ${s.hoverTime.toFixed(1)}秒${s.inHoverBand ? "（観測帯の中！）" : ""}`,
        short: `観測帯ゆっくり${M.titanHoverSec}秒以上 ${s.hoverTime.toFixed(1)}秒${s.inHoverBand ? "・観測帯内" : ""}`,
      });
      break;
    case "comet":
      checks.push({
        id: "wall", label: "氷の壁を壊すか回り込む",
        ok: s.wallCrossed === true, settled: s.wallCrossed === true,
        detail: s.wallBroken
          ? "壁を壊した！"
          : s.wallCrossed === true ? "回り込んだ！"
          : s.wallCrossed === false ? "壁に跳ね返された…壊すか回り込もう"
          : `壁は${fmtM(st.targetAlt * M.cometWallRatio)}・横位置 ${fmtM(s.mainX)}`,
        short: s.wallBroken
          ? "氷壁を壊した！"
          : s.wallCrossed === true ? "氷壁を回り込んだ！"
          : s.wallCrossed === false ? "氷壁に跳ね返された"
          : `氷壁${fmtM(st.targetAlt * M.cometWallRatio)}を壊す/回る 横位置${fmtM(s.mainX)}`,
      });
      break;
    case "earthreturn": {
      const done = s.returnGatePassed !== null;
      checks.push({
        id: "return-gate", label: `帰還ゲートを穏やかに通過（${M.returnMaxSpeed}m/s以下）`,
        ok: done && s.returnSpeed <= M.returnMaxSpeed,
        settled: done,
        detail: done ? `通過速度 ${Math.round(s.returnSpeed)}m/s` : reached ? "落下中…速度を抑えよう" : "まずは最高点へ",
        short: done ? `帰還ゲート${M.returnMaxSpeed}m/s以下 通過${Math.round(s.returnSpeed)}` : reached ? `帰還ゲート${M.returnMaxSpeed}m/s以下 落下中` : `帰還ゲート${M.returnMaxSpeed}m/s以下 最高点へ`,
      }, {
        id: "cat", label: "ねこと一緒に帰還",
        ok: done ? s.catAtReturn : s.hasCat,
        settled: done || !s.hasCat,
        detail: s.hasCat ? (done ? (s.catAtReturn ? "ねこ帰還！" : "ねこが離れた…") : "ねこ搭乗中") : "ねこが乗ってない",
        short: s.hasCat ? (done ? (s.catAtReturn ? "ねこ帰還！" : "ねこが離れた…") : "ねこと帰還 搭乗中") : "ねこと帰還 乗ってない",
      });
      break;
    }
  }
  return checks;
}

/** Mission clear = main body reached and every condition holds. */
export function evaluateMission(s: FlightState): boolean {
  return s.mainReached && missionChecks(s).every((c) => c.ok);
}

/** Everything the whole-course radar needs, as one plain snapshot. */
export interface RadarState {
  x: number;
  y: number;
  maxAlt: number;
  angleDeg: number;
  angVelDeg: number;
  rotations: number;
  /** Net rotation direction: +1 clockwise, -1 counter-clockwise, 0 none. */
  rotationDirection: number;
  trail: { x: number; y: number }[];
  collected: boolean[];
  collectionRadius: number;
  gatePassed: boolean | null;
  wallBroken: boolean;
  wallCrossed: boolean | null;
  returnGatePassed: boolean | null;
  mainReached: boolean;
  heat: number;
  inCloudBand: boolean;
  inHotBand: boolean;
  inHoverBand: boolean;
  hanabiHits: boolean[];
  maxLateral: number;
}

export function radarState(s: FlightState): RadarState {
  return {
    x: s.mainX,
    y: s.mainY,
    maxAlt: s.maxAlt,
    angleDeg: s.mainAngleDeg,
    angVelDeg: s.mainAngVelDeg,
    rotations: s.mainRotations,
    rotationDirection: s.mainAngleUnwrapped < -0.02 ? 1 : s.mainAngleUnwrapped > 0.02 ? -1 : 0,
    trail: [...s.radarTrail, { x: s.mainX, y: s.mainY }],
    collected: [...s.collected],
    collectionRadius: s.collectionRadius,
    gatePassed: s.gatePassed,
    wallBroken: s.wallBroken,
    wallCrossed: s.wallCrossed,
    returnGatePassed: s.returnGatePassed,
    mainReached: s.mainReached,
    heat: s.heat,
    inCloudBand: s.inCloudBand,
    inHotBand: s.inHotBand,
    inHoverBand: s.inHoverBand,
    hanabiHits: MISSION.hanabiBands.map(([lo, hi]) => s.explosionLog.some(
      (e) => e.kind === "firework" && e.alt >= s.stage.targetAlt * lo && e.alt <= s.stage.targetAlt * hi,
    )),
    maxLateral: s.maxLateral,
  };
}

function explode(s: FlightState, body: Body, power: number, radius: number, label: string) {
  if (body.gone) return;
  body.gone = true;
  if (s.firstExplosionAt < 0) s.firstExplosionAt = s.t;
  s.explosions += 1;
  s.explosionLog.push({ alt: body.y, x: body.x, kind: body.def.id });
  // Comet ice wall: an explosion in front of the wall shatters it.
  if (
    s.stage.id === "comet" && !s.wallBroken &&
    body.y >= s.stage.targetAlt * MISSION.cometBreakLo &&
    body.y <= s.stage.targetAlt * MISSION.cometBreakHi &&
    Math.abs(body.x) <= MISSION.cometBreakHalfWidth
  ) {
    s.wallBroken = true;
    showBanner(s, "☄️", "氷の壁を壊した！", 2.6);
    pushEvent(s, "☄️", "爆発で氷の壁が砕けた！道が開いた");
    s.sounds.push("milestone");
    pilotSay(s, "missionGood", true);
    burst(s, body.x, s.stage.targetAlt * MISSION.cometWallRatio,
      ["#cfe8f7", "#ffffff", "#7ec8f7"], 60, 12, 1.4, 0.18, -3);
  }
  s.shake = Math.min(1.4, s.shake + power / 900);
  s.flash = Math.min(1, s.flash + 0.55 + power / 4000);
  shockwave(s, body.x, body.y);
  s.sounds.push("boom");
  burst(s, body.x, body.y, ["#ffffff", "#ffdf6b", "#ff8a3c", "#e63b2e", "#5b5f6b"], 64, 16, 1.15, 0.22);
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2;
    puff(s, body.x + Math.cos(a) * 0.6, body.y + Math.sin(a) * 0.6,
      Math.cos(a) * 3.4, Math.sin(a) * 3.4 + 1.2, "#6b7280", 0.85, 1.9);
  }
  pilotSay(s, "explosion", true);
  pushEvent(s, "💥", label, "explode");
  for (const j of s.joints) {
    if (j.a === body.id || j.b === body.id) j.broken = true;
  }
  for (const other of s.bodies) {
    if (other.gone || other.id === body.id) continue;
    const dx = other.x - body.x;
    const dy = other.y - body.y;
    const dist = Math.max(0.4, Math.hypot(dx, dy));
    if (dist > radius) continue;
    const impulse = Math.min(46, (power * (1 - dist / radius)) / other.mass);
    other.vx += (dx / dist) * impulse;
    other.vy += (dy / dist) * impulse + impulse * 0.25;
    other.angVel += (Math.random() - 0.5) * Math.min(5, impulse * 0.22);
    if (other.def.id === "dynamite" && other.fuse < 0 && dist < radius * 0.55) {
      other.fuse = 0.12 + Math.random() * 0.25; // chain reaction!
    }
  }
}

function popBalloon(s: FlightState, body: Body, why: string) {
  if (body.gone) return;
  body.gone = true;
  s.sounds.push("pop");
  burst(s, body.x, body.y, ["#ff5c8a", "#ffb3c9", "#ffffff"], 16, 6, 0.6, 0.13, -2);
  pushEvent(s, "🎈", why, "balloon");
  pilotSay(s, "balloon");
  for (const j of s.joints) {
    if (j.a === body.id || j.b === body.id) j.broken = true;
  }
}

function splatMelon(s: FlightState, body: Body) {
  if (body.gone) return;
  body.gone = true;
  s.sounds.push("splat");
  burst(s, body.x, body.y, ["#e63b2e", "#3f9e4d", "#ffd9d9"], 30, 8, 0.9, 0.18);
  pushEvent(s, "🍉", "スイカが割れた！", "melon");
  pilotSay(s, "melon");
  for (const j of s.joints) {
    if (j.a === body.id || j.b === body.id) j.broken = true;
  }
}

function triggerFault(s: FlightState) {
  const alive = s.bodies.filter((b) => !b.gone);
  const engines = alive.filter((b) => (b.def.id === "engine" || b.def.id === "booster") && b.fuel > 0);
  const fans = alive.filter((b) => (b.def.id === "fan" || b.def.id === "propeller") && b.fuel > 0);
  const balloons = alive.filter((b) => b.def.id === "balloon" && b.shrink > 0.6);
  const cats = alive.filter((b) => b.def.id === "cat");
  const liveJoints = s.joints.filter((j) => !j.broken);
  const options: (() => void)[] = [];

  if (engines.length) {
    options.push(() => {
      const b = engines[Math.floor(Math.random() * engines.length)]!;
      b.faultKind = "runaway"; b.faultUntil = s.t + 1.8;
      pushEvent(s, "🔥", `${b.def.name}が推力暴走！止まらない！`);
      pilotSay(s, "runaway", true);
      s.sounds.push("alarm");
    });
    options.push(() => {
      const b = engines[Math.floor(Math.random() * engines.length)]!;
      b.faultKind = "sputter"; b.faultUntil = s.t + 2.6;
      pushEvent(s, "💨", `${b.def.name}が息切れ…プスプスいってる`);
      pilotSay(s, "sputter");
    });
    options.push(() => {
      const b = engines[Math.floor(Math.random() * engines.length)]!;
      b.faultKind = "leak"; b.faultUntil = s.t + 3;
      pushEvent(s, "⛽", "燃料漏れ！じゃじゃ漏れだ！");
      pilotSay(s, "leak");
    });
  }
  if (fans.length) {
    options.push(() => {
      const b = fans[Math.floor(Math.random() * fans.length)]!;
      b.faultKind = "reverse"; b.faultUntil = s.t + 2;
      pushEvent(s, "🌀", `${b.def.name}が逆回転しはじめた！`);
      pilotSay(s, "reverse");
    });
  }
  if (balloons.length) {
    options.push(() => {
      const b = balloons[Math.floor(Math.random() * balloons.length)]!;
      b.shrink = 0.4;
      pushEvent(s, "🎈", "風船がしぼんできた…");
      pilotSay(s, "shrink");
    });
  }
  if (liveJoints.length > 2) {
    options.push(() => {
      const j = liveJoints[Math.floor(Math.random() * liveJoints.length)]!;
      j.broken = true;
      s.detachments += 1;
      pushEvent(s, "🔩", "ボルトが外れた！接続が1つ切れた");
      pilotSay(s, "boltOff");
      s.sounds.push("clank");
    });
  }
  if (cats.length && engines.length) {
    options.push(() => {
      const b = engines[Math.floor(Math.random() * engines.length)]!;
      b.faultKind = "runaway"; b.faultUntil = s.t + 1.2;
      pilotSay(s, "catButton", true);
      pushEvent(s, "🐱", "ねこが変なボタンを押した！");
      s.sounds.push("meow");
    });
  }
  if (!options.length) return;
  const pick = options[Math.floor(Math.random() * options.length)]!;
  pick();
  s.faults += 1;
}

export function finishFlight(s: FlightState, reason: string) {
  if (s.phase === "done") return;
  s.phase = "done";
  s.endReason = reason;
  // Freeze the fuel reading for the result screen: the wreck may keep
  // burning on the ground afterwards, but the flight ended here.
  s.fuelAtFinish = flightFuel(s);
  // The pilot's final impression, from how the flight actually went —
  // mission outcome first, then the shape of the flight. Lines avoid
  // repeats within the flight and across recent flights.
  const reach = s.maxAlt / s.stage.targetAlt;
  let category: string;
  let mood = "😸";
  if (s.missionClear) { category = "clear"; mood = "😻"; }
  else if (reason === "abort") { category = "abort"; mood = "😿"; }
  else if (s.mainReached || s.reachedTarget) { category = "reachedNoMission"; mood = "😿"; }
  else if (reach >= 0.75) { category = "near"; mood = "😻"; }
  else if (s.explosions >= 3) { category = "explosion"; mood = "🙀"; }
  else if (s.mainRotations >= 4 || s.rotations >= 6) { category = "spin"; mood = "🤢"; }
  else if (s.detachments >= 4) { category = "detach"; mood = "😼"; }
  else if (reach >= 0.25) { category = "mid"; mood = "😸"; }
  else if (s.maxAlt >= 60) { category = "low"; mood = "😿"; }
  else if (s.explosions >= 1) { category = "pad"; mood = "🙀"; }
  else { category = "low"; mood = "😿"; }
  const final = pickPilotLine(s, FINAL_LINES[category] ?? FINAL_LINES.mid!) ?? "";
  s.pilotFinal = final;
  s.pilotText = final;
  s.pilotMood = mood;
  s.pilotSeq += 1;
  if (final) s.usedPilotLines.push(final);
}

export function flightScore(s: FlightState): number {
  const stageIdx = stageIndex(s.stage.id);
  return Math.round(
    s.maxAlt * (MOON_ALT / s.stage.targetAlt) +
    Math.min(1500, s.rotations * 60) +
    s.detachments * 40 +
    s.explosions * 200 +
    s.faults * 150 +
    s.t * 5 +
    (s.hasCat ? 300 : 0) +
    (s.reachedTarget ? 2000 : 0) +
    (s.missionClear ? 5000 + stageIdx * 1500 : 0),
  );
}

export function flightTitle(s: FlightState): string {
  const dest = s.stage.name;
  const reach = s.maxAlt / s.stage.targetAlt;
  if (s.missionClear) {
    if (s.stage.id === "pluto") return "冥王星制覇！太陽系の覇者";
    if (s.stage.group === "extra") return `${s.stage.shortName}制覇！外伝の覇者`;
    return `${dest}ミッション制覇！伝説の工作員`;
  }
  if (s.mainReached || s.reachedTarget) return `${dest}到達・ミッション未達`;
  if (s.explosions >= 3 && reach >= 0.13) return "爆発で飛ぶ芸術家";
  if (reach >= 0.75) return `ほぼ${dest}まで行った人`;
  if (reach >= 0.5) return "宇宙の入口まで行った人";
  if (s.rotations >= 9) return "回転王";
  if (reach >= 0.25) return "雲の上の住人";
  if (reach >= 0.12) return "鳥より高く飛んだ人";
  if (reach >= 0.05) return "屋根より高いロケット";
  if (s.maxAlt >= 80) return "ジェットコースター職人";
  if (s.maxAlt >= 15) return "ジャンプ大会優勝";
  if (s.explosions >= 1) return "発射台で大爆発";
  return "地面と仲良し";
}

const COUNTDOWN_SEC = 1.35;
export function countdownLabel(s: FlightState): string {
  if (s.phase !== "countdown") return "";
  const left = COUNTDOWN_SEC - s.t;
  if (left > 0.9) return "3";
  if (left > 0.45) return "2";
  return "1";
}

export function stepFlight(s: FlightState, dtReal: number) {
  const dt = Math.max(0, Math.min(dtReal, 0.1));
  s.wallT += dt;
  s.flash = Math.max(0, s.flash - dt * 2.6);
  for (const w of s.shockwaves) {
    w.life -= dt;
    w.r += w.vr * dt;
    w.vr *= 1 - 2.2 * dt;
  }
  s.shockwaves = s.shockwaves.filter((w) => w.life > 0);
  // Particles keep living after the flight ends (confetti, smoke).
  for (const p of s.particles) {
    p.life -= dt;
    p.vy += p.gravity * dt;
    const damp = Math.max(0, 1 - p.drag * dt);
    p.vx *= damp;
    p.vy *= p.drag > 1 ? damp : 1;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.rot += p.vr * dt;
    p.size += p.grow * dt;
  }
  s.particles = s.particles.filter((p) => p.life > 0);
  s.shake = Math.max(0, s.shake - dt * 2.2);
  if (s.phase === "done") {
    updateCamera(s, dt);
    return;
  }

  s.t += dt;
  if (s.phase === "countdown" && s.t < COUNTDOWN_SEC) {
    // Pre-launch tension: beeps, venting steam, a growing rumble.
    const label = countdownLabel(s);
    if (label && label !== s.lastCountdown) {
      s.lastCountdown = label;
      s.sounds.push("beep");
      if (label === "3") pilotSay(s, "countdown", true);
    }
    const progress = s.t / COUNTDOWN_SEC;
    s.shake = Math.max(s.shake, progress * progress * 0.22);
    if (Math.random() < 0.55) {
      const side = Math.random() < 0.5 ? -1 : 1;
      puff(s, side * (1.6 + Math.random() * 1.6), 0.35,
        side * (1.6 + Math.random() * 2.2), 0.7 + Math.random(),
        "#e8eef7", 0.42, 1.15);
    }
  }
  if (s.phase === "countdown" && s.t >= COUNTDOWN_SEC) {
    s.phase = "flying";
    s.ignited = true;
    s.t = 0;
    s.sounds.push("launch");
    s.flash = Math.min(1, s.flash + 0.4);
    s.shake = Math.min(1.2, s.shake + 0.55);
    shockwave(s, 0, 0.6, "255,240,200");
    showBanner(s, "🚀", "発射！", 1.1);
    pilotSay(s, "launch", true);
    // Ignition spectacle: smoke billows out sideways, dust races along
    // the ground, sparks fly. The rocket itself stays centred and visible.
    for (let i = 0; i < 34; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      puff(s, side * Math.random() * 2.2, 0.3 + Math.random() * 0.7,
        side * (4.5 + Math.random() * 7), 0.6 + Math.random() * 1.8,
        i % 3 === 0 ? "#c9b896" : "#dfe6f2", 0.75, 2.1);
    }
    burst(s, 0, 0.5, ["#ffdf6b", "#ff8a3c", "#ffffff"], 26, 9, 0.7, 0.15, -6);
    pushEvent(s, "🚀", "発射！あとは見守るだけ");
    for (const b of s.bodies) {
      if (b.def.id === "dynamite") b.fuse = 2 + (ROWS - 1 - b.cellY) * 4 + Math.random() * 0.8;
    }
    const hasThrust = s.bodies.some((b) => b.def.thrust > 0 || b.def.lift > 0);
    if (!hasThrust) pushEvent(s, "😶", "…推力が何もない。ただのオブジェだ");
  }

  const substeps = Math.max(4, Math.min(16, Math.ceil(dt * 120)));
  const h = dt / substeps;
  for (let step = 0; step < substeps; step++) {
    stepPhysics(s, h);
  }
  if (s.phase === "flying") updateMainMetrics(s, dt);

  if (s.phase === "flying") {
    // Faults: rocket-side only. Nature stays exactly as it is.
    s.faultTimer -= dt;
    if (s.faultTimer <= 0) {
      s.faultTimer = 4.5 + Math.random() * 4;
      if (Math.random() < 0.42) triggerFault(s);
    }
    // Milestones + falling call-out.
    const milestones = stageMilestones(s.stage);
    while (s.milestoneIdx < milestones.length) {
      const m = milestones[s.milestoneIdx]!;
      if (s.maxAlt < m[0]) break;
      pushEvent(s, m[1], m[2]);
      showBanner(s, m[1], `${m[0].toLocaleString()}m突破！`);
      s.sounds.push("milestone");
      if (m[0] >= s.stage.targetAlt * 0.12) pilotSay(s, "milestone");
      s.milestoneIdx += 1;
    }
    // Engine rumble: a floor under the shake while thrusting, strongest
    // near the ground. Small enough that the rocket never leaves the frame.
    if (s.thrustLevel > 0) {
      const groundBoost = s.heroAlt < 90 ? 0.14 * (1 - s.heroAlt / 90) : 0;
      s.shake = Math.max(s.shake, 0.05 + s.thrustLevel * 0.11 + groundBoost);
    }
    const hero = heroBody(s);
    if (hero && !s.fallingAnnounced && s.maxAlt > s.stage.targetAlt * 0.04 && hero.vy < -38) {
      s.fallingAnnounced = true;
      pushEvent(s, "😱", "落ちてる落ちてる落ちてる！");
      pilotSay(s, "falling", true);
      s.sounds.push("whoosh");
    }
    // Crossing your own best-altitude line is a moment: banner, confetti,
    // and the pilot loses it a little.
    if (s.bestAlt > 120 && s.bestAlt < s.stage.targetAlt && !s.bestBroken && s.maxAlt > s.bestAlt) {
      s.bestBroken = true;
      showBanner(s, "🏆", "自己ベスト更新！", 2.4);
      pushEvent(s, "🏆", `自己ベスト${Math.round(s.bestAlt).toLocaleString()}mを超えた！`);
      s.sounds.push("milestone");
      s.flash = Math.min(1, s.flash + 0.25);
      pilotSay(s, "bestBroken", true);
      if (hero) {
        burst(s, hero.x, hero.y, ["#ffc93c", "#ff7bac", "#7ec8f7", "#ffffff"], 46, 10, 1.3, 0.17, -2.5);
      }
    } else if (s.bestAlt > 200 && s.maxAlt > s.bestAlt * 0.86 && s.maxAlt < s.bestAlt) {
      pilotSay(s, "bestNear");
    }
    // Situational pilot impressions (cooldowns inside pilotSay keep the
    // cat from narrating every frame).
    if (s.mainAlt > s.stage.targetAlt * 0.78 && !s.mainReached) pilotSay(s, "destNear");
    else if (s.spinRate > 3.2) pilotSay(s, "spin");
    else if (s.heroVy > s.stage.speedCap * 0.34 && s.thrustLevel > 0.25) pilotSay(s, "accel");
    else if (s.t > 6 && s.maxAlt < 45 && s.heroAlt < 30) pilotSay(s, "lowSlow");
    else if (s.heroAlt < 2.5 && s.heroSpeed > 9 && s.t > 3) pilotSay(s, "ground");
    else if (s.t > 7 && s.heroVy > 12 && s.spinRate < 1.2 && s.wallT > s.cruiseAt) {
      const seqBefore = s.pilotSeq;
      pilotSay(s, "cruise");
      if (s.pilotSeq !== seqBefore) s.cruiseAt = s.wallT + 11;
    }
    // Fuel meter call-outs: once when the total drops under a quarter,
    // once when every thrust part is dry. Firework-only designs skip
    // them (the burst is the point there, not the empty tank).
    if (s.ignited && (!s.fuelLowAnnounced || !s.fuelEmptyAnnounced)) {
      const hasRealThrust = s.design.some(
        (p) => p.partId === "engine" || p.partId === "booster"
          || p.partId === "fan" || p.partId === "propeller",
      );
      if (hasRealThrust) {
        const fuelNow = flightFuel(s);
        if (fuelNow.total > 0 && fuelNow.ratio <= 0 && !s.fuelEmptyAnnounced) {
          s.fuelEmptyAnnounced = true;
          s.fuelLowAnnounced = true;
          pushEvent(s, "🪫", "燃料が空になった！あとは惰性で進む");
          pilotSay(s, "fuelEmpty", true);
        } else if (fuelNow.total > 0 && fuelNow.ratio <= 0.25 && !s.fuelLowAnnounced) {
          s.fuelLowAnnounced = true;
          pushEvent(s, "⛽", `燃料が残り${Math.round(fuelNow.ratio * 100)}%！少なくなってきた`);
          pilotSay(s, "fuelLow", true);
        }
      }
    }
    const spent = s.bodies.every(
      (b) => b.gone || (b.fuel <= 0 && b.def.lift === 0) ||
        (b.def.lift > 0 && (b.shrink < 0.6 || b.y < s.stage.targetAlt * 0.06)),
    );
    const heroNow = heroBody(s);
    if (s.mainReached && (s.stage.id !== "earthreturn" || s.returnGatePassed !== null)) {
      finishFlight(s, "dest");
    } else if (
      spent && s.maxAlt > s.stage.targetAlt * 0.09 && heroNow && heroNow.vy < -15 &&
      s.heroAlt < s.maxAlt * 0.72 &&
      !(s.stage.id === "earthreturn" && s.mainReached)
    ) {
      pushEvent(s, "🪂", "あとは落ちるだけ…結果発表！");
      finishFlight(s, "falling");
    } else if (s.t > s.stage.timeoutSec) {
      finishFlight(s, "timeout");
      pushEvent(s, "⏰", "飛行時間終了。よく飛んだ！");
    } else if (s.t > 4) {
      const alive = s.bodies.filter((b) => !b.gone);
      if (s.t > 16 && s.heroAlt < 9) {
        // Wreck rolling around on the ground: give it a moment, then wrap up.
        s.settledTimer += dt;
        if (s.settledTimer > 2.6) finishFlight(s, "landed");
      }
      const meanSpeed = alive.length
        ? alive.reduce((sum, b) => sum + Math.hypot(b.vx, b.vy), 0) / alive.length
        : 0;
      const settled = alive.length === 0 ||
        (alive.every((b) => b.y < 5) && meanSpeed < 4.2);
      if (settled) {
        s.settledTimer += dt;
        if (s.settledTimer > 0.9) finishFlight(s, "landed");
      } else {
        s.settledTimer = 0;
      }
    }
  }
  updateCamera(s, dt);
}

/**
 * Track the main cluster's flight for mission judging: altitude, lateral
 * drift, spin, cloud-band dwell, ring-gate passage and the arrival
 * snapshot (time / posture / speed / cat aboard). Announces mission
 * progress through the pilot and the event log as conditions settle.
 */
function updateMainMetrics(s: FlightState, dt: number) {
  const cluster = mainCluster(s);
  if (cluster.length === 0) return;
  const mass = cluster.reduce((sum, b) => sum + b.mass, 0);
  if (mass <= 0) return;
  const cx = cluster.reduce((sum, b) => sum + b.x * b.mass, 0) / mass;
  const cy = cluster.reduce((sum, b) => sum + b.y * b.mass, 0) / mass;
  const vx = cluster.reduce((sum, b) => sum + b.vx * b.mass, 0) / mass;
  const vy = cluster.reduce((sum, b) => sum + b.vy * b.mass, 0) / mass;
  const top = Math.max(...cluster.map((b) => b.y));
  const rep = cluster.find((b) => b.def.id === "cat")
    ?? cluster.reduce((a, b) => (b.mass > a.mass ? b : a));
  if (s.prevMainAngle !== null) {
    let d = rep.angle - s.prevMainAngle;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    s.mainAngleUnwrapped += d;
  }
  s.prevMainAngle = rep.angle;
  const a = ((rep.angle % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  s.mainTiltDeg = Math.min(a, Math.PI * 2 - a) * 180 / Math.PI;
  // Physics angles grow counter-clockwise (nose leaning left); the radar
  // and angle dial use the player's view: right lean / clockwise is +.
  const signed = Math.atan2(Math.sin(-rep.angle), Math.cos(-rep.angle));
  s.mainAngleDeg = signed * 180 / Math.PI;
  const clusterAngVel = cluster.reduce((sum, b) => sum + b.angVel * b.mass, 0) / mass;
  s.mainAngVelDeg = -clusterAngVel * 180 / Math.PI;
  s.mainRotations = Math.abs(s.mainAngleUnwrapped) / (Math.PI * 2);
  s.mainAlt = Math.max(s.mainAlt, top);
  s.mainX = cx;
  s.mainY = cy;
  s.mainSpeed = Math.hypot(vx, vy);
  s.mainVx = vx;
  s.mainVy = vy;
  s.maxMainSpeed = Math.max(s.maxMainSpeed, s.mainSpeed);
  s.maxDownSpeed = Math.max(s.maxDownSpeed, -vy);
  s.maxLateral = Math.max(s.maxLateral, Math.abs(cx));
  s.maxTiltDeg = Math.max(s.maxTiltDeg, s.mainTiltDeg);
  if (s.speedAt5 < 0 && s.t >= 5) s.speedAt5 = s.mainSpeed;
  // Hero-effect metrics, measured on the main cluster.
  if (cluster.some((b) => b.def.id === "fan" && b.thrusting)) s.fanBurnTime += dt;
  if (vy > 2 && cluster.some((b) => b.def.id === "balloon")) s.balloonLiftTime += dt;
  if (cluster.some((b) => b.def.id === "parachute" && b.parachuteOpen)) s.parachuteOpenTime += dt;
  if (cluster.some((b) => b.def.id === "umbrella" && b.umbrellaOpen)) {
    s.umbrellaOpenTime += dt;
    if (vy < -2) s.umbrellaGlideM += Math.abs(vx) * dt;
  }
  if (!s.liftedOff) {
    if (cy > 12) {
      s.liftedOff = true;
      if (s.wheelRollM >= 15) {
        pushEvent(s, "🛞", `車輪で${Math.round(s.wheelRollM)}m滑走して離陸！`);
        pilotSay(s, "wheelRoll", true);
      }
    } else if (cluster.some((b) => b.def.id === "wheel")) {
      // Taxi roll: horizontal travel while still at ground height
      // (wheels leave the ground a moment before the frame does).
      s.wheelRollM += Math.abs(vx) * dt;
    }
  }
  if (cluster.some(
    (b) => b.def.id === "mainspring" && b.mainspringAt > 0
      && s.t >= b.mainspringAt && s.t < b.mainspringAt + 5,
  )) {
    s.mainspringSpin += (Math.abs(clusterAngVel) * dt) / (Math.PI * 2);
  }
  if (s.rubberStretchMax >= 2 && !s.missionAnnounced.rubberStretch) {
    s.missionAnnounced.rubberStretch = true;
    pushEvent(s, "🧵", "ゴムひもが2倍以上伸びた！引き戻せるか");
    pilotSay(s, "rubber", true);
  }
  if (s.t - s.lastRadarTrailAt >= 0.35) {
    s.lastRadarTrailAt = s.t;
    const last = s.radarTrail[s.radarTrail.length - 1];
    if (!last || Math.hypot(cx - last.x, cy - last.y) > 8) {
      s.radarTrail.push({ x: cx, y: cy });
      if (s.radarTrail.length > 260) s.radarTrail.splice(0, s.radarTrail.length - 260);
    }
  }

  // Venus cloud band: dwell slowly inside the thick cloud layer.
  const bandLo = s.stage.targetAlt * MISSION.venusBandLo;
  const bandHi = s.stage.targetAlt * MISSION.venusBandHi;
  const wasInBand = s.inCloudBand;
  s.inCloudBand = cy >= bandLo && cy <= bandHi;
  if (s.inCloudBand && s.mainSpeed <= s.stage.speedCap * MISSION.venusSlowRatio) {
    s.bandSlowTime += dt;
  }
  if (s.stage.id === "venus" && s.inCloudBand && !wasInBand && cy > bandLo) {
    pilotSay(s, "cloudBand");
    pushEvent(s, "☁️", "雲層に入った！ゆっくり標本を採ろう", "cloudband");
  }

  // --- extra-course metrics ---
  if (s.stage.id === "asteroid") {
    const hasMagnet = cluster.some((b) => b.def.id === "magnet");
    const radius = hasMagnet ? MISSION.asteroidMagnetRadius : MISSION.asteroidRadius;
    s.collectionRadius = radius;
    MISSION.asteroidPoints.forEach((pt, i) => {
      if (s.collected[i]) return;
      const py = s.stage.targetAlt * pt.altRatio;
      if (Math.hypot(cx - pt.x, cy - py) <= radius) {
        s.collected[i] = true;
        const got = s.collected.filter(Boolean).length;
        showBanner(s, "🪨", `鉄の小惑星を回収！（${got}/3）`, 2.2);
        pushEvent(s, "🧲", `鉄の小惑星を回収した（${got}/3）`);
        s.sounds.push("milestone");
        pilotSay(s, "missionGood", true);
        burst(s, pt.x, py, ["#ffc93c", "#c9ced6", "#ffffff"], 36, 9, 1.1, 0.16, -2);
      }
    });
  }
  if (s.stage.id === "europa") {
    const lo = s.stage.targetAlt * MISSION.europaHotLo;
    const hi = s.stage.targetAlt * MISSION.europaHotHi;
    const was = s.inHotBand;
    s.inHotBand = cy >= lo && cy <= hi;
    if (s.inHotBand) {
      const hasFridge = cluster.some((b) => b.def.id === "fridge");
      s.heat += (hasFridge ? MISSION.europaFridgeRate : MISSION.europaHeatRate) * dt;
      if (!was) {
        pushEvent(s, "🔥", hasFridge ? "熱い帯に入った！冷蔵庫が標本を守ってる" : "熱い帯に入った！標本が温まってく…", "hotband");
        pilotSay(s, "hotBand");
      }
    }
  }
  if (s.stage.id === "titan") {
    const lo = s.stage.targetAlt * MISSION.titanBandLo;
    const hi = s.stage.targetAlt * MISSION.titanBandHi;
    const was = s.inHoverBand;
    s.inHoverBand = cy >= lo && cy <= hi;
    if (s.inHoverBand && s.mainSpeed <= s.stage.speedCap * MISSION.titanSlowRatio) {
      s.hoverTime += dt;
    }
    if (s.inHoverBand && !was) {
      pushEvent(s, "🌫️", "観測帯に入った！ゆっくり漂おう", "hoverband");
      pilotSay(s, "cloudBand");
    }
  }
  if (s.stage.id === "comet") {
    const wallAlt = s.stage.targetAlt * MISSION.cometWallRatio;
    if (s.wallCrossed !== true && s.prevMainY < wallAlt && cy >= wallAlt) {
      if (s.wallBroken || Math.abs(cx) > MISSION.cometWallHalfWidth) {
        s.wallCrossed = true;
        showBanner(s, "☄️", s.wallBroken ? "壊れた氷壁を通過！" : "氷壁を回り込んだ！", 2.4);
        pushEvent(s, "☄️", s.wallBroken ? "砕けた氷壁のすき間を通過した" : "氷壁の横を回り込んだ");
        s.sounds.push("milestone");
        pilotSay(s, "gatePass", true);
      } else {
        s.wallCrossed = false;
        // The wall is solid: the main body bounces off it.
        for (const b of cluster) {
          b.vy = -Math.abs(b.vy) * 0.14 - 6;
          b.vx *= 0.55;
          b.angVel += (Math.random() - 0.5) * 1.6;
        }
        s.shake = Math.min(1.2, s.shake + 0.5);
        showBanner(s, "🧊", "氷の壁に跳ね返された！", 2.6);
        pushEvent(s, "🧊", "氷の壁にぶつかって跳ね返された。壊すか回り込もう");
        s.sounds.push("thud");
        pilotSay(s, "gateMiss", true);
        burst(s, cx, wallAlt, ["#cfe8f7", "#ffffff", "#7ec8f7"], 44, 10, 1.2, 0.17, -4);
      }
    }
  }
  if (s.stage.id === "earthreturn" && s.mainReached && s.returnGatePassed === null) {
    const gateAlt = s.stage.targetAlt * MISSION.returnGateRatio;
    if (s.prevMainY > gateAlt && cy <= gateAlt) {
      s.returnSpeed = Math.abs(s.mainVy);
      s.catAtReturn = cluster.some((b) => b.def.id === "cat");
      s.returnGatePassed = s.returnSpeed <= MISSION.returnMaxSpeed && s.catAtReturn;
      s.missionClear = evaluateMission(s);
      if (s.missionClear) {
        showBanner(s, "🌍", "地球帰還成功！！", 3);
        pushEvent(s, "🌍", `帰還ゲートを穏やかに通過（${Math.round(s.returnSpeed)}m/s）`);
        s.sounds.push("fanfare");
        pilotSay(s, "dest", true);
      } else {
        showBanner(s, "⚠️", "帰還ゲートを速く通過…", 3);
        pushEvent(s, "⚠️", `帰還ゲート通過速度 ${Math.round(s.returnSpeed)}m/s${s.catAtReturn ? "" : "・ねこが離れてた"}`);
        pilotSay(s, "missionBad", true);
      }
      burst(s, cx, cy, ["#ffc93c", "#ff7bac", "#7ec8f7", "#b7f0c2", "#ffffff"], 110, 14, 1.7, 0.2, -2.5);
    }
  }

  // Saturn ring gate: a window at 70% altitude, offset sideways.
  const gateAlt = s.stage.targetAlt * MISSION.gateAltRatio;
  if (s.gatePassed === null && s.prevMainY < gateAlt && cy >= gateAlt) {
    s.gateX = cx;
    s.gatePassed = Math.abs(cx - MISSION.gateCenterX) <= MISSION.gateHalfWidth;
    if (s.stage.id === "saturn") {
      if (s.gatePassed) {
        showBanner(s, "🪐", "輪ゲート通過！", 2.4);
        pushEvent(s, "🪐", "輪のすき間をくぐった！");
        s.sounds.push("milestone");
        pilotSay(s, "gatePass", true);
      } else {
        showBanner(s, "🪐", "輪ゲートを外した…", 2.4);
        pushEvent(s, "🪐", "輪ゲートを外した。ミッション条件未達…");
        pilotSay(s, "gateMiss", true);
      }
    }
  }
  s.prevMainY = cy;

  // Announce mission conditions as they settle (achieved / violated),
  // once each, so the player learns mid-flight how the mission is going.
  if (!s.mainReached) {
    for (const check of missionChecks(s)) {
      if (check.id === "reach" || check.id === "gate" || check.id === "cat") continue;
      if (!check.settled) continue;
      const key = `${check.id}:${check.ok ? "ok" : "ng"}`;
      if (s.missionAnnounced[key]) continue;
      s.missionAnnounced[key] = true;
      if (check.ok) {
        pushEvent(s, "✅", `条件達成：${check.label}`);
        pilotSay(s, "missionGood");
      } else {
        pushEvent(s, "⚠️", `条件未達：${check.label}`);
        pilotSay(s, "missionBad", true);
      }
    }
  }

  // Main-body arrival: snapshot and judge the mission.
  if (!s.mainReached && top >= s.stage.targetAlt) {
    s.mainReached = true;
    s.reachTime = s.t;
    s.reachX = cx;
    s.reachSpeed = s.mainSpeed;
    s.reachTiltDeg = s.mainTiltDeg;
    s.catAtReach = cluster.some((b) => b.def.id === "cat");
    s.reachPartIds = [...new Set(cluster.map((b) => b.def.id))];
    s.missionClear = s.stage.id === "earthreturn" ? false : evaluateMission(s);
    s.sounds.push(s.missionClear ? "fanfare" : "milestone");
    s.flash = Math.min(1, s.flash + 0.5);
    if (s.stage.id === "earthreturn") {
      showBanner(s, "🌍", "最高点到達！帰還ゲートへ", 3);
      pushEvent(s, "🌍", "最高点に到達。穏やかに帰還ゲートへ");
      pilotSay(s, "missionGood", true);
    } else if (s.missionClear) {
      showBanner(s, s.stage.emoji, `${s.stage.group === "extra" ? s.stage.shortName : s.stage.name}ミッション制覇！！`, 3);
      pushEvent(s, s.stage.emoji, `${s.stage.name}到達＋ミッション達成！制覇！`);
      pilotSay(s, "dest", true);
    } else {
      showBanner(s, "⚠️", `${s.stage.name}到達…でもミッション未達`, 3);
      pushEvent(s, "⚠️", "到達したが未制覇。条件が足りない");
      pilotSay(s, "missionBad", true);
    }
    burst(s, cx, top, ["#ffc93c", "#ff7bac", "#7ec8f7", "#b7f0c2", "#ffffff"], 130, 15, 1.8, 0.2, -2.5);
  }
}

function heroBody(s: FlightState): Body | undefined {
  let best: Body | undefined;
  for (const b of s.bodies) {
    if (b.gone) continue;
    if (!best || b.y > best.y) best = b;
  }
  return best;
}

function stepPhysics(s: FlightState, h: number) {
  const alive = s.bodies.filter((b) => !b.gone);
  // Cluster centroid (for thrust torque): mass-weighted over alive parts.
  let cx = 0, cy = 0, cm = 0;
  for (const b of alive) { cx += b.x * b.mass; cy += b.y * b.mass; cm += b.mass; }
  if (cm > 0) { cx /= cm; cy /= cm; }

  // Magnet attraction: loose iron-ish parts within reach get pulled in.
  const magnetFx = new Map<number, number>();
  const magnetFy = new Map<number, number>();
  for (const m of alive) {
    if (m.def.id !== "magnet") continue;
    for (const o of alive) {
      if (o.id === m.id) continue;
      const dx = m.x - o.x;
      const dy = m.y - o.y;
      const dist = Math.hypot(dx, dy);
      if (dist < 1.3 || dist > 7) continue;
      const pull = 240 * (1 - dist / 7);
      magnetFx.set(o.id, (magnetFx.get(o.id) ?? 0) + (dx / dist) * pull);
      magnetFy.set(o.id, (magnetFy.get(o.id) ?? 0) + (dy / dist) * pull);
    }
  }

  for (const b of alive) {
    let fx = magnetFx.get(b.id) ?? 0;
    let fy = -GRAVITY * b.mass + (magnetFy.get(b.id) ?? 0); // gravity: down, always
    let torque = 0;
    b.thrusting = false;

    const faultActive = s.t < b.faultUntil;
    if (s.ignited && b.def.thrust > 0 && b.fuel > 0) {
      let thrust = b.def.thrust;
      let burnRate = 1;
      if (faultActive && b.faultKind === "runaway") thrust *= 2.6;
      if (faultActive && b.faultKind === "sputter") {
        thrust *= Math.max(0, Math.sin(s.t * 22 + b.seed)) * 0.45;
      }
      if (faultActive && b.faultKind === "leak") burnRate = 4;
      if (faultActive && b.faultKind === "reverse") thrust *= -1;
      b.fuel -= h * burnRate;
      // Fuel mass burns off: engines get lighter as they burn.
      if (b.maxFuel > 0) {
        const frac = Math.max(0, b.fuel / b.maxFuel);
        b.mass = b.baseMass * (0.45 + 0.55 * frac);
      }
      const theta = b.angle - (b.dir * Math.PI) / 2 + Math.sin(s.t * 11 + b.seed) * 0.012 + (hash(b.seed * 3.7) - 0.5) * 0.075;
      torque += Math.sin(s.t * 13.7 + b.seed * 2.3) * thrust * 0.0024 * b.mass * s.vibrationScale;
      const tx = -Math.sin(theta);
      const ty = Math.cos(theta);
      fx += tx * thrust;
      fy += ty * thrust;
      torque += ((b.x - cx) * ty - (b.y - cy) * tx) * thrust * 0.03;
      b.thrusting = thrust > 10;
      if (b.def.id === "fan") {
        torque += Math.sin(s.t * 7 + b.seed) * 2.0 * b.mass; // fan wobble
      }
      // Exhaust: a bright flame core, then billowing smoke behind it.
      if (b.thrusting) {
        const runaway = faultActive && b.faultKind === "runaway";
        if (Math.random() < 0.92) {
          const spread = (Math.random() - 0.5) * 0.5;
          s.particles.push({
            x: b.x - tx * 0.6 + spread * ty, y: b.y - ty * 0.6 - spread * tx,
            vx: -tx * (9 + Math.random() * 8) + b.vx * 0.35,
            vy: -ty * (9 + Math.random() * 8) + b.vy * 0.35,
            life: 0.4, maxLife: 0.4,
            size: (0.16 + Math.random() * 0.16) * (runaway ? 1.5 : 1),
            color: b.def.id === "fan" || b.def.id === "propeller"
              ? "#dff4ff"
              : ["#ffffff", "#ffdf6b", "#ff8a3c"][Math.floor(Math.random() * 3)] ?? "#fff",
            gravity: 1.5, shape: 2, rot: 0, vr: 0,
            grow: 0.25, drag: 0.4, alphaMul: 0.95,
          });
        }
        if (b.def.id !== "fan" && b.def.id !== "propeller" && Math.random() < 0.34) {
          puff(s, b.x - tx * 1.15, b.y - ty * 1.15,
            -tx * (3.5 + Math.random() * 3) + b.vx * 0.45,
            -ty * (3.5 + Math.random() * 3) + b.vy * 0.45,
            s.heroAlt < 120 ? "#d8dee9" : "#aeb8c8", 0.42, 1.5);
        }
        // Near the ground the exhaust blasts dust sideways along the pad.
        if (b.y < 13 && ty > 0.3 && Math.random() < 0.6) {
          const side = Math.random() < 0.5 ? -1 : 1;
          puff(s, b.x + side * (0.8 + Math.random() * 2.4), 0.3,
            side * (5 + Math.random() * 7), 0.5 + Math.random() * 1.4,
            "#cbb896", 0.55, 1.7);
        }
      }
      if (b.fuel <= 0) {
        b.fuel = 0;
        if (b.def.id === "firework") {
          // Delayed burst: the higher the row it was placed in, the
          // longer the fuse — placement is the timing control.
          b.explodeAt = s.t + (ROWS - 1 - b.cellY) * 4 + Math.random() * 0.6;
          pushEvent(s, "🎆", "花火が燃え尽きた…導火線が燃えてる", "hanabi-fuse");
          continue;
        }
        pushEvent(s, "🪫", `${b.def.name}の燃料が切れた`, "fuelout");
        pilotSay(s, "fuelout");
      }
    }

    if (b.def.lift > 0) {
      fy += b.def.lift * b.shrink;
      if (s.ignited && b.y > b.popAlt) {
        popBalloon(s, b, "風船が割れた！");
        continue;
      }
    }
    if (b.def.id === "wing") {
      const speed = Math.hypot(b.vx, b.vy);
      // Wing lift needs air: it fades as the sky thins with altitude
      // (like drag below), so a wing torn off in an accident glides and
      // settles instead of climbing forever on its own. The stabilising
      // torque stays, so wings still steady the rocket at any height.
      const airDensity = Math.max(0.04, Math.exp(-Math.max(0, b.y) / 3800));
      fy += Math.min(70, speed * 2.4) * airDensity;
      torque += -Math.sin(b.angle) * Math.min(5, 1.6 + speed * 0.04) * 0.55 * b.mass * 1.7;
    }
    if (b.def.id === "parachute" && s.ignited && b.vy < -6) {
      // Opens only while falling; thinner air up high means it bites
      // harder as you descend. Two canopies ≈ a gentle return.
      if (!b.parachuteOpen) {
        b.parachuteOpen = true;
        pushEvent(s, "🪂", "パラシュートが開いた！", "parachute");
        pilotSay(s, "parachute");
        s.sounds.push("whoosh");
      }
      const rho = Math.max(0.45, Math.exp(-Math.max(0, b.y) / 6000));
      fy += Math.min(1100, -b.vy * 18) * rho;
      fx -= b.vx * 4 * rho;
    }
    if (b.def.id === "gyro") {
      // Gyro: resists spin and nudges the body back upright.
      torque -= b.angVel * b.mass * 2.6;
      torque += -Math.sin(b.angle) * b.mass * 4.2;
    }
    if (b.def.id === "weight") {
      // Ballast pendulum: a weight low in the frame pulls the rocket
      // upright; the same weight high in the frame makes it tippy.
      const lowFactor = Math.max(-1, Math.min(1.25, (b.cellY - 4) / 4));
      torque += -Math.sin(b.angle) * b.mass * 1.5 * lowFactor;
      torque -= b.angVel * b.mass * 0.35;
    }
    if (b.def.id === "umbrella" && s.ignited && b.vy < -4) {
      // Umbrella: opens while falling like a parachute, but its tilted
      // canopy converts descent into sideways glide (dir picks the side;
      // up/down glide toward the lean). Thinner air up high bites less.
      if (!b.umbrellaOpen) {
        b.umbrellaOpen = true;
        pushEvent(s, "☂️", "傘が開いて横へ滑りはじめた！", "umbrella");
        pilotSay(s, "umbrella");
        s.sounds.push("whoosh");
      }
      const rho = Math.max(0.4, Math.exp(-Math.max(0, b.y) / 6000));
      fy += Math.min(780, -b.vy * 13) * rho;
      const glideDir = b.dir === 1 ? 1 : b.dir === 3 ? -1 : (Math.sin(b.angle) >= 0 ? -1 : 1);
      fx += glideDir * 190 * rho;
      fx -= b.vx * 1.6 * rho;
      torque += -Math.sin(b.angle) * b.mass * 1.8;
    } else if (b.def.id === "umbrella" && b.vy >= -1) {
      b.umbrellaOpen = false;
    }
    if (b.def.id === "mainspring" && s.ignited && b.mainspringAt > 0 && s.t >= b.mainspringAt) {
      // The wound spring unwinds over ~2.5s, twisting the whole frame.
      // Dir right/up winds clockwise, left/down counter-clockwise.
      if (!b.mainspringDone) {
        b.mainspringDone = true;
        s.mainspringReleased += 1;
        pushEvent(s, "⚙️", "ぜんまいがほどけて回りはじめた！", "mainspring");
        pilotSay(s, "mainspring", true);
        s.sounds.push("clank");
      }
      if (s.t < b.mainspringAt + 5) {
        const sign = b.dir === 1 || b.dir === 0 ? -1 : 1; // physics angle is CCW+
        torque += sign * b.mass * 170;
      }
    }
    if (b.def.id === "wheel" && b.grounded && s.ignited) {
      // Wheel drive + landing-gear stability: rolls the rocket along
      // the ground in its facing direction while the gear keeps the
      // frame upright, so a heavy rocket can taxi and then lift off
      // instead of tipping over and skidding sideways.
      const theta = b.angle - (b.dir * Math.PI) / 2;
      fx += -Math.sin(theta) * 900;
      // Rolling lift (ground effect): a fast taxi starts to float,
      // so a rocket too heavy to lift straight up can still take off
      // after a proper roll.
      fy += Math.min(650, Math.abs(b.vx) * 34);
      torque += -Math.sin(b.angle) * b.mass * 9;
      torque -= b.angVel * b.mass * 1.2;
      b.angVel -= h * 6;
    }
    if (b.def.id === "firework" && b.explodeAt > 0 && s.t >= b.explodeAt) {
      explode(s, b, 950, 7.5, "花火が弾けた！");
      continue;
    }
    if (b.def.id === "dynamite" && b.fuse > 0) {
      b.fuse -= h;
      if (b.fuse <= 0) {
        explode(s, b, 1600, 9.5, "ダイナマイト大爆発！");
        continue;
      }
    }

    // Weathervane effect: airflow nudges parts toward the direction of
    // travel. Noses and wings make it stronger; it never fully tames a
    // badly balanced rocket.
    const airSpeed = Math.hypot(b.vx, b.vy);
    if (airSpeed > 12) {
      const desired = -Math.atan2(b.vx, Math.abs(b.vy) + 4);
      let da = (desired - b.angle) % (Math.PI * 2);
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      torque += Math.sin(da) * Math.min(3.2 * (s.stage.speedCap / 235), airSpeed * 0.02) * s.aeroStability * 0.55 * b.mass;
    }

    // Air drag (thins with altitude, like the real sky).
    const rho = Math.max(0.04, Math.exp(-Math.max(0, b.y) / 1900));
    const speed = Math.hypot(b.vx, b.vy);
    const dragK = b.def.drag * s.dragMul * rho * speed * 0.72;
    fx -= dragK * b.vx;
    fy -= dragK * b.vy;

    torque -= b.angVel * b.mass * 0.55 * 1.15; // rotational air damping
    b.vx += (fx / b.mass) * h;
    b.vy += (fy / b.mass) * h;
    const inertia = b.mass * 0.55;
    b.angVel += (torque / inertia) * h;
    b.angVel *= 1 - 0.38 * h;
    b.angVel = Math.max(-7, Math.min(7, b.angVel));
    const spd = Math.hypot(b.vx, b.vy);
    const cap = s.stage.speedCap;
    if (spd > cap) { b.vx *= cap / spd; b.vy *= cap / spd; }
    b.x += b.vx * h;
    b.y += b.vy * h;
    b.angle += b.angVel * h;
  }

  // Mean spin = how much "the rocket" is rotating.
  if (alive.length && s.ignited) {
    for (const b of alive) b.spinAccum += b.angVel * h;
    s.rotations = Math.max(
      s.rotations,
      ...alive.map((b) => Math.abs(b.spinAccum) / (Math.PI * 2)),
    );
  }

  // Joint constraints (position based, a few iterations).
  for (let iter = 0; iter < 3; iter++) {
    for (const j of s.joints) {
      if (j.broken) continue;
      const a = s.bodies[j.a];
      const b = s.bodies[j.b];
      if (!a || !b || a.gone || b.gone) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.max(0.05, Math.hypot(dx, dy));
      const diff = (dist - j.rest) / dist;
      const wa = 1 / a.mass;
      const wb = 1 / b.mass;
      const corr = diff * j.stiffness;
      a.x += dx * corr * (wa / (wa + wb));
      a.y += dy * corr * (wa / (wa + wb));
      b.x -= dx * corr * (wb / (wa + wb));
      b.y -= dy * corr * (wb / (wa + wb));
      // Weak angle alignment: parts try to stay in formation, then give up.
      let da = (b.angle - a.angle - j.angleDiff) % (Math.PI * 2);
      if (da > Math.PI) da -= Math.PI * 2;
      if (da < -Math.PI) da += Math.PI * 2;
      const align = da * 0.1 * j.stiffness;
      a.angle += align;
      b.angle -= align;
    }
  }
  // Damp relative velocity along each joint so the structure settles
  // instead of oscillating forever.
  for (const j of s.joints) {
    if (j.broken) continue;
    const a = s.bodies[j.a];
    const b = s.bodies[j.b];
    if (!a || !b || a.gone || b.gone) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.max(0.05, Math.hypot(dx, dy));
    const nx = dx / dist;
    const ny = dy / dist;
    const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
    const damp = rel * 0.16;
    const wa = 1 / a.mass;
    const wb = 1 / b.mass;
    a.vx += nx * damp * (wa / (wa + wb));
    a.vy += ny * damp * (wa / (wa + wb));
    b.vx -= nx * damp * (wb / (wa + wb));
    b.vy -= ny * damp * (wb / (wa + wb));
  }
  // Rubber cords pull stretched parts back together (elastic force),
  // and joint stretch peaks are recorded for hero-condition judging.
  for (const j of s.joints) {
    if (j.broken) continue;
    const a = s.bodies[j.a];
    const b = s.bodies[j.b];
    if (!a || !b || a.gone || b.gone) continue;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.max(0.05, Math.hypot(dx, dy));
    const stretch = dist / j.rest;
    if (j.kind === "rubber") {
      s.rubberStretchMax = Math.max(s.rubberStretchMax, stretch);
      if (stretch > 1.25) {
        const pull = Math.min(900, (dist - j.rest) * 260);
        const nx = dx / dist;
        const ny = dy / dist;
        a.vx += (nx * pull * h) / a.mass;
        a.vy += (ny * pull * h) / a.mass;
        b.vx -= (nx * pull * h) / b.mass;
        b.vy -= (ny * pull * h) / b.mass;
      }
    } else if (j.kind === "spring") {
      s.springStretchMax = Math.max(s.springStretchMax, stretch);
    } else if (j.kind === "bolt") {
      s.boltStretchMax = Math.max(s.boltStretchMax, stretch);
    }
  }
  // Joint breaking under stretch.
  for (const j of s.joints) {
    if (j.broken) continue;
    const a = s.bodies[j.a];
    const b = s.bodies[j.b];
    if (!a || !b || a.gone || b.gone) continue;
    const dist = Math.hypot(b.x - a.x, b.y - a.y);
    if (dist > j.rest * j.breakStretch) {
      j.broken = true;
      s.detachments += 1;
      s.sounds.push("clank");
      const mx = (a.x + b.x) / 2;
      const my = (a.y + b.y) / 2;
      burst(s, mx, my, ["#ffffff", "#ffdf6b", "#c9ced6", "#8a4b2a"], 16, 7, 0.6, 0.12);
      puff(s, mx, my, (a.vx + b.vx) / 2 * 0.5, (a.vy + b.vy) / 2 * 0.5, "#d8dee9", 0.4, 1.0);
      pushEvent(s, "🧩", "パーツがちぎれた！", "detach");
      pilotSay(s, "detach");
    }
  }

  // Part-part collisions (circle approximation). Numeric joint keys and a
  // bounding-box early-out keep this O(pairs) check cheap on phones; the
  // physics result is identical to checking every pair's distance.
  const jointed = new Set<number>();
  for (const j of s.joints) if (!j.broken) jointed.add(j.a * 1000 + j.b);
  const minDist = 0.92;
  for (let i = 0; i < alive.length; i++) {
    for (let k = i + 1; k < alive.length; k++) {
      const a = alive[i]!;
      const b = alive[k]!;
      if (a.gone || b.gone) continue;
      const dx = b.x - a.x;
      if (dx >= minDist || dx <= -minDist) continue;
      const dy = b.y - a.y;
      if (dy >= minDist || dy <= -minDist) continue;
      if (jointed.has(a.id * 1000 + b.id) || jointed.has(b.id * 1000 + a.id)) continue;
      const dist = Math.hypot(dx, dy);
      if (dist === 0 || dist >= minDist) continue;
      const nx = dx / dist;
      const ny = dy / dist;
      const overlap = (minDist - dist) / 2;
      a.x -= nx * overlap; a.y -= ny * overlap;
      b.x += nx * overlap; b.y += ny * overlap;
      const rel = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (rel < 0) {
        const impulse = (-rel * 0.55) / (1 / a.mass + 1 / b.mass);
        a.vx -= (impulse / a.mass) * nx; a.vy -= (impulse / a.mass) * ny;
        b.vx += (impulse / b.mass) * nx; b.vy += (impulse / b.mass) * ny;
        a.angVel += (Math.random() - 0.5) * Math.abs(rel) * 0.12;
        b.angVel += (Math.random() - 0.5) * Math.abs(rel) * 0.12;
        if (Math.abs(rel) > 9) impactDamage(s, a, Math.abs(rel));
        if (Math.abs(rel) > 9) impactDamage(s, b, Math.abs(rel));
      }
    }
  }

  // Ground. Friction is rate-based: bare parts scrape to a halt, but a
  // cluster standing on wheels rolls freely — that difference is the
  // wheel's whole job (taxi, rolling takeoff, cushioned landing).
  const rollingIds = new Set<number>();
  {
    const groundedWheels = alive.filter((b) => !b.gone && b.def.id === "wheel" && b.y < 0.62);
    if (groundedWheels.length > 0) {
      const queue = groundedWheels.map((b) => b.id);
      for (const id of queue) rollingIds.add(id);
      while (queue.length > 0) {
        const id = queue.pop()!;
        for (const j of s.joints) {
          if (j.broken) continue;
          const other = j.a === id ? j.b : j.b === id ? j.a : -1;
          if (other >= 0 && !rollingIds.has(other)) {
            const ob = s.bodies[other];
            if (ob && !ob.gone) { rollingIds.add(other); queue.push(other); }
          }
        }
      }
    }
  }
  for (const b of alive) {
    if (b.gone) continue;
    b.grounded = false;
    if (b.y < 0.5) {
      const impact = -b.vy;
      b.y = 0.5;
      if (impact > 3) {
        b.vy = impact * b.def.restitution;
        if (b.def.id === "spring") { b.vy += 5.5; if (s.ignited) s.springBounces += 1; }
        if (b.def.id === "duck" && s.ignited) s.duckBounces += 1;
        if (b.def.id === "wheel" && s.ignited) {
          s.wheelImpactMax = Math.max(s.wheelImpactMax, impact);
        }
        b.angVel += (Math.random() - 0.5) * impact * 0.35;
        burst(s, b.x, 0.15, ["#b9a888", "#8fbf6f"], 6, 3.4, 0.55, 0.12);
        if (b.def.id === "duck") s.sounds.push("squeak");
        if (b.def.id === "fridge" && impact > 7) {
          pushEvent(s, "🧊", "冷蔵庫が地面にめり込んだ", "fridge");
          s.shake = Math.min(1, s.shake + 0.35);
          s.sounds.push("thud");
        }
        impactDamage(s, b, impact);
      } else {
        b.vy = Math.max(0, b.vy);
      }
      const rolling = rollingIds.has(b.id);
      b.vx *= Math.max(0, 1 - (rolling ? 0.16 : 3.2) * h);
      b.angVel *= Math.max(0, 1 - (rolling ? 1.2 : 5) * h);
      if (!rolling && Math.hypot(b.vx, b.vy) < 0.7) { b.vx *= 0.4; b.angVel *= 0.4; }
      b.grounded = true;
    }
    if (b.y > s.maxAlt && s.ignited) { s.maxAlt = b.y; s.maxAltAt = s.t; }
    if (s.ignited && b.y >= s.stage.targetAlt && !s.reachedTarget) {
      // Some part reached the altitude. Mission judgement waits for the
      // main body (see updateMainMetrics): a detached fragment alone
      // does not deliver the mission.
      s.reachedTarget = true;
      s.flash = Math.min(1, s.flash + 0.5);
      shockwave(s, b.x, b.y, "255,201,60");
      burst(s, b.x, b.y, ["#ffc93c", "#ff7bac", "#7ec8f7", "#b7f0c2", "#ffffff"], 130, 15, 1.8, 0.2, -2.5);
    }
  }
  if (s.ignited && s.thrustEndAt < 0 &&
      s.bodies.every((b) => b.gone || b.def.thrust === 0 || b.fuel <= 0)) {
    s.thrustEndAt = s.t;
  }
  const hero = heroBody(s);
  s.heroAlt = hero ? Math.max(0, hero.y) : 0;
  s.heroSpeed = hero ? Math.hypot(hero.vx, hero.vy) : 0;
  s.heroVx = hero ? hero.vx : 0;
  s.heroVy = hero ? hero.vy : 0;
  let thrustSum = 0;
  let spin = 0;
  for (const b of s.bodies) {
    if (b.gone) continue;
    if (b.thrusting) {
      thrustSum += b.def.thrust * (s.t < b.faultUntil && b.faultKind === "runaway" ? 2.2 : 1);
    }
    spin = Math.max(spin, Math.abs(b.angVel));
  }
  s.thrustLevel = Math.min(1.35, thrustSum / 950);
  s.spinRate = spin;
}

function impactDamage(s: FlightState, b: Body, impact: number) {
  if (b.gone || !s.ignited) return;
  // Launch-pad jostling does not set off explosives: fireworks and
  // dynamite only burst from impact once properly airborne. (Without
  // this, a firework strapped into the frame exploded on the pad from
  // neighbour collisions before its fuse ever mattered.)
  if ((b.def.id === "firework" || b.def.id === "dynamite") && s.t < 2.5) return;
  // Wheels cushion nearby landings: fragile parts survive harder hits
  // when a wheel is close enough to take the shock.
  const cushioned = s.bodies.some(
    (o) => !o.gone && o.def.id === "wheel" && Math.hypot(o.x - b.x, o.y - b.y) < 4,
  );
  const mul = cushioned ? 1.7 : 1;
  if (b.def.id === "balloon" && impact > 6.5 * mul) popBalloon(s, b, "風船がぶつかって割れた！");
  else if (b.def.id === "melon" && impact > 7.5 * mul) splatMelon(s, b);
  else if (b.def.id === "dynamite" && impact > 8.5 * mul) explode(s, b, 1600, 9.5, "ダイナマイトが衝撃で爆発！");
  else if (b.def.id === "cat" && impact > 8) {
    s.sounds.push("meow");
    pilotSay(s, "bonk", true);
    pushEvent(s, "🐱", "ねこ「にゃっ！？」", "catbonk");
  }
}

function updateCamera(s: FlightState, dt: number) {
  const alive = s.bodies.filter((b) => !b.gone);
  if (!alive.length) return;
  // Follow one connected cluster (chosen below); detached parts are on their own.
  const parent = new Map<number, number>();
  const find = (id: number): number => {
    let root = id;
    while ((parent.get(root) ?? root) !== root) root = parent.get(root) ?? root;
    return root;
  };
  for (const b of alive) parent.set(b.id, b.id);
  for (const j of s.joints) {
    if (j.broken) continue;
    const a = s.bodies[j.a];
    const b = s.bodies[j.b];
    if (!a || !b || a.gone || b.gone) continue;
    parent.set(find(a.id), find(b.id));
  }
  const clusters = new Map<number, Body[]>();
  for (const b of alive) {
    const root = find(b.id);
    const list = clusters.get(root) ?? [];
    list.push(b);
    clusters.set(root, list);
  }
  // Pick the cluster that IS the flight. Mass alone is not enough: a heavy
  // wreck sitting on the ground must not keep the camera while a lighter,
  // thrusting part of the rocket soars away (and vice versa, a lone wing
  // that tore off must not steal the camera from the main body). Altitude,
  // upward speed and active thrust count, settled wreckage is penalised,
  // and the current subject gets a stickiness bonus so the camera does not
  // flip-flop between fragments.
  let main: Body[] = alive;
  const candidates: { list: Body[]; score: number; settled: boolean; top: number }[] = [];
  for (const list of clusters.values()) {
    let mass = 0, top = -Infinity, vySum = 0, speedSum = 0;
    let thrusting = false;
    for (const b of list) {
      mass += b.mass;
      top = Math.max(top, b.y);
      vySum += b.vy * b.mass;
      speedSum += Math.hypot(b.vx, b.vy) * b.mass;
      if (b.thrusting) thrusting = true;
    }
    const avgVy = mass > 0 ? vySum / mass : 0;
    const avgSpeed = mass > 0 ? speedSum / mass : 0;
    const settledWreck = s.ignited && top < 2.5 && avgSpeed < 3;
    let score = mass
      + (thrusting ? 26 : 0)
      + Math.min(46, Math.max(0, top) * 0.03)
      + Math.min(22, Math.max(0, avgVy) * 0.16)
      - (settledWreck ? 30 : 0);
    if (list.some((b) => b.id === s.camSubjectId)) score += 16;
    candidates.push({ list, score, settled: settledWreck, top });
  }
  // A settled wreck never keeps the camera while something else is still
  // flying high — the flight is up there, not in the wreckage. (While the
  // main body itself is airborne this does not apply, so a lone balloon
  // that tore off cannot steal the camera from the rocket.)
  const somethingFlying = candidates.some((c) => !c.settled && c.top > 50);
  let bestScore = -Infinity;
  for (const c of candidates) {
    const score = somethingFlying && c.settled ? c.score - 1000 : c.score;
    if (score > bestScore) { bestScore = score; main = c.list; }
  }
  // Remember the heaviest part of the subject: if the cluster later splits,
  // stickiness follows the fragment that kept the main body.
  let subject = main[0];
  for (const b of main) if (!subject || b.mass > subject.mass) subject = b;
  if (subject) s.camSubjectId = subject.id;

  let cx = 0, cy = 0, cm = 0, vxSum = 0, vySum = 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let speed = 0;
  for (const b of main) {
    cx += b.x * b.mass; cy += b.y * b.mass; cm += b.mass;
    vxSum += b.vx * b.mass; vySum += b.vy * b.mass;
    minX = Math.min(minX, b.x); maxX = Math.max(maxX, b.x);
    minY = Math.min(minY, b.y); maxY = Math.max(maxY, b.y);
    speed = Math.max(speed, Math.hypot(b.vx, b.vy));
  }
  cx /= cm; cy /= cm;
  const avgVx = vxSum / cm;
  const avgVy = vySum / cm;
  const spread = Math.max(maxX - minX, maxY - minY);
  // Close and dramatic at the pad, pulling back as speed builds. The
  // hard clamp below still guarantees the followed cluster stays in frame.
  const viewMeters = Math.min(46, Math.max(13, 9.5 + spread * 0.95 + speed * 0.13));
  const targetScale = s.viewH / viewMeters;
  // Look-ahead must stay a small fraction of the visible height. The old
  // unbounded vy * 0.35 put the camera ~80 m ahead of a rocket doing
  // 235 m/s while the screen only showed ~68 m — the rocket fell out of
  // the bottom of the frame and the camera flew on alone.
  const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
  const viewWidthMeters = viewMeters * (s.viewW / Math.max(1, s.viewH));
  const targetX = cx + clamp(avgVx * 0.12, -viewWidthMeters * 0.16, viewWidthMeters * 0.16);
  const targetY = Math.max(
    viewMeters * 0.32,
    cy + clamp(avgVy * 0.14, -viewMeters * 0.16, viewMeters * 0.16),
  );
  const k = 1 - Math.pow(0.0018, dt); // smooth follow
  s.camX += (targetX - s.camX) * k;
  s.camY += (targetY - s.camY) * k;
  // Zoom out fast when speed demands it, zoom back in gently.
  const scaleRate = targetScale < s.scale ? 7 : 2.4;
  s.scale += (targetScale - s.scale) * Math.min(1, dt * scaleRate);
  // Hard guarantee, whatever the smoothing lag: the followed cluster stays
  // inside the frame. If the whole cluster fits, keep all of it in view;
  // otherwise keep its centre in the middle band of the screen.
  const viewHM = s.viewH / s.scale;
  const viewWM = s.viewW / s.scale;
  if (maxY - minY <= viewHM * 0.84) {
    s.camY = clamp(s.camY, maxY - viewHM * 0.42, minY + viewHM * 0.42);
  } else {
    s.camY = clamp(s.camY, cy - viewHM * 0.3, cy + viewHM * 0.3);
  }
  if (maxX - minX <= viewWM * 0.88) {
    s.camX = clamp(s.camX, maxX - viewWM * 0.44, minX + viewWM * 0.44);
  } else {
    s.camX = clamp(s.camX, cx - viewWM * 0.32, cx + viewWM * 0.32);
  }
}

// ---------------------------------------------------------------- drawing

function lerp(a: number, b: number, t: number) { return a + (b - a) * t; }
function mixColor(c1: [number, number, number], c2: [number, number, number], t: number): string {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))})`;
}
const SKY: [number, [number, number, number], [number, number, number]][] = [
  [0, [126, 200, 247], [223, 244, 255]],
  [0.25, [58, 111, 216], [150, 200, 245]],
  [0.58, [27, 42, 107], [70, 90, 170]],
  [1, [5, 7, 31], [24, 28, 66]],
];
function skyColors(ratio: number): [string, string] {
  const alt = ratio;
  for (let i = 0; i < SKY.length - 1; i++) {
    const a = SKY[i]!;
    const b = SKY[i + 1]!;
    if (alt <= b[0]) {
      const t = Math.max(0, Math.min(1, (alt - a[0]) / (b[0] - a[0])));
      return [mixColor(a[1], b[1], t), mixColor(a[2], b[2], t)];
    }
  }
  const last = SKY[SKY.length - 1]!;
  return [mixColor(last[1], last[1], 0), mixColor(last[2], last[2], 0)];
}

function hash(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

export function drawFlight(ctx: CanvasRenderingContext2D, s: FlightState) {
  const w = s.viewW;
  const h = s.viewH;
  const scale = s.scale;
  const shakeX = (Math.random() - 0.5) * s.shake * 14;
  const shakeY = (Math.random() - 0.5) * s.shake * 14;
  const toX = (x: number) => w / 2 + (x - s.camX) * scale + shakeX;
  const toY = (y: number) => h / 2 - (y - s.camY) * scale + shakeY;

  const [top, bottom] = skyColors(Math.max(0, s.camY) / s.stage.targetAlt);
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, top);
  grad.addColorStop(1, bottom);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Stars fade in with altitude and drift slowly (far parallax layer),
  // twinkling a little so high altitude feels alive, not flat.
  const starAlpha = Math.max(0, Math.min(1, (s.camY / s.stage.targetAlt - 0.15) / 0.33));
  if (starAlpha > 0) {
    const cell = 84;
    const par = 0.16;
    const offX = s.camX * scale * par;
    const offY = s.camY * scale * par;
    const startI = Math.floor((offX - w / 2) / cell);
    const startJ = Math.floor((offY - h / 2) / cell);
    for (let i = startI; i < startI + w / cell + 2; i++) {
      for (let j = startJ; j < startJ + h / cell + 2; j++) {
        const r1 = hash(i * 31 + j * 57);
        const r2 = hash(i * 91 + j * 13);
        if (r1 < 0.42) continue;
        const twinkle = 0.65 + 0.35 * Math.sin(s.wallT * (1.5 + r2 * 2.5) + r1 * 20);
        ctx.fillStyle = `rgba(255,255,255,${(starAlpha * twinkle).toFixed(3)})`;
        const sx = i * cell + r1 * cell - (offX - w / 2);
        const sy = h - (j * cell + r2 * cell - (offY - h / 2));
        ctx.beginPath();
        ctx.arc(sx, sy, r1 > 0.92 ? 2.3 : 1.25, 0, Math.PI * 2);
        ctx.fill();
        if (r1 > 0.96) {
          ctx.strokeStyle = `rgba(255,255,255,${(starAlpha * 0.55 * twinkle).toFixed(3)})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(sx - 6, sy); ctx.lineTo(sx + 6, sy);
          ctx.moveTo(sx, sy - 6); ctx.lineTo(sx, sy + 6);
          ctx.stroke();
        }
      }
    }
  }

  // Clouds in two parallax layers (only in the lower sky): a far, faint
  // layer that drifts slowly and a near layer that rushes past, so climbing
  // through them reads as real speed.
  if (s.camY < s.stage.targetAlt * 0.57) {
    const band = 170;
    for (const layer of [
      { par: 0.42, alpha: 0.4, sizeMul: 1.5, seedOff: 500 },
      { par: 0.85, alpha: 0.88, sizeMul: 1, seedOff: 0 },
    ]) {
      ctx.fillStyle = `rgba(255,255,255,${layer.alpha})`;
      const firstBand = Math.max(0, Math.floor((s.camY - (h / scale) / layer.par) / band));
      const lastBand = Math.ceil((s.camY + (h / scale) / layer.par) / band);
      for (let b = firstBand; b <= lastBand; b++) {
        if (b === 0) continue;
        const cy = b * band + hash(b * 7 + layer.seedOff) * 60;
        if (cy > s.stage.targetAlt * 0.48) continue;
        for (let k = 0; k < 3; k++) {
          const cx = (hash(b * 13 + k * 29 + layer.seedOff) - 0.5) * 260 + (k - 1) * 60;
          const sx = w / 2 + (cx - s.camX) * scale * layer.par + shakeX;
          const sy = h / 2 - (cy - s.camY) * scale * layer.par + shakeY;
          if (sx < -220 || sx > w + 220 || sy < -110 || sy > h + 110) continue;
          const cw = scale * (7 + hash(b + k + layer.seedOff) * 6) * layer.sizeMul;
          ctx.beginPath();
          ctx.ellipse(sx, sy, cw, cw * 0.32, 0, 0, Math.PI * 2);
          ctx.ellipse(sx - cw * 0.4, sy + cw * 0.08, cw * 0.55, cw * 0.24, 0, 0, Math.PI * 2);
          ctx.ellipse(sx + cw * 0.42, sy + cw * 0.06, cw * 0.6, cw * 0.26, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  // Altitude marker lines, spaced to suit the stage distance.
  const markStep = [250, 500, 1000, 2000, 2500, 5000, 10000]
    .find((step) => s.stage.targetAlt / step <= 14) ?? 10000;
  ctx.font = `700 ${Math.max(11, Math.min(14, scale * 0.42))}px system-ui, sans-serif`;
  const firstMark = Math.max(markStep, Math.floor((s.camY - h / scale / 2) / markStep) * markStep);
  for (let alt = firstMark; alt <= s.camY + h / scale / 2 + markStep; alt += markStep) {
    if (alt >= s.stage.targetAlt) continue;
    const sy = toY(alt);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    ctx.setLineDash([7, 7]);
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(w, sy);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,255,255,0.8)";
    ctx.fillText(`${alt.toLocaleString()}m`, 10, sy - 6);
  }

  // Mission scenery: the Venus cloud layer to dwell in, Saturn's ring
  // gate to thread, and lateral guide lines for Mars / Neptune. Drawn in
  // world coordinates so the player can see the condition coming.
  if (s.stage.id === "venus") {
    const loY = toY(s.stage.targetAlt * MISSION.venusBandLo);
    const hiY = toY(s.stage.targetAlt * MISSION.venusBandHi);
    if (hiY < h + 60 && loY > -60) {
      ctx.fillStyle = s.inCloudBand ? "rgba(255,214,120,0.30)" : "rgba(255,214,120,0.16)";
      ctx.fillRect(0, hiY, w, loY - hiY);
      ctx.strokeStyle = "rgba(255,201,60,0.85)";
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 7]);
      for (const yy of [loY, hiY]) {
        ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke();
      }
      ctx.setLineDash([]);
      ctx.fillStyle = "#ffe9b0";
      ctx.font = "800 13px system-ui, sans-serif";
      ctx.fillText(`☁️ 雲層 ゆっくり${MISSION.venusBandSlowSec}秒（今 ${s.bandSlowTime.toFixed(1)}秒）`, 10, Math.max(18, hiY + 18));
    }
  }
  if (s.stage.id === "saturn") {
    const gateAlt = s.stage.targetAlt * MISSION.gateAltRatio;
    const gy = toY(gateAlt);
    if (gy > -80 && gy < h + 80) {
      const gx1 = toX(MISSION.gateCenterX - MISSION.gateHalfWidth);
      const gx2 = toX(MISSION.gateCenterX + MISSION.gateHalfWidth);
      const passed = s.gatePassed;
      ctx.strokeStyle = passed === true ? "#8fe388" : passed === false ? "#ff8a7a" : "#ffc93c";
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(0, gy); ctx.lineTo(Math.max(0, gx1), gy);
      ctx.moveTo(Math.min(w, gx2), gy); ctx.lineTo(w, gy);
      ctx.stroke();
      ctx.setLineDash([]);
      // Gate posts + window highlight.
      ctx.fillStyle = passed === true ? "rgba(143,227,136,0.20)" : "rgba(255,201,60,0.16)";
      ctx.fillRect(Math.max(0, gx1), gy - 26, Math.min(w, gx2) - Math.max(0, gx1), 52);
      ctx.fillStyle = passed === true ? "#8fe388" : passed === false ? "#ff8a7a" : "#ffc93c";
      for (const gx of [gx1, gx2]) {
        if (gx < -20 || gx > w + 20) continue;
        ctx.beginPath();
        ctx.arc(gx, gy, 9, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#23202b";
        ctx.font = "800 11px system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText("🪐", gx, gy);
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        ctx.fillStyle = passed === true ? "#8fe388" : passed === false ? "#ff8a7a" : "#ffc93c";
      }
      ctx.font = "800 13px system-ui, sans-serif";
      const label = passed === true ? "🪐 輪ゲート通過！" : passed === false ? "🪐 輪ゲートを外した" : "🪐 輪ゲート（この窓をくぐれ）";
      ctx.fillText(label, 10, gy - 34);
    }
  }
  if (s.stage.id === "mars" || s.stage.id === "neptune") {
    const limit = s.stage.id === "mars" ? MISSION.marsMaxLateral : MISSION.neptuneMinLateral;
    for (const side of [-1, 1]) {
      const lx = toX(side * limit);
      if (lx < -30 || lx > w + 30) continue;
      const over = s.maxLateral > limit;
      ctx.strokeStyle = s.stage.id === "mars"
        ? (over ? "rgba(255,138,122,0.9)" : "rgba(143,227,136,0.75)")
        : (over ? "rgba(143,227,136,0.9)" : "rgba(126,200,247,0.75)");
      ctx.lineWidth = 2.5;
      ctx.setLineDash([9, 8]);
      ctx.beginPath(); ctx.moveTo(lx, 0); ctx.lineTo(lx, h); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = "800 12px system-ui, sans-serif";
      ctx.fillText(
        s.stage.id === "mars" ? `横ずれ限界 ${limit.toLocaleString()}m` : `横移動 ${limit.toLocaleString()}m`,
        Math.max(6, Math.min(w - 130, lx + 6)), 20,
      );
    }
  }

  // Extra-course scenery: firework bands, iron asteroids, the hot band,
  // the hover band, the ice wall and the return gate.
  const bandRect = (loR: number, hiR: number, fill: string, stroke: string, label: string) => {
    const loY = toY(s.stage.targetAlt * loR);
    const hiY = toY(s.stage.targetAlt * hiR);
    if (hiY > h + 60 || loY < -60) return;
    ctx.fillStyle = fill;
    ctx.fillRect(0, hiY, w, loY - hiY);
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 7]);
    for (const yy of [loY, hiY]) {
      ctx.beginPath(); ctx.moveTo(0, yy); ctx.lineTo(w, yy); ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.fillStyle = "#fff8ec";
    ctx.font = "800 13px system-ui, sans-serif";
    ctx.fillText(label, 10, Math.max(18, hiY + 18));
  };
  if (s.stage.id === "hanabi") {
    const names = ["低い帯", "中の帯", "高い帯"];
    MISSION.hanabiBands.forEach(([lo, hi], i) => {
      const hit = s.explosionLog.some(
        (e) => e.kind === "firework" && e.alt >= s.stage.targetAlt * lo && e.alt <= s.stage.targetAlt * hi,
      );
      bandRect(lo, hi,
        hit ? "rgba(143,227,136,0.14)" : "rgba(255,123,172,0.12)",
        hit ? "rgba(143,227,136,0.85)" : "rgba(255,123,172,0.8)",
        `🎆 ${names[i]}${hit ? " ✓照らした" : " ここで花火"}`);
    });
  }
  if (s.stage.id === "asteroid") {
    MISSION.asteroidPoints.forEach((pt, i) => {
      const px = toX(pt.x);
      const py = toY(s.stage.targetAlt * pt.altRatio);
      if (px < -140 || px > w + 140 || py < -140 || py > h + 140) return;
      const got = s.collected[i];
      ctx.strokeStyle = got ? "rgba(143,227,136,0.9)" : "rgba(255,201,60,0.85)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([8, 7]);
      ctx.beginPath();
      ctx.arc(px, py, Math.max(26, MISSION.asteroidRadius * scale), 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = "26px system-ui, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(got ? "✅" : "🪨", px, py);
      ctx.font = "800 12px system-ui, sans-serif";
      ctx.fillStyle = got ? "#8fe388" : "#ffc93c";
      ctx.fillText(got ? "回収済み" : "鉄の小惑星", px, py + 26);
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    });
  }
  if (s.stage.id === "europa") {
    bandRect(MISSION.europaHotLo, MISSION.europaHotHi,
      s.inHotBand ? "rgba(230,59,46,0.26)" : "rgba(230,59,46,0.14)",
      "rgba(255,138,60,0.9)",
      `🔥 熱い帯 標本の熱 ${s.heat.toFixed(1)}/${MISSION.europaHeatMax}`);
  }
  if (s.stage.id === "titan") {
    bandRect(MISSION.titanBandLo, MISSION.titanBandHi,
      s.inHoverBand ? "rgba(255,214,120,0.28)" : "rgba(255,214,120,0.15)",
      "rgba(255,201,60,0.85)",
      `🌫️ 観測帯 ゆっくり${MISSION.titanHoverSec}秒（今 ${s.hoverTime.toFixed(1)}秒）`);
  }
  if (s.stage.id === "comet") {
    const wallAlt = s.stage.targetAlt * MISSION.cometWallRatio;
    const wy = toY(wallAlt);
    if (wy > -90 && wy < h + 90) {
      const x1 = toX(-MISSION.cometWallHalfWidth);
      const x2 = toX(MISSION.cometWallHalfWidth);
      if (s.wallBroken) {
        ctx.strokeStyle = "rgba(143,227,136,0.8)";
        ctx.lineWidth = 3;
        ctx.setLineDash([6, 12]);
        ctx.beginPath(); ctx.moveTo(Math.max(0, x1), wy); ctx.lineTo(Math.min(w, x2), wy); ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = "#8fe388";
        ctx.font = "800 13px system-ui, sans-serif";
        ctx.fillText("☄️ 氷壁は砕けた！", 10, wy - 14);
      } else {
        // Solid ice blocks across the middle of the sky.
        const bx1 = Math.max(0, x1);
        const bx2 = Math.min(w, x2);
        ctx.fillStyle = "rgba(160,215,245,0.75)";
        ctx.strokeStyle = "rgba(230,248,255,0.95)";
        ctx.lineWidth = 2;
        const blockW = 54;
        for (let bx = bx1; bx < bx2; bx += blockW) {
          ctx.beginPath();
          ctx.roundRect(bx + 2, wy - 17, Math.min(blockW - 4, bx2 - bx - 2), 34, 7);
          ctx.fill();
          ctx.stroke();
        }
        ctx.fillStyle = "#dff4ff";
        ctx.font = "800 13px system-ui, sans-serif";
        ctx.fillText("🧊 氷の壁（爆発で壊すか回り込め）", 10, wy - 26);
      }
    }
  }
  if (s.stage.id === "earthreturn") {
    const gy = toY(s.stage.targetAlt * MISSION.returnGateRatio);
    if (gy > -80 && gy < h + 80) {
      const done = s.returnGatePassed;
      ctx.strokeStyle = done === true ? "#8fe388" : done === false ? "#ff8a7a" : "#7ec8f7";
      ctx.lineWidth = 4;
      ctx.setLineDash([12, 8]);
      ctx.beginPath(); ctx.moveTo(0, gy); ctx.lineTo(w, gy); ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = ctx.strokeStyle;
      ctx.font = "800 13px system-ui, sans-serif";
      ctx.fillText(
        done === true ? "🌍 帰還ゲート通過！" : done === false ? "🌍 帰還ゲートを速く通過…" : `🌍 帰還ゲート（${MISSION.returnMaxSpeed}m/s以下で降りてこよう）`,
        10, gy - 12,
      );
    }
  }

  // Your own best-altitude line in the sky: a gold dashed line to chase,
  // turning celebratory once you have crossed it this flight.
  if (s.bestAlt > 120 && s.bestAlt < s.stage.targetAlt) {
    const by = toY(s.bestAlt);
    if (by > -50 && by < h + 50) {
      ctx.strokeStyle = s.bestBroken ? "rgba(143,227,136,0.95)" : "rgba(255,201,60,0.9)";
      ctx.lineWidth = 2.5;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.moveTo(0, by);
      ctx.lineTo(w, by);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.font = "800 13px system-ui, sans-serif";
      const label = s.bestBroken
        ? `🏆 ベスト更新中！（${Math.round(s.bestAlt).toLocaleString()}m）`
        : `🏆 自己ベスト ${Math.round(s.bestAlt).toLocaleString()}m`;
      const tw = ctx.measureText(label).width + 18;
      ctx.fillStyle = "rgba(16,26,51,0.82)";
      ctx.beginPath();
      ctx.roundRect(8, by - 30, tw, 22, 11);
      ctx.fill();
      ctx.fillStyle = s.bestBroken ? "#8fe388" : "#ffc93c";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillText(label, 17, by - 18);
      ctx.textBaseline = "alphabetic";
    }
  }

  // The destination body itself + goal line. Each stage's planet has its
  // own colours; Saturn/Uranus get a ring, gas giants get bands, Pluto a
  // heart-ish pale patch.
  const goalY = toY(s.stage.targetAlt);
  if (goalY > -h && goalY < h * 2) {
    const st = s.stage;
    const mx = toX(16);
    const my = toY(st.targetAlt + 42);
    const mr = (st.id === "pluto" ? 22 : st.id === "jupiter" ? 42 : 34) * scale;
    const glow = ctx.createRadialGradient(mx, my, mr * 0.6, mx, my, mr * 2.1);
    glow.addColorStop(0, "rgba(255,236,180,0.5)");
    glow.addColorStop(1, "rgba(255,236,180,0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(mx, my, mr * 2.1, 0, Math.PI * 2);
    ctx.fill();
    if (st.ring) {
      ctx.strokeStyle = st.planetDark;
      ctx.lineWidth = Math.max(3, mr * 0.16);
      ctx.beginPath();
      ctx.ellipse(mx, my, mr * 1.75, mr * 0.42, -0.32, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = "rgba(255,248,220,0.65)";
      ctx.lineWidth = Math.max(1.5, mr * 0.06);
      ctx.beginPath();
      ctx.ellipse(mx, my, mr * 2.05, mr * 0.5, -0.32, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = st.planet;
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.fill();
    ctx.save();
    ctx.beginPath();
    ctx.arc(mx, my, mr, 0, Math.PI * 2);
    ctx.clip();
    if (st.bands) {
      ctx.fillStyle = st.planetDark;
      for (const [oy, oh] of [[-0.55, 0.22], [-0.08, 0.3], [0.42, 0.2]] as const) {
        ctx.fillRect(mx - mr, my + oy * mr, mr * 2, oh * mr);
      }
      if (st.id === "jupiter") {
        ctx.fillStyle = "rgba(215,90,60,0.75)";
        ctx.beginPath();
        ctx.ellipse(mx + mr * 0.3, my + mr * 0.28, mr * 0.3, mr * 0.16, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (st.id === "pluto") {
      ctx.fillStyle = "rgba(255,240,220,0.8)";
      ctx.beginPath();
      ctx.ellipse(mx - mr * 0.18, my - mr * 0.05, mr * 0.34, mr * 0.42, 0.5, 0, Math.PI * 2);
      ctx.ellipse(mx + mr * 0.2, my - mr * 0.05, mr * 0.34, mr * 0.42, -0.5, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = st.planetDark;
      for (const [ox, oy, orr] of [[-0.35, 0.15, 0.16], [0.25, -0.3, 0.12], [0.05, 0.45, 0.1], [-0.1, -0.55, 0.09]] as const) {
        ctx.beginPath();
        ctx.arc(mx + ox * mr, my + oy * mr, orr * mr, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Terminator shading for a bit of roundness.
    const shade = ctx.createRadialGradient(
      mx - mr * 0.45, my - mr * 0.45, mr * 0.2, mx, my, mr * 1.25,
    );
    shade.addColorStop(0, "rgba(255,255,255,0.22)");
    shade.addColorStop(0.65, "rgba(0,0,0,0)");
    shade.addColorStop(1, "rgba(0,0,20,0.38)");
    ctx.fillStyle = shade;
    ctx.fillRect(mx - mr, my - mr, mr * 2, mr * 2);
    ctx.restore();
    ctx.strokeStyle = "#ffc93c";
    ctx.lineWidth = 3;
    ctx.setLineDash([12, 8]);
    ctx.beginPath();
    ctx.moveTo(0, goalY);
    ctx.lineTo(w, goalY);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = "#ffc93c";
    ctx.font = `800 ${Math.max(13, Math.min(18, scale * 0.55))}px system-ui, sans-serif`;
    ctx.fillText(`${st.emoji} ${st.name} ${st.targetAlt.toLocaleString()}m`, 10, goalY - 10);
  }

  // Distant hills + town silhouette: a slow parallax layer behind the pad
  // so lifting off feels like leaving a real place behind.
  if (s.camY < 520) {
    const hillBase = h / 2 + s.camY * 0.52 * scale + shakeY;
    if (hillBase > -80 && hillBase < h + 160) {
      ctx.fillStyle = "rgba(70,110,140,0.55)";
      ctx.beginPath();
      ctx.moveTo(0, hillBase);
      const step = 46;
      const scroll = s.camX * scale * 0.3;
      for (let px = -step; px <= w + step; px += step) {
        const idx = Math.floor((px + scroll) / step);
        const peak = 26 + hash(idx * 3.1) * 58;
        ctx.lineTo(px + step / 2 - (scroll % step), hillBase - peak);
        ctx.lineTo(px + step - (scroll % step), hillBase - 8 - hash(idx * 7.7) * 18);
      }
      ctx.lineTo(w, hillBase);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "rgba(50,84,112,0.6)";
      const bStep = 30;
      const bScroll = s.camX * scale * 0.55;
      for (let px = -bStep; px <= w + bStep; px += bStep) {
        const idx = Math.floor((px + bScroll) / bStep);
        if (hash(idx * 11.3) < 0.3) continue;
        const bh = 14 + hash(idx * 5.9) * 34;
        ctx.fillRect(px - (bScroll % bStep), hillBase - bh, bStep * 0.72, bh);
      }
    }
  }

  // Ground + launch pad scenery.
  const groundY = toY(0);
  if (groundY < h + 40) {
    ctx.fillStyle = "#3f9e4d";
    ctx.fillRect(0, groundY, w, h - groundY);
    ctx.fillStyle = "#7a5a38";
    ctx.fillRect(0, groundY + Math.max(10, scale * 0.5), w, h);
    // pad
    ctx.fillStyle = "#9aa3ad";
    ctx.fillRect(toX(-4.6), groundY - scale * 0.18, 9.2 * scale, scale * 0.18);
    ctx.fillStyle = "#e63b2e";
    ctx.fillRect(toX(-4.6), groundY - scale * 0.18, 9.2 * scale, Math.max(2, scale * 0.05));
    // little houses & trees, deterministic
    for (let i = -8; i <= 8; i++) {
      if (Math.abs(i) < 2) continue;
      const hx = toX(i * 13 + hash(i * 3) * 5);
      if (hx < -80 || hx > w + 80) continue;
      const s2 = scale;
      if (hash(i * 17) > 0.45) {
        ctx.fillStyle = "#fff3d6";
        ctx.fillRect(hx - s2 * 1.1, groundY - s2 * 1.5, s2 * 2.2, s2 * 1.5);
        ctx.fillStyle = "#c4553b";
        ctx.beginPath();
        ctx.moveTo(hx - s2 * 1.35, groundY - s2 * 1.5);
        ctx.lineTo(hx, groundY - s2 * 2.5);
        ctx.lineTo(hx + s2 * 1.35, groundY - s2 * 1.5);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = "#7a5a38";
        ctx.fillRect(hx - s2 * 0.14, groundY - s2 * 1.1, s2 * 0.28, s2 * 1.1);
        ctx.fillStyle = "#2e7d3b";
        ctx.beginPath();
        ctx.arc(hx, groundY - s2 * 1.8, s2 * 0.95, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Wind streaks: thin lines rushing opposite the direction of travel,
  // denser and longer the faster the rocket goes. Kept translucent and
  // mostly toward the edges so the rocket itself stays perfectly visible.
  const speedScale = s.stage.speedCap / 235;
  if (s.heroSpeed > 42 * speedScale && s.phase === "flying") {
    const intensity = Math.min(1, (s.heroSpeed - 42 * speedScale) / (150 * speedScale));
    const dirX = s.heroVx / Math.max(1, s.heroSpeed);
    const dirY = -s.heroVy / Math.max(1, s.heroSpeed); // screen space
    const travel = s.wallT * (260 + s.heroSpeed * 4.2);
    ctx.strokeStyle = `rgba(255,255,255,${(0.06 + intensity * 0.15).toFixed(3)})`;
    ctx.lineWidth = 2;
    ctx.lineCap = "round";
    const span = h + 240;
    for (let i = 0; i < 30; i++) {
      const edgeBias = hash(i * 17.3);
      const baseX = (edgeBias < 0.5 ? edgeBias * 0.55 : 0.45 + edgeBias * 0.55) * w;
      const along = ((hash(i * 29.7) * span + travel * (0.7 + hash(i * 3.9) * 0.6)) % span) - 120;
      const sx = baseX - dirX * along * 0.35;
      const sy = along;
      const len = 20 + intensity * 52 * (0.6 + hash(i * 7.1) * 0.7);
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - dirX * len, sy - dirY * len);
      ctx.stroke();
    }
  }

  // Motion trails behind fast-moving parts (detached pieces streak away).
  for (const b of s.bodies) {
    if (b.gone) continue;
    const spd = Math.hypot(b.vx, b.vy);
    if (spd < 55 * speedScale) continue;
    const sx = toX(b.x);
    const sy = toY(b.y);
    const trail = Math.min(90, (spd - 55 * speedScale) * 0.55 / speedScale);
    ctx.strokeStyle = `rgba(255,255,255,${Math.min(0.4, (spd - 55 * speedScale) / (320 * speedScale)).toFixed(3)})`;
    ctx.lineWidth = Math.max(2, scale * 0.16);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx - (b.vx / spd) * trail, sy + (b.vy / spd) * trail);
    ctx.stroke();
  }

  // Joints (tape) — reddens as it stretches.
  for (const j of s.joints) {
    if (j.broken) continue;
    const a = s.bodies[j.a];
    const b = s.bodies[j.b];
    if (!a || !b || a.gone || b.gone) continue;
    const stretch = Math.hypot(b.x - a.x, b.y - a.y) / j.rest;
    const hot = Math.max(0, Math.min(1, (stretch - 1.15) / 0.9));
    ctx.strokeStyle = j.kind === "rubber"
      ? mixColor([255, 158, 203], [230, 59, 120], hot)
      : mixColor([214, 196, 160], [230, 59, 46], hot);
    ctx.lineWidth = Math.max(2.5, scale * 0.3 * (2 - Math.min(1.6, stretch)) * 0.8);
    if (j.kind === "rubber") ctx.setLineDash([Math.max(3, scale * 0.14), Math.max(2, scale * 0.09)]);
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(toX(a.x), toY(a.y));
    ctx.lineTo(toX(b.x), toY(b.y));
    ctx.stroke();
    if (j.kind === "rubber") ctx.setLineDash([]);
  }

  // Parts.
  for (const b of s.bodies) {
    if (b.gone) continue;
    const sx = toX(b.x);
    const sy = toY(b.y);
    const size = scale * 0.98;
    if (sx < -size * 2 || sx > w + size * 2 || sy < -size * 2 || sy > h + size * 2) continue;
    if (b.def.id === "parachute" && b.parachuteOpen) {
      ctx.strokeStyle = "rgba(255,248,236,0.85)";
      ctx.lineWidth = Math.max(1.4, scale * 0.045);
      ctx.beginPath();
      ctx.moveTo(sx - size * 0.85, sy - size * 0.95);
      ctx.lineTo(sx, sy - size * 0.2);
      ctx.lineTo(sx + size * 0.85, sy - size * 0.95);
      ctx.stroke();
      ctx.fillStyle = "#ff7bac";
      ctx.beginPath();
      ctx.arc(sx, sy - size * 0.95, size * 0.88, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#fff3d6";
      ctx.beginPath();
      ctx.arc(sx, sy - size * 0.95, size * 0.45, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
    }
    if (b.def.id === "umbrella" && b.umbrellaOpen) {
      // Tilted canopy: the lean is what makes it glide sideways.
      const lean = b.dir === 1 ? 0.45 : b.dir === 3 ? -0.45 : 0.2;
      ctx.save();
      ctx.translate(sx, sy - size * 0.55);
      ctx.rotate(lean);
      ctx.fillStyle = "#3d7bd6";
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.95, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = "#7ec8f7";
      ctx.beginPath();
      ctx.arc(0, 0, size * 0.55, Math.PI, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-b.angle);
    // flame: layered, flickering, with a glow that lights the exhaust.
    // Exhaust points opposite the thrust: thrust up (dir 0) => flame down
    // on screen (+y in canvas coords), thrust right (dir 1) => flame left.
    if (b.thrusting && b.def.id !== "fan" && b.def.id !== "propeller") {
      const theta = -(b.dir * Math.PI) / 2;
      const fx = Math.sin(theta);
      const fy = Math.cos(theta);
      const runaway = s.t < b.faultUntil && b.faultKind === "runaway";
      const power = (b.def.id === "booster" ? 1.35 : b.def.id === "firework" ? 1.1 : 1) * (runaway ? 1.55 : 1);
      const flicker = (0.85 + Math.random() * 0.6) * power;
      const glow = ctx.createRadialGradient(
        fx * size * 0.75, fy * size * 0.75, size * 0.1,
        fx * size * 0.75, fy * size * 0.75, size * 1.5 * flicker,
      );
      glow.addColorStop(0, "rgba(255,170,60,0.5)");
      glow.addColorStop(1, "rgba(255,120,40,0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(fx * size * 0.75, fy * size * 0.75, size * 1.5 * flicker, 0, Math.PI * 2);
      ctx.fill();
      const layers: [string, number, number][] = [
        ["rgba(230,59,46,0.75)", 0.3, 1.55],
        ["rgba(255,138,60,0.92)", 0.24, 1.25],
        ["rgba(255,223,107,0.97)", 0.15, 0.85],
        ["rgba(255,255,255,0.95)", 0.08, 0.5],
      ];
      for (const [color, halfW, len] of layers) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(fx * size * 0.5 - fy * size * halfW, fy * size * 0.5 + fx * size * halfW);
        ctx.lineTo(fx * size * (0.5 + len * flicker), fy * size * (0.5 + len * flicker));
        ctx.lineTo(fx * size * 0.5 + fy * size * halfW, fy * size * 0.5 - fx * size * halfW);
        ctx.closePath();
        ctx.fill();
      }
    }
    const r = size * 0.2;
    ctx.fillStyle = b.def.color;
    ctx.strokeStyle = "rgba(35,32,43,0.85)";
    ctx.lineWidth = Math.max(1.6, scale * 0.055);
    ctx.beginPath();
    ctx.roundRect(-size / 2, -size / 2, size, size, r);
    ctx.fill();
    ctx.stroke();
    ctx.font = `${size * 0.6}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (b.def.directional && b.dir !== 0) {
      // Turn the icon with the part so its nose/flame side matches the
      // thrust direction (dir 1 right = 90° clockwise on screen, etc.).
      ctx.save();
      ctx.rotate((b.dir * Math.PI) / 2);
      ctx.fillText(b.def.emoji, 0, size * 0.03);
      ctx.restore();
    } else {
      ctx.fillText(b.def.emoji, 0, size * 0.03);
    }
    // direction arrow for thrust parts
    if (b.def.directional) {
      const theta = -(b.dir * Math.PI) / 2;
      const ax = -Math.sin(theta);
      const ay = -Math.cos(theta);
      ctx.fillStyle = "#23202b";
      ctx.beginPath();
      const tipX = ax * size * 0.62;
      const tipY = ay * size * 0.62;
      ctx.moveTo(tipX, tipY);
      ctx.lineTo(tipX - ax * size * 0.22 - ay * size * 0.13, tipY - ay * size * 0.22 + ax * size * 0.13);
      ctx.lineTo(tipX - ax * size * 0.22 + ay * size * 0.13, tipY - ay * size * 0.22 - ax * size * 0.13);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // fuel gauge
    if (b.maxFuel > 0 && b.fuel < b.maxFuel) {
      const gw = size * 0.9;
      ctx.fillStyle = "rgba(35,32,43,0.45)";
      ctx.fillRect(sx - gw / 2, sy + size * 0.58, gw, 4);
      ctx.fillStyle = b.fuel / b.maxFuel > 0.3 ? "#ffc93c" : "#e63b2e";
      ctx.fillRect(sx - gw / 2, sy + size * 0.58, gw * Math.max(0, b.fuel / b.maxFuel), 4);
    }
    // dynamite fuse spark
    if (b.def.id === "dynamite" && b.fuse > 0) {
      ctx.fillStyle = Math.random() < 0.5 ? "#ffdf6b" : "#ff8a3c";
      ctx.beginPath();
      ctx.arc(sx + (Math.random() - 0.5) * size * 0.5, sy - size * 0.55, Math.max(2, size * 0.09), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Particles.
  for (const p of s.particles) {
    const alpha = Math.max(0, Math.min(1, p.life / p.maxLife)) * p.alphaMul;
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    const sx = toX(p.x);
    const sy = toY(p.y);
    const ps = Math.max(1.6, p.size * scale);
    if (p.shape === 1) {
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(p.rot);
      ctx.fillRect(-ps / 2, -ps / 4, ps, ps / 2);
      ctx.restore();
    } else if (p.shape === 2) {
      // Spark / flame streak along its velocity.
      const spd = Math.hypot(p.vx, p.vy) || 1;
      const len = ps * 2.4;
      ctx.strokeStyle = p.color;
      ctx.lineWidth = Math.max(1.4, ps * 0.42);
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(sx - (p.vx / spd) * len, sy + (p.vy / spd) * len);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(sx, sy, ps / 2, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Shockwave rings from explosions and ignition.
  for (const wave of s.shockwaves) {
    const t = Math.max(0, wave.life / wave.maxLife);
    ctx.strokeStyle = `rgba(${wave.color},${(t * 0.75).toFixed(3)})`;
    ctx.lineWidth = 2 + t * 5;
    ctx.beginPath();
    ctx.arc(toX(wave.x), toY(wave.y), Math.max(1, wave.r * scale), 0, Math.PI * 2);
    ctx.stroke();
  }

  // Vignette deepens with speed and altitude — the edges darken, the
  // rocket in the middle stays bright and readable.
  const vig = Math.min(0.42, Math.max(0, (s.heroSpeed / speedScale - 60) / 420) + Math.max(0, (s.camY / s.stage.targetAlt - 0.42) / 2.3));
  if (vig > 0.02) {
    const grad = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
    grad.addColorStop(0, "rgba(4,6,20,0)");
    grad.addColorStop(1, `rgba(4,6,20,${vig.toFixed(3)})`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
  }

  // Explosion / ignition flash.
  if (s.flash > 0.01) {
    ctx.fillStyle = `rgba(255,244,214,${(s.flash * 0.45).toFixed(3)})`;
    ctx.fillRect(0, 0, w, h);
  }

  // Milestone banner pinned to the top edge — never over the rocket,
  // which the camera keeps in the middle band of the frame.
  if (s.banner && s.wallT < s.banner.until) {
    const remaining = s.banner.until - s.wallT;
    const fade = Math.min(1, remaining / 0.45);
    const label = `${s.banner.icon} ${s.banner.text}`;
    ctx.font = "800 16px system-ui, sans-serif";
    const tw = ctx.measureText(label).width;
    const bw = tw + 34;
    const bh = 36;
    const bx = (w - bw) / 2;
    const by = 10 - (1 - fade) * 8;
    ctx.globalAlpha = fade;
    ctx.fillStyle = "rgba(16,26,51,0.88)";
    ctx.strokeStyle = "#ffc93c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx, by, bw, bh, 18);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#fff8ec";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(label, w / 2, by + bh / 2 + 1);
    ctx.globalAlpha = 1;
  }
  ctx.textAlign = "left";
  ctx.textBaseline = "alphabetic";
}

/**
 * Draw the ghost rocket (same course, simultaneous flight) over the main
 * flight view: translucent cyan, no collision, labelled so the two are
 * never confused. Uses the main flight's camera so both share one sky.
 */
export function drawGhostOverlay(
  ctx: CanvasRenderingContext2D,
  s: FlightState,
  ghost: FlightState,
) {
  const w = s.viewW;
  const h = s.viewH;
  const scale = s.scale;
  const toX = (x: number) => w / 2 + (x - s.camX) * scale;
  const toY = (y: number) => h / 2 - (y - s.camY) * scale;
  ctx.save();
  ctx.globalAlpha = 0.5;
  // Ghost joints.
  ctx.strokeStyle = "rgba(126,200,247,0.8)";
  ctx.lineCap = "round";
  for (const j of ghost.joints) {
    if (j.broken) continue;
    const a = ghost.bodies[j.a];
    const b = ghost.bodies[j.b];
    if (!a || !b || a.gone || b.gone) continue;
    ctx.lineWidth = Math.max(2, scale * 0.22);
    ctx.beginPath();
    ctx.moveTo(toX(a.x), toY(a.y));
    ctx.lineTo(toX(b.x), toY(b.y));
    ctx.stroke();
  }
  // Ghost parts: cyan-tinted tiles with the part emoji ghosted inside.
  let labelX = 0;
  let labelY = 0;
  let labelSet = false;
  for (const b of ghost.bodies) {
    if (b.gone) continue;
    const sx = toX(b.x);
    const sy = toY(b.y);
    const size = scale * 0.98;
    if (sx < -size * 2 || sx > w + size * 2 || sy < -size * 2 || sy > h + size * 2) continue;
    if (!labelSet || sy < labelY) { labelX = sx; labelY = sy; labelSet = true; }
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(-b.angle);
    ctx.fillStyle = "rgba(126,200,247,0.55)";
    ctx.strokeStyle = "rgba(220,244,255,0.95)";
    ctx.lineWidth = Math.max(1.4, scale * 0.05);
    ctx.beginPath();
    ctx.roundRect(-size / 2, -size / 2, size, size, size * 0.2);
    ctx.fill();
    ctx.stroke();
    ctx.font = `${size * 0.58}px system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    if (b.def.directional && b.dir !== 0) {
      ctx.save();
      ctx.rotate((b.dir * Math.PI) / 2);
      ctx.fillText(b.def.emoji, 0, size * 0.03);
      ctx.restore();
    } else {
      ctx.fillText(b.def.emoji, 0, size * 0.03);
    }
    ctx.restore();
  }
  ctx.restore();
  // Off-screen ghost indicator: an edge arrow with its altitude, so the
  // race stays readable even when the ghost leaves the frame.
  const gx = toX(ghost.mainX);
  const gy = toY(ghost.mainY);
  const onScreen = gx >= 0 && gx <= w && gy >= 0 && gy <= h;
  ctx.save();
  ctx.font = "800 12px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (onScreen && labelSet) {
    const label = "👻ゴースト";
    const tw = ctx.measureText(label).width + 16;
    const bx = Math.max(tw / 2 + 2, Math.min(w - tw / 2 - 2, labelX));
    const by = Math.max(14, labelY - scale * 0.85);
    ctx.fillStyle = "rgba(16,26,51,0.78)";
    ctx.beginPath();
    ctx.roundRect(bx - tw / 2, by - 11, tw, 22, 11);
    ctx.fill();
    ctx.fillStyle = "#a8e0e4";
    ctx.fillText(label, bx, by + 1);
  } else {
    const arrow = gy < 0 ? "▲" : gy > h ? "▼" : gx < 0 ? "◀" : "▶";
    const label = `👻${arrow} ${Math.round(ghost.mainY).toLocaleString("ja-JP")}m`;
    const tw = ctx.measureText(label).width + 16;
    const bx = Math.max(tw / 2 + 2, Math.min(w - tw / 2 - 2, gx));
    const by = Math.max(14, Math.min(h - 14, gy));
    ctx.fillStyle = "rgba(16,26,51,0.82)";
    ctx.strokeStyle = "rgba(126,200,247,0.9)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(bx - tw / 2, by - 11, tw, 22, 11);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#a8e0e4";
    ctx.fillText(label, bx, by + 1);
  }
  ctx.restore();
}
