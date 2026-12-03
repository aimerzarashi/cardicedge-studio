import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Mark, PairLabel, Placement, Tile } from "./board-layout.ts";
import {
  BASE_COLOR,
  BRIDGE_COLOR,
  CHECKPOINT_COLOR,
  FACILITY_COLOR,
  LAND_COLORS,
  LEGEND,
  MARK_STYLES,
  markOutline,
  markStyle,
  PAPER_GRAIN,
  paint,
  TILE_SYMBOLS,
  tileName,
  tileSide,
  tileSymbol,
  tileText,
  WARP_COLOR,
} from "./board-paint.ts";

const tile = (placement: Placement, x = 0, y = 0): Tile => ({
  x,
  y,
  ...placement,
});
const land = (
  element: "FIRE" | "EARTH" | "WATER" | "WIND" | "NEUTRAL" | "MULTI",
) => tile({ __typename: "LandTile", element });
const mark = (kind: Mark["kind"], label = "理由"): Mark => ({
  x: 0,
  y: 0,
  kind,
  label,
});
const pair = (number: number, end: 1 | 2): PairLabel => ({ number, end });
const FACILITIES = [
  "SanctuaryTile",
  "ShrineTile",
  "ProphecyShopTile",
  "CardShopTile",
] as const;

describe("paint（マスの色）", () => {
  it("土地は属性ごとのトークンの色で塗る", () => {
    assert.equal(paint(land("EARTH")).backgroundColor, "var(--land-earth)");
    assert.equal(paint(land("WIND")).backgroundColor, "var(--land-wind)");
    assert.equal(paint(land("FIRE")).backgroundColor, "var(--land-fire)");
    assert.equal(paint(land("WATER")).backgroundColor, "var(--land-water)");
    assert.equal(paint(land("NEUTRAL")).backgroundColor, "var(--land-neutral)");
  });

  it("複属性は 4 色を 4 つに分けて塗り、紙の粒を上に重ねる", () => {
    const image = String(paint(land("MULTI")).backgroundImage);
    assert.ok(image.startsWith(PAPER_GRAIN));
    assert.match(image, /conic-gradient\(.*25%.*50%.*75%/);
  });

  it("拠点・チェックポイント・転送円・橋は、それぞれのトークンの色で塗る", () => {
    assert.equal(
      paint(tile({ __typename: "BaseTile" })).backgroundColor,
      BASE_COLOR,
    );
    assert.equal(
      paint(tile({ __typename: "CheckpointTile" })).backgroundColor,
      CHECKPOINT_COLOR,
    );
    assert.equal(
      paint(tile({ __typename: "WarpTile" })).backgroundColor,
      WARP_COLOR,
    );
    assert.equal(
      paint(tile({ __typename: "BridgeTile" })).backgroundColor,
      BRIDGE_COLOR,
    );
  });

  it("施設 4 つは共通の色で塗る", () => {
    for (const kind of FACILITIES) {
      assert.equal(
        paint(tile({ __typename: kind })).backgroundColor,
        FACILITY_COLOR,
      );
    }
  });

  it("どのマスも tile-edge のインクの線で囲み、紙の粒を重ねる", () => {
    const style = paint(land("FIRE"));
    assert.equal(style.border, "var(--stroke-ink) solid var(--tile-edge)");
    assert.equal(style.backgroundImage, PAPER_GRAIN);
    // 掛け合わせでなく普通に重ねる（掛け合わせはマスごとに重い。game#148）
    assert.equal(style.backgroundBlendMode, undefined);
  });

  it("マスが無ければ、empty-cell-edge の破線の枠だけで塗らない", () => {
    const style = paint(undefined);
    assert.equal(style.border, "1.5px dashed var(--empty-cell-edge)");
    assert.equal(style.background, "transparent");
  });

  it("属性・種類の色はどれも違う（見分けがつく）", () => {
    const colors = [
      ...Object.values(LAND_COLORS),
      BASE_COLOR,
      CHECKPOINT_COLOR,
      WARP_COLOR,
      BRIDGE_COLOR,
      FACILITY_COLOR,
    ];

    assert.equal(new Set(colors).size, colors.length);
  });
});

describe("tileSide（マスの側面）", () => {
  const layersOf = (level = 1) =>
    String(tileSide(undefined, level).boxShadow).split(/, (?=\d+px|inset)/);

  it("上面の縁の線に続けて、空き地の側面の色の影を右下へ 1 つずつずらして重ね、底を tile-edge で締める", () => {
    const layers = layersOf();
    assert.match(layers[0], /^inset /);
    assert.equal(layers[1], "1px 1px 0 var(--tile-side-vacant)");
    // 縁の線 1 + 板 6 + 底の線 1
    assert.equal(layers.length, 8);
    assert.equal(layers[7], "7px 7px 0 var(--tile-edge)");
  });

  it("接地する側の影は暗くする", () => {
    assert.equal(
      layersOf()[6],
      "6px 6px 0 color-mix(in srgb, var(--tile-side-vacant) 75%, var(--ink))",
    );
  });

  it("レベル 1 は持ち上げない", () => {
    assert.equal(tileSide(undefined, 1).transform, undefined);
  });
});

describe("tileSymbol（マスの記号）", () => {
  it("属性のある土地は、炎・山・しずく・渦", () => {
    assert.equal(tileSymbol(land("FIRE")), "fire");
    assert.equal(tileSymbol(land("EARTH")), "earth");
    assert.equal(tileSymbol(land("WATER")), "water");
    assert.equal(tileSymbol(land("WIND")), "wind");
  });

  it("無属性・複属性の土地は記号を持たない（色と名前で見分ける）", () => {
    assert.equal(tileSymbol(land("NEUTRAL")), undefined);
    assert.equal(tileSymbol(land("MULTI")), undefined);
  });

  it("拠点は城、チェックポイントは旗、施設 4 つはそれぞれの記号", () => {
    assert.equal(tileSymbol(tile({ __typename: "BaseTile" })), "base");
    assert.equal(
      tileSymbol(tile({ __typename: "CheckpointTile" })),
      "checkpoint",
    );
    const symbols = FACILITIES.map((kind) =>
      tileSymbol(tile({ __typename: kind })),
    );
    assert.deepEqual(symbols, [
      "sanctuary",
      "shrine",
      "prophecyShop",
      "cardShop",
    ]);
    for (const symbol of symbols) {
      assert.ok(symbol && TILE_SYMBOLS[symbol]);
    }
  });

  it("転送円・橋は記号の代わりに対の番号を書く", () => {
    assert.equal(tileSymbol(tile({ __typename: "WarpTile" })), undefined);
    assert.equal(tileSymbol(tile({ __typename: "BridgeTile" })), undefined);
  });
});

describe("tileText（マスの中の文字）", () => {
  it("転送円・橋は対の番号「1-1」「1-2」、相手のいないものは「?」", () => {
    const warp = tile({ __typename: "WarpTile" });
    const bridge = tile({ __typename: "BridgeTile" });

    assert.equal(tileText(warp, pair(1, 1)), "1-1");
    assert.equal(tileText(bridge, pair(2, 2)), "2-2");
    assert.equal(tileText(warp, undefined), "?");
    assert.equal(tileText(bridge, undefined), "?");
  });

  it("土地・拠点・チェックポイント・施設・マスの無い所には文字を書かない（記号で見せる）", () => {
    assert.equal(tileText(land("FIRE"), undefined), undefined);
    assert.equal(
      tileText(tile({ __typename: "BaseTile" }), undefined),
      undefined,
    );
    assert.equal(
      tileText(tile({ __typename: "SanctuaryTile" }), undefined),
      undefined,
    );
    assert.equal(tileText(undefined, undefined), undefined);
  });
});

describe("LEGEND", () => {
  it("道具と同じ 14 個で、消すは無い", () => {
    assert.equal(LEGEND.length, 14);
  });
});

describe("印の枠", () => {
  it("種類ごとに、トークンの色と線の形が違う", () => {
    assert.deepEqual(
      [
        MARK_STYLES.base.color,
        MARK_STYLES.unreachable.color,
        MARK_STYLES.unpaired.color,
      ],
      [
        "var(--mark-base-count)",
        "var(--mark-unreachable)",
        "var(--mark-unpaired)",
      ],
    );
    assert.deepEqual(
      [
        MARK_STYLES.base.line,
        MARK_STYLES.unreachable.line,
        MARK_STYLES.unpaired.line,
      ],
      ["solid", "dashed", "dotted"],
    );
  });

  it("focus すると枠が太くなり、光る", () => {
    assert.equal(
      markOutline("base", false).outline,
      `3px solid ${MARK_STYLES.base.color}`,
    );
    assert.equal(
      markOutline("base", true).outline,
      `5px solid ${MARK_STYLES.base.color}`,
    );
    assert.equal(markOutline("base", false).boxShadow, undefined);
    assert.ok(markOutline("base", true).boxShadow);
  });

  it("印が無ければ何も付けない", () => {
    assert.deepEqual(markStyle([], false), {});
  });

  it("1 つの印は、その種類の枠になる", () => {
    assert.deepEqual(markStyle([mark("unreachable")], false), {
      ...markOutline("unreachable", false),
      boxShadow: undefined,
    });
  });

  it("理由が重なるマスは、先頭の枠に、2 つめからの色の輪を重ねる", () => {
    const style = markStyle([mark("unreachable"), mark("unpaired")], false);

    assert.equal(style.outline, markOutline("unreachable", false).outline);
    assert.equal(style.boxShadow, `0 0 0 10px ${MARK_STYLES.unpaired.color}`);
  });

  it("3 つ重なると、輪は外へ広がる", () => {
    const style = markStyle(
      [mark("base"), mark("unreachable"), mark("unpaired")],
      false,
    );

    assert.equal(
      style.boxShadow,
      `0 0 0 10px ${MARK_STYLES.unreachable.color}, 0 0 0 14px ${MARK_STYLES.unpaired.color}`,
    );
  });
});

describe("tileName（マスの名前）", () => {
  const origin = { x: 2, y: 0 };

  it("マスが無ければ座標だけ", () => {
    assert.equal(
      tileName(origin, undefined, undefined, false, []),
      "(2, 0) のマス",
    );
  });

  it("置いてあれば種類が付く", () => {
    assert.equal(
      tileName(origin, tile({ __typename: "BaseTile" }), undefined, false, []),
      "(2, 0) のマス 拠点",
    );
  });

  it("土地は属性つきの名前になる", () => {
    assert.equal(
      tileName({ x: 1, y: 0 }, land("FIRE"), undefined, false, []),
      "(1, 0) のマス 火属性の土地",
    );
  });

  it("施設は種類の名前になる", () => {
    assert.equal(
      tileName(
        origin,
        tile({ __typename: "SanctuaryTile" }),
        undefined,
        false,
        [],
      ),
      "(2, 0) のマス 聖堂",
    );
  });

  it("対になっている転送円・橋には番号が付く", () => {
    assert.equal(
      tileName(origin, tile({ __typename: "WarpTile" }), pair(1, 1), false, []),
      "(2, 0) のマス 転送円 1-1",
    );
    assert.equal(
      tileName(
        origin,
        tile({ __typename: "BridgeTile" }),
        pair(2, 2),
        false,
        [],
      ),
      "(2, 0) のマス 橋 2-2",
    );
  });

  it("相手のいない転送円・橋は「相手なし」", () => {
    assert.equal(
      tileName(origin, tile({ __typename: "WarpTile" }), undefined, false, []),
      "(2, 0) のマス 転送円 相手なし",
    );
    assert.equal(
      tileName(
        origin,
        tile({ __typename: "BridgeTile" }),
        undefined,
        false,
        [],
      ),
      "(2, 0) のマス 橋 相手なし",
    );
  });

  it("転送円・橋以外には番号が付かない", () => {
    assert.equal(
      tileName(origin, land("FIRE"), pair(1, 1), false, []),
      "(2, 0) のマス 火属性の土地",
    );
  });

  it("相手待ちは「（相手待ち）」を添える", () => {
    assert.equal(
      tileName(origin, tile({ __typename: "WarpTile" }), undefined, true, []),
      "(2, 0) のマス 転送円 相手なし（相手待ち）",
    );
  });

  it("印の説明は、重なっていれば理由ごとに末尾へ並ぶ", () => {
    assert.equal(
      tileName(origin, tile({ __typename: "WarpTile" }), undefined, false, [
        mark("unreachable", "拠点から行けないマスが 1 つあります"),
        mark(
          "unpaired",
          "相手のいない転送円・橋が 1 つあります。対にするか、消してください",
        ),
      ]),
      "(2, 0) のマス 転送円 相手なし（拠点から行けないマスが 1 つあります）（相手のいない転送円・橋が 1 つあります。対にするか、消してください）",
    );
  });
});
