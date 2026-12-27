// 設計図コード + ゴースト対戦の芸術点.
//
// A design code is a copyable text string: course + part placement +
// directions, with a version byte and a CRC checksum so typos are
// caught with a clear error. Pure string logic — no server needed, so
// the same code works in a static (GitHub Pages) build.

import {
  ALL_STAGES, COLS, PARTS, PART_BY_ID, ROWS, designCost, stageById,
  type PlacedPart, type StageDef,
} from "./game";
import type { FlightSummary } from "./muchaburi";

const PREFIX = "ROCKET1";
const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";

function bytesToB64(bytes: number[]): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1] ?? 0;
    const c = bytes[i + 2] ?? 0;
    out += B64[a >> 2];
    out += B64[((a & 3) << 4) | (b >> 4)];
    if (i + 1 < bytes.length) out += B64[((b & 15) << 2) | (c >> 6)];
    if (i + 2 < bytes.length) out += B64[c & 63];
  }
  return out;
}

function b64ToBytes(text: string): number[] | null {
  const bytes: number[] = [];
  let buffer = 0;
  let bits = 0;
  for (const ch of text) {
    const v = B64.indexOf(ch);
    if (v < 0) return null;
    buffer = (buffer << 6) | v;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes.push((buffer >> bits) & 0xff);
    }
  }
  return bytes;
}

/** CRC-16 (CCITT) over the payload bytes, as 4 hex digits. */
function checksum(bytes: number[]): string {
  let crc = 0xffff;
  for (const byte of bytes) {
    crc ^= byte << 8;
    for (let i = 0; i < 8; i++) {
      crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
    }
  }
  return crc.toString(16).padStart(4, "0");
}

export function encodeDesign(stageId: string, design: PlacedPart[]): string {
  const stageIdx = Math.max(0, ALL_STAGES.findIndex((st) => st.id === stageId));
  const bytes: number[] = [1, stageIdx, design.length];
  for (const p of design) {
    const partIdx = Math.max(0, PARTS.findIndex((d) => d.id === p.partId));
    bytes.push(partIdx, (p.x & 7) | ((p.y & 15) << 3) | ((p.dir & 3) << 7) & 0xff);
    // dir needs 2 bits; pack dir into its own nibble of a second byte
    // is wasteful, so: byte2 = x(3) | y(4)<<3 | dirLow(1)<<7, and the
    // dir high bit rides in the part byte's top bit (partIdx < 128).
    bytes[bytes.length - 2] = partIdx | (((p.dir >> 1) & 1) << 7);
    bytes[bytes.length - 1] = (p.x & 7) | ((p.y & 15) << 3) | ((p.dir & 1) << 7);
  }
  return `${PREFIX}.${bytesToB64(bytes)}.${checksum(bytes)}`;
}

export type DecodeResult =
  | { ok: true; stage: StageDef; design: PlacedPart[]; cost: number }
  | { ok: false; error: string };

export function decodeDesign(code: string): DecodeResult {
  const text = code.trim().replace(/\s+/g, "");
  if (!text) return { ok: false, error: "コードが空だよ。設計図コードを貼り付けてね" };
  const parts = text.split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX) {
    return { ok: false, error: "コードの形式が違うよ。「ROCKET1.…」で始まるコードを貼ってね" };
  }
  const bytes = b64ToBytes(parts[1]!);
  if (!bytes || bytes.length < 3) {
    return { ok: false, error: "コードが壊れてるみたい。全部コピーできてるか確認してね" };
  }
  if (checksum(bytes) !== parts[2]!.toLowerCase()) {
    return { ok: false, error: "チェックサムが合わないよ。コピーの途中で文字が欠けたかも" };
  }
  const [version, stageIdx, count] = bytes as [number, number, number];
  if (version !== 1) {
    return { ok: false, error: `このコードは新しいバージョン（v${version}）だよ。ゲームを更新してね` };
  }
  const stage = ALL_STAGES[stageIdx];
  if (!stage) return { ok: false, error: "コース情報が壊れてるよ" };
  if (count < 1 || count > COLS * ROWS || bytes.length !== 3 + count * 2) {
    return { ok: false, error: "パーツ数が合わないよ。コードが途中で切れてるかも" };
  }
  const design: PlacedPart[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < count; i++) {
    const partByte = bytes[3 + i * 2]!;
    const posByte = bytes[4 + i * 2]!;
    const part = PARTS[partByte & 0x7f];
    if (!part) return { ok: false, error: "知らないパーツが入ってるよ" };
    const x = posByte & 7;
    const y = (posByte >> 3) & 15;
    const dir = ((posByte >> 7) & 1) | (((partByte >> 7) & 1) << 1);
    if (x >= COLS || y >= ROWS) return { ok: false, error: "パーツの位置がグリッドの外だよ" };
    const key = `${x},${y}`;
    if (seen.has(key)) return { ok: false, error: "同じマスにパーツが重なってるよ" };
    seen.add(key);
    design.push({ partId: part.id, x, y, dir });
  }
  return { ok: true, stage, design, cost: designCost(design) };
}

// ---------------------------------------------------------- artistic score

export interface ArtScore {
  total: number; // /100
  spin: number;
  boom: number;
  landing: number;
  variety: number;
  drama: number;
  comment: string;
}

const ART_COMMENTS: Record<string, string[]> = {
  spin: ["回転の舞が美しかったにゃ", "ぐるぐる芸術点が高いにゃ", "こまみたいで見とれたにゃ"],
  boom: ["爆発の花が咲いてたにゃ", "ドカンのタイミングが芸術にゃ", "火薬の美学を感じたにゃ"],
  landing: ["到達の姿勢が決まってたにゃ", "着地の美しさに惚れたにゃ", "最後の姿勢が絵になってたにゃ"],
  variety: ["パーツの組み合わせが独創的にゃ", "いろんなアイテムの共演にゃ", "設計の発想が光ってたにゃ"],
  drama: ["脱落と故障のドラマがあったにゃ", "波乱万丈で目が離せなかったにゃ", "事故まで含めて物語にゃ"],
  plain: ["まっすぐな飛行も美しいにゃ", "地味だけど味があるにゃ", "穏やかな芸術にゃ"],
};

/** The cat judges beauty separately from winning: spin, explosions,
 * arrival posture, part variety and accident drama, each /20. */
export function artisticScore(sum: FlightSummary, stage: StageDef): ArtScore {
  const spin = Math.round(Math.min(20, sum.rotations * 7));
  const boomKinds = Object.keys(sum.explosionKinds).length;
  const boom = Math.round(Math.min(20, sum.explosions * 5 + boomKinds * 4));
  const tilt = sum.reachTiltDeg;
  const posture = sum.mainReached
    ? Math.max(0, 20 - Math.min(20, Math.abs(tilt - 0) * 0.22))
    : Math.min(10, (sum.maxAlt / stage.targetAlt) * 10);
  const catBonus = sum.catAtReach || sum.catAtReturn ? 4 : 0;
  const landing = Math.round(Math.min(20, posture + catBonus));
  const kinds = Object.keys(sum.counts).length;
  const variety = Math.round(Math.min(20, kinds * 2.2));
  const drama = Math.round(Math.min(20, sum.detachments * 3 + sum.faults * 3 + (sum.explosions > 0 ? 4 : 0)));
  const total = spin + boom + landing + variety + drama;
  const scores: [string, number][] = [
    ["spin", spin], ["boom", boom], ["landing", landing],
    ["variety", variety], ["drama", drama],
  ];
  scores.sort((a, b) => b[1] - a[1]);
  const top = scores[0]![1] >= 10 ? scores[0]![0] : "plain";
  const pool = ART_COMMENTS[top]!;
  const comment = pool[Math.floor(Math.random() * pool.length)]!;
  return { total, spin, boom, landing, variety, drama, comment };
}

export type VersusOutcome = "win" | "lose" | "draw";

/** Mission clear first, then score. Art is judged separately. */
export function versusOutcome(mine: FlightSummary, ghost: FlightSummary): VersusOutcome {
  if (mine.missionClear !== ghost.missionClear) return mine.missionClear ? "win" : "lose";
  if (mine.score !== ghost.score) return mine.score > ghost.score ? "win" : "lose";
  return "draw";
}

export { stageById };
export function partName(id: string): string {
  return PART_BY_ID.get(id)?.name ?? id;
}
