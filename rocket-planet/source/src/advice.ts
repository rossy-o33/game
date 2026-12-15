// Result-screen advice with variety: three differently-flavoured
// suggestions (the main fix, an experiment, and the cat's unreasonable
// challenge), each grounded in the actual design and flight numbers —
// part names and counts, remaining budget, reach rate, when the fuel ran
// out. Every rule has several phrasings, selection is seeded by the flight
// result, and ids shown last time are avoided so the same advice does not
// repeat back-to-back.

import {
designBalance, designMass, designThrust, PART_BY_ID,
type PlacedPart, type StageDef,
} from "./game";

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
