"use client";

import { Button } from "@mantine/core";
import {
  type CSSProperties,
  type PointerEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import styles from "./board.module.css";
import {
  type Connection,
  connectionBetween,
  hasConnection,
  type Mark,
  type MarkKind,
  type Pair,
  type PairLabel,
  type Position,
  pairLabel,
  samePosition,
  type Tile,
  tileAt,
  tileLabel,
} from "./board-layout";
import {
  CONNECTED,
  DISCONNECTED,
  LEGEND,
  MARK_STYLES,
  markOutline,
  markStyle,
  paint,
  tileName,
  tileSide,
  tileSymbol,
  tileText,
} from "./board-paint";
import {
  boardShortcut,
  centerOn,
  fitView,
  type Size,
  span,
  TILE,
  tracks,
  type View,
  ZOOM_STEP,
  zoomAt,
} from "./board-view";
import { TileSample, TileSymbolMark } from "./tile-sample";

// ボードを斜め見下ろしで見せる格子。studio（表示・編集）と game で共通の土台で、game の app/boards/board-grid.tsx に写す（片方を変えたらもう片方もそろえる）。
// 見た目（トークンの色・線画の記号・紙の粒・厚み・木の卓の枠）は game#116 と同じ。game だけの駒・領地・押せるマスの光・動きは持たず、
// studio だけの、つながりの印・マスの無い所の破線・相手待ち・検査の印（marks・focus）を持つ（studio#102）。
//
// 並べ方: 幅 W・高さ H のボードを (2W−1) 列 × (2H−1) 行の CSS grid にし、偶数の位置をマス、奇数の位置を隣どうしの間の印
// （つながり）にする（奇数 × 奇数は空き）。この grid 全体を `scaleY(0.5) rotate(45deg)` で回してつぶし、マスを ◇ に見せる。
//   マス: 名前「(x, y) のマス」＋置いてあれば種類（土地は属性つき。例: 「(2, 0) のマス 拠点」「(1, 0) のマス 火属性の土地」）。種類・属性は色と線画の記号で見せる。
//     マスの中に文字を書くのは転送円・橋だけ（対の番号「1-1」「1-2」、相手のいないものは「?」）。名前にも番号が付く（「転送円 1-1」「橋 相手なし」）
//   横の間: 「(x, y) と (x+1, y) のつながり」、縦の間: 「(x, y) と (x, y+1) のつながり」（つながっているかは aria-pressed）
// 見方: はみ出した分はスクロールバーではなく、枠の中で表示を動かして見る（ドラッグで動かす・ホイールとボタンで拡大縮小）。
// 編集の操作はこの部品に持たせず、押されたときの処理（onTile・onConnection）だけを外から受ける。渡さなければ表示だけになる。
// 対: pairs で転送円・橋の番号を決める（番号の振り方は board-layout.ts の pairLabel）。pending は編集で相手待ちのマス（インクの点線の枠）。
// 印: marks のマスに、種類ごとの枠（色と線の形）を付ける。マスの色（属性・拠点・チェックポイント）とぶつからないよう、枠で見せる。
//   focus に渡した位置は枠を太くして光らせ、渡されるたびに先頭のマスが枠の中央に来るよう表示を動かす（倍率は変えない）。
//   どの理由の印か・どのマスへ動くかは外が決める（この部品は理由を知らない）。game に写すときは marks・focus を渡さなければ何も変わらない
// onClick を持つため、Server Component（表示だけの詳細）からも使えるよう Client Component にしている

// 拡大・縮小で新しい倍率へ動く時間（ms）。続けて回したときも、動いている途中から次へ向かう
const ZOOM_DURATION = 200;
// 押してからこの距離（px）動いたらドラッグ、動かずに離したらマス・つながりを押した扱い
const DRAG_THRESHOLD = 4;

export function BoardGrid({
  width,
  height,
  tiles,
  connections,
  pairs,
  pending,
  marks = [],
  focus,
  onTile,
  onConnection,
}: {
  width: number;
  height: number;
  tiles: Tile[];
  connections: Connection[];
  pairs: Pair[];
  pending?: Position;
  marks?: Mark[];
  // 渡し直すたびに（中身が同じでも）、先頭の位置へ動いて目立たせる
  focus?: Position[];
  onTile?: (position: Position) => void;
  onConnection?: (connection: Connection) => void;
}) {
  const viewport = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState<Size | null>(null);
  // null の間は、ボード全体が枠に収まる大きさで中央に置く
  const [view, setView] = useState<View | null>(null);
  const [dims, setDims] = useState({ width, height });
  if (dims.width !== width || dims.height !== height) {
    setDims({ width, height });
    setView(null);
  }
  const drag = useRef<{
    startX: number;
    startY: number;
    from: View;
    moved: boolean;
  } | null>(null);
  const suppressClick = useRef(false);
  // 拡大・縮小・全体を表示は、新しい倍率と位置へなめらかに動かす（カメラワーク）。最初に開いたときは収まる位置にそのまま出し、
  // ドラッグの最中は指やマウスにそのまま付いてくるよう遅らせない
  const [animated, setAnimated] = useState(false);
  const [dragging, setDragging] = useState(false);

  const [seenFocus, setSeenFocus] = useState(focus);
  const fitted = size ? fitView(size, width, height) : null;
  const shown = view ?? fitted;
  const transform = shown
    ? `translate(${shown.x}px, ${shown.y}px) scale(${shown.scale}) scaleY(0.5) rotate(45deg)`
    : undefined;
  const transitionMs = animated && !dragging ? ZOOM_DURATION : 0;
  // 動いている間（拡大・縮小・全体を表示・ドラッグ）だけ will-change で格子を別の層にし、描いた絵を拡大して動かす。
  // 付けないと倍率が変わるたびに盤面全体を描き直し、マスごとの紙の目と厚みの影が重くて、マスの多い盤面ほど遅れた（game#148）。
  // 付けたままにしないのは、層の絵が付けた時の倍率のままになり、拡大した後にぼやけるため（外すと止まった倍率で 1 回描き直す）
  const [moving, setMoving] = useState(false);
  const [lastTransform, setLastTransform] = useState(transform);
  if (transform !== lastTransform) {
    setLastTransform(transform);
    // 動きなしで変わった（ドラッグ）ときは、外す印の transitionend が来ないので、ここで外す（ドラッグの間は dragging が付ける）
    setMoving(transitionMs > 0);
  }

  if (focus !== seenFocus) {
    setSeenFocus(focus);
    if (focus?.[0] && size && shown) {
      setAnimated(true);
      setView(centerOn(shown, size, focus[0]));
    }
  }

  // ホイールの既定のスクロールを止めるには passive でない listener が要り、React の onWheel では付けられないため DOM に付ける
  useEffect(() => {
    const element = viewport.current;
    if (!element) {
      return;
    }
    const observer = new ResizeObserver(([entry]) => {
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = viewport.current;
    if (!element || !size) {
      return;
    }
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const factor = event.deltaY < 0 ? ZOOM_STEP : 1 / ZOOM_STEP;
      setAnimated(true);
      setView((current) =>
        zoomAt(
          current ?? fitView(size, width, height),
          factor,
          event.clientX - rect.left,
          event.clientY - rect.top,
        ),
      );
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, [size, width, height]);

  useEffect(() => {
    if (!size) {
      return;
    }
    const zoomBy = (factor: number) => {
      setAnimated(true);
      setView((current) =>
        zoomAt(
          current ?? fitView(size, width, height),
          factor,
          size.width / 2,
          size.height / 2,
        ),
      );
    };
    const onKeyDown = (event: KeyboardEvent) => {
      switch (boardShortcut(event)) {
        case "zoomIn":
          zoomBy(ZOOM_STEP);
          break;
        case "zoomOut":
          zoomBy(1 / ZOOM_STEP);
          break;
        case "fit":
          setAnimated(true);
          setView(null);
          break;
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [size, width, height]);

  function zoom(factor: number) {
    if (!size || !shown) {
      return;
    }
    setAnimated(true);
    setView(zoomAt(shown, factor, size.width / 2, size.height / 2));
  }

  // pointer capture はドラッグと決まってから付ける。押した直後に付けると、押したマスの click が枠に移り、押せなくなる
  function pointerDown(event: PointerEvent) {
    if (event.button !== 0 || !shown) {
      return;
    }
    drag.current = {
      startX: event.clientX,
      startY: event.clientY,
      from: shown,
      moved: false,
    };
  }

  function pointerMove(event: PointerEvent) {
    const d = drag.current;
    if (!d) {
      return;
    }
    const dx = event.clientX - d.startX;
    const dy = event.clientY - d.startY;
    if (!d.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD) {
      d.moved = true;
      setDragging(true);
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    if (d.moved) {
      setView({ ...d.from, x: d.from.x + dx, y: d.from.y + dy });
    }
  }

  function pointerEnd() {
    if (drag.current?.moved) {
      // ドラッグの後に続く click をマス・つながりを押した扱いにしない。click が来なかった場合に残らないよう、すぐ戻す
      suppressClick.current = true;
      setTimeout(() => {
        suppressClick.current = false;
      }, 0);
    }
    drag.current = null;
    setDragging(false);
  }

  const cells = [];
  for (let row = 0; row < 2 * height - 1; row++) {
    for (let column = 0; column < 2 * width - 1; column++) {
      const key = `${column}-${row}`;
      const x = Math.floor(column / 2);
      const y = Math.floor(row / 2);
      if (column % 2 === 0 && row % 2 === 0) {
        const tile = tileAt(tiles, { x, y });
        cells.push(
          <TileButton
            key={key}
            position={{ x, y }}
            tile={tile}
            pair={tile && pairLabel({ tiles, pairs }, tile)}
            waiting={pending !== undefined && samePosition(pending, { x, y })}
            marks={marks.filter((mark) => samePosition(mark, { x, y }))}
            focused={focus?.some((p) => samePosition(p, { x, y })) ?? false}
            onTile={onTile}
          />,
        );
      } else if (column % 2 === row % 2) {
        cells.push(<span key={key} />);
      } else {
        const connection = connectionBetween(
          { x, y },
          column % 2 === 1 ? { x: x + 1, y } : { x, y: y + 1 },
        );
        cells.push(
          <ConnectionButton
            key={key}
            connection={connection}
            vertical={row % 2 === 1}
            connected={hasConnection(connections, connection)}
            bothEnds={
              tileAt(tiles, connection.a) !== undefined &&
              tileAt(tiles, connection.b) !== undefined
            }
            onConnection={onConnection}
          />,
        );
      }
    }
  }

  return (
    // fieldset の既定の min-inline-size（min-content）だと、中身の幅に合わせて広がり、枠からはみ出して隠れるため 0 にする
    <fieldset
      aria-label="ボードの格子"
      style={{ border: "none", margin: 0, padding: 0, minInlineSize: 0 }}
    >
      <div className={styles.controls}>
        <Button
          size="xs"
          variant="default"
          title="キー: Z"
          aria-keyshortcuts="z"
          onClick={() => zoom(ZOOM_STEP)}
        >
          拡大
        </Button>
        <Button
          size="xs"
          variant="default"
          title="キー: X"
          aria-keyshortcuts="x"
          onClick={() => zoom(1 / ZOOM_STEP)}
        >
          縮小
        </Button>
        <Button
          size="xs"
          variant="default"
          title="キー: 0"
          aria-keyshortcuts="0"
          onClick={() => {
            setAnimated(true);
            setView(null);
          }}
        >
          全体を表示
        </Button>
      </div>
      <div
        ref={viewport}
        className={styles.viewport}
        data-scale={shown ? shown.scale.toFixed(3) : undefined}
        onPointerDown={pointerDown}
        onPointerMove={pointerMove}
        onPointerUp={pointerEnd}
        onPointerCancel={pointerEnd}
        onClickCapture={(event) => {
          if (suppressClick.current) {
            event.stopPropagation();
            event.preventDefault();
          }
        }}
        style={{
          // 枠の大きさが分かるまでは、収め方が決まらないため出さない
          visibility: shown ? "visible" : "hidden",
        }}
      >
        <div
          style={{
            position: "absolute",
            left: 0,
            top: 0,
            display: "grid",
            gridTemplateColumns: tracks(width, TILE),
            gridTemplateRows: tracks(height, TILE),
            width: span(width),
            height: span(height),
            transformOrigin: "0 0",
            transition: transitionMs
              ? `transform ${transitionMs}ms ease-out`
              : "none",
            transform,
            willChange: moving || dragging ? "transform" : undefined,
          }}
          // マスの中の演出の transition も泡立って届くので、格子そのものの終わりだけを見る。transitioncancel では外さない
          // （続けて回すと、前の動きの cancel が次の動きの最中に届くため）
          onTransitionEnd={(event) => {
            if (event.target === event.currentTarget) {
              setMoving(false);
            }
          }}
        >
          {cells}
        </div>
      </div>
      <BoardLegend />
      {(marks.length > 0 || pending !== undefined) && (
        <ul aria-label="印" className={styles.legend}>
          {(Object.keys(MARK_STYLES) as MarkKind[])
            .filter((kind) => marks.some((mark) => mark.kind === kind))
            .map((kind) => (
              <li key={kind}>
                <span
                  aria-hidden
                  className={styles.legendSample}
                  style={{
                    ...markOutline(kind, false),
                    background: "var(--board-bg)",
                  }}
                />
                {MARK_STYLES[kind].legend}
              </li>
            ))}
          {pending !== undefined && (
            <li>
              <span
                aria-hidden
                className={styles.legendSample}
                style={{ ...PENDING_BORDER, background: "var(--board-bg)" }}
              />
              相手待ちの枠
            </li>
          )}
        </ul>
      )}
    </fieldset>
  );
}

// 相手待ちの枠。印（outline）とは置き場所で分け、重ねて出せるようにする
const PENDING_BORDER: CSSProperties = { border: "3px dotted var(--ink)" };

// マスの種類の凡例（道具と同じ並び）。見本にマスと同じ塗りと記号を載せる
function BoardLegend() {
  return (
    <ul aria-label="凡例" className={styles.legend}>
      {LEGEND.map((sample) => (
        <li key={tileLabel(sample)}>
          <TileSample tile={sample} />
          {tileLabel(sample)}
        </li>
      ))}
    </ul>
  );
}

// 置いたマスの厚みと印は、どちらも box-shadow を使うので 1 つにつなぐ（後から当てた方だけが残ると、印のマスの厚みが消えるため）
function tileStyle(
  tile: Tile | undefined,
  waiting: boolean,
  marks: Mark[],
  focused: boolean,
): CSSProperties {
  const side = tile ? tileSide() : {};
  const mark = markStyle(marks, focused);
  const shadows = [mark.boxShadow, side.boxShadow].filter(Boolean).join(", ");
  return {
    ...paint(tile),
    ...side,
    ...(waiting && PENDING_BORDER),
    ...mark,
    boxShadow: shadows || undefined,
  };
}

function TileButton({
  position,
  tile,
  pair,
  waiting,
  marks,
  focused,
  onTile,
}: {
  position: Position;
  tile: Tile | undefined;
  // 転送円・橋の対の番号（対になっていなければ無い）
  pair: PairLabel | undefined;
  // 編集で相手待ちに選んでいるマス
  waiting: boolean;
  marks: Mark[];
  focused: boolean;
  onTile?: (position: Position) => void;
}) {
  const text = tileText(tile, pair);
  const symbol = tile && tileSymbol(tile);
  return (
    <button
      type="button"
      className={styles.tile}
      aria-label={tileName(position, tile, pair, waiting, marks)}
      data-mark={marks.map((mark) => mark.kind).join(" ") || undefined}
      data-focused={focused || undefined}
      data-waiting={waiting || undefined}
      disabled={onTile === undefined}
      onClick={() => onTile?.(position)}
      style={tileStyle(tile, waiting, marks, focused)}
    >
      {text !== undefined && (
        <span aria-hidden className={`${styles.upright} ${styles.tileLabel}`}>
          {text}
        </span>
      )}
      {symbol !== undefined && (
        <span aria-hidden className={styles.upright}>
          <TileSymbolMark symbol={symbol} />
        </span>
      )}
    </button>
  );
}

// つながりの線の太さ・マスの下へ差し込む長さ・厚みの真ん中へ下げる量（盤面の座標の px。厚みは board-paint.ts の tileSide の 6px）
const LINE_WIDTH = 10;
const LINE_TUCK = 10;
const LINE_DROP = 3;

function ConnectionButton({
  connection,
  vertical,
  connected,
  bothEnds,
  onConnection,
}: {
  connection: Connection;
  vertical: boolean;
  connected: boolean;
  bothEnds: boolean;
  onConnection?: (connection: Connection) => void;
}) {
  const { a, b } = connection;
  return (
    <button
      type="button"
      className={styles.connection}
      aria-label={`(${a.x}, ${a.y}) と (${b.x}, ${b.y}) のつながり`}
      aria-pressed={connected}
      // 両側にマスが無いと、つなぐことも切ることもできない
      disabled={onConnection === undefined || !bothEnds}
      onClick={() => onConnection?.(connection)}
      style={{
        padding: 0,
        border: "none",
        borderRadius: "var(--radius-pill)",
        // 細い棒で、つながっているときはインクの色で目立たせる（間のマスが無い印は薄くして押せないことを示す）
        background: connected ? CONNECTED : DISCONNECTED,
        opacity: bothEnds ? 1 : 0.2,
        // 線は両端を両側のマスの下へ差し込み、マスの厚みの真ん中の高さへ下げる（マスは position: relative で線より上に描かれる）。
        // 上の面の高さのままだと、根元が手前のマスの側面に隠れて短い塊に見え、向きによってずれて見えたため（2026-11-21 オーナー）
        margin: vertical
          ? `${-LINE_TUCK}px ${(TILE - LINE_WIDTH) / 2}px`
          : `${(TILE - LINE_WIDTH) / 2}px ${-LINE_TUCK}px`,
        transform: `translate(${LINE_DROP}px, ${LINE_DROP}px)`,
      }}
    />
  );
}
