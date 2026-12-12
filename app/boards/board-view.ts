import type { Position } from "./board-layout.ts";

// 格子の表示の計算（大きさ・収め方・拡大縮小）。部品（board-grid.tsx）から React を抜いた純粋な関数で、game#9 にも写す。
// 部品の中に置かないのは、JSX を含む .tsx は node --test で読めず、単体テストにできないため

// マスの一辺とつながりの幅（px。デザインのトークンの tile-size・tile-gap と同じ値）。回す前の grid の大きさの計算にも使う。
// マスの間は 20 では詰まって見えたので広げた（2026-11-21 オーナー。game#125 で game を変え、studio#105 でそろえた）。
// 対戦の立ち絵に比べてマスが小さかったので、マスを 48 から 72、間を 28 から 40 にした（2026-11-29 オーナー。game#152 で game を変え、
// studio#110 でそろえた）
export const TILE = 72;
export const LINK = 40;

// 拡大の上限・下限は表示の都合の値で、core の決まりではない（ボードの大きさの範囲は core の studioRules の boardSpec）
export const MIN_SCALE = 0.05;
export const MAX_SCALE = 4;
export const ZOOM_STEP = 1.25;

export type View = { scale: number; x: number; y: number };
export type Size = { width: number; height: number };

export const clamp = (scale: number) =>
  Math.min(MAX_SCALE, Math.max(MIN_SCALE, scale));

export function span(count: number): number {
  return count * TILE + (count - 1) * LINK;
}

// grid の左上を原点に回すと、横は −gridH/√2 〜 gridW/√2、縦は 0 〜 (gridW+gridH)/(2√2) に広がる。その全体を枠の中央に収める
export function fitView(size: Size, width: number, height: number): View {
  const gridW = span(width);
  const gridH = span(height);
  const boundsW = (gridW + gridH) / Math.SQRT2;
  const boundsH = boundsW / 2;
  const scale = clamp(
    Math.min(size.width / boundsW, size.height / boundsH) * 0.95,
  );
  return {
    scale,
    x: (size.width - scale * boundsW) / 2 + (scale * gridH) / Math.SQRT2,
    y: (size.height - scale * boundsH) / 2,
  };
}

// 倍率を変えずに、マスの中心を枠の中央へ動かす（回す前の grid の中の中心を、fitView と同じ変換で枠の座標へ移す）
export function centerOn(view: View, size: Size, position: Position): View {
  const cx = position.x * (TILE + LINK) + TILE / 2;
  const cy = position.y * (TILE + LINK) + TILE / 2;
  return {
    scale: view.scale,
    x: size.width / 2 - (view.scale * (cx - cy)) / Math.SQRT2,
    y: size.height / 2 - (view.scale * (cx + cy)) / Math.SQRT2 / 2,
  };
}

// 点（枠の中の座標）を動かさずに倍率を変える
export function zoomAt(
  view: View,
  factor: number,
  px: number,
  py: number,
): View {
  const scale = clamp(view.scale * factor);
  const k = scale / view.scale;
  return { scale, x: px - (px - view.x) * k, y: py - (py - view.y) * k };
}

// マス・間・マス…の並び。幅 1 のとき `repeat(0, …)` は CSS として無効になるため、repeat を使わずに並べる
export function tracks(count: number, tile: number): string {
  return Array.from({ length: 2 * count - 1 }, (_, i) =>
    i % 2 === 0 ? `${tile}px` : `${LINK}px`,
  ).join(" ");
}

export type BoardShortcut = "zoomIn" | "zoomOut" | "fit";

// 文字ではなくキーの位置で見るので、Caps Lock や日本語入力の状態によらず効く（Shift の要らない 1 キーにする。`+` は Shift が要るので採らなかった）
const BOARD_SHORTCUTS: Record<string, BoardShortcut> = {
  KeyZ: "zoomIn",
  KeyX: "zoomOut",
  Digit0: "fit",
  Numpad0: "fit",
};

const TEXT_ENTRY_TAGS = new Set(["INPUT", "SELECT", "TEXTAREA"]);

// 文字の入力とブラウザの操作を邪魔しないよう、入力欄の中と修飾キーつきでは効かせない
export function boardShortcut(event: {
  code: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  repeat: boolean;
  target: EventTarget | null;
}): BoardShortcut | undefined {
  if (
    event.shiftKey ||
    event.ctrlKey ||
    event.metaKey ||
    event.altKey ||
    event.repeat
  ) {
    return undefined;
  }
  const target = event.target as {
    tagName?: string;
    isContentEditable?: boolean;
  } | null;
  if (TEXT_ENTRY_TAGS.has(target?.tagName ?? "") || target?.isContentEditable) {
    return undefined;
  }
  return BOARD_SHORTCUTS[event.code];
}
