import type { Locator, Page } from "@playwright/test";
import {
  boardRevisionQuery,
  changeBoardLayoutMutation,
  publishBoardMutation,
  registerBoardMutation,
} from "@/app/boards/operations";
import { revisionReached } from "@/app/revision";
import type {
  BoardConnectionInput,
  BoardTileInput,
  BoardTilePairInput,
} from "@/graphql/graphql";
import { callCore, expectSuccess, untilReached } from "./core";
import { openEditor } from "./edit-dialog";
import { expect } from "./fixtures";
import { section } from "./preset-deck";

// 登録すると、詳細に反映されてから詳細の画面に移る
export async function registerBoard(page: Page, name: string) {
  await page.goto("/boards/new");
  await page.getByLabel("名前").fill(name);
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

export type Element = "火" | "地" | "水" | "風" | "無" | "複";
export type Tool =
  | `${Element}属性の土地`
  | "拠点"
  | "チェックポイント"
  | "転送円"
  | "橋"
  | "聖堂"
  | "ほこら"
  | "占い館"
  | "カード屋"
  | "消す";
// core の入力（@oneOf。種類ごとに 1 つだけ書く）の型は、codegen の生成物をそのまま使う
export type Tile = BoardTileInput;
export type Connection = BoardConnectionInput;
export type Pair = BoardTilePairInput;

// 詳細の画面にいるボードのレイアウトを入れる（準備中のものだけ入れられる）
export async function setBoardLayout(
  page: Page,
  layout: {
    width: number;
    height: number;
    tiles: Tile[];
    connections: Connection[];
    // 無ければ空（core は必須なので、送るときに足す）
    pairs?: Pair[];
  },
) {
  const id = new URL(page.url()).pathname.split("/").pop();
  if (!id) throw new Error("ボードの詳細の URL ではありません");
  const read = await callCore(page, boardRevisionQuery, { id });
  expectSuccess(read.board, "Board");
  const changed = await callCore(page, changeBoardLayoutMutation, {
    input: { id, revision: read.board.revision, pairs: [], ...layout },
  });
  expectSuccess(changed.changeBoardLayout, "ChangeBoardLayoutSuccess");
  // 詳細は投影から読むため、入れたレイアウトの版が投影に届くまで待ってから開き直す。大きさの表示で待つと、登録したときの既定
  // （8×8）と同じ大きさでは届く前に通り、古い版のまま公開して「ほかの操作で変わっていた」になった（2026-12-03）
  const revision = changed.changeBoardLayout.revision;
  await untilReached(`ボード ${id} のレイアウトが詳細に届く`, async () => {
    const reached = await callCore(page, boardRevisionQuery, { id });
    return (
      reached.board.__typename === "Board" &&
      revisionReached(reached.board.revision, revision)
    );
  });
  await page.reload();
  await expect(
    page.getByText(`${layout.width}×${layout.height}`, { exact: true }),
  ).toBeVisible();
}

// レイアウトの編集は「レイアウトを編集する」の画面いっぱいのダイアログの中（studio#111）。詳細の格子（表示だけ）と同じ名前の
// マス・つながりがあるので、編集の道具はダイアログの中を、表示を確かめる道具（viewTile 等）は詳細の節の中を探す
export function layoutEditor(page: Page) {
  return page.getByRole("dialog", { name: "レイアウト" });
}

export function layoutView(page: Page) {
  return section(page, "レイアウト");
}

export async function openLayoutEditor(page: Page) {
  return openEditor(page, "レイアウトを編集する", (dialog) =>
    dialog.getByRole("button", { name: "レイアウトを保存する" }),
  );
}

function tileIn(scope: Locator, x: number, y: number) {
  // 置いてあるマスの名前は、種類が付く（「(2, 0) のマス 拠点」。土地は「(1, 0) のマス 火属性の土地」）
  return scope.getByRole("button", {
    name: new RegExp(`^\\(${x}, ${y}\\) のマス`),
  });
}

function connectionIn(
  scope: Locator,
  a: [number, number],
  b: [number, number],
) {
  return scope.getByRole("button", {
    name: `(${a[0]}, ${a[1]}) と (${b[0]}, ${b[1]}) のつながり`,
    exact: true,
  });
}

// 編集のダイアログの中のマス
export function tileButton(page: Page, x: number, y: number) {
  return tileIn(layoutEditor(page), x, y);
}

export function connectionButton(
  page: Page,
  a: [number, number],
  b: [number, number],
) {
  return connectionIn(layoutEditor(page), a, b);
}

// 詳細の格子（表示だけ）のマス
export function viewTile(page: Page, x: number, y: number) {
  return tileIn(layoutView(page), x, y);
}

export function viewConnection(
  page: Page,
  a: [number, number],
  b: [number, number],
) {
  return connectionIn(layoutView(page), a, b);
}

// 道具を選んで、マスを順に押す。編集のダイアログが開いていなければ開く
export async function putTiles(
  page: Page,
  tool: Tool,
  positions: [number, number][],
) {
  if (!(await layoutEditor(page).isVisible())) {
    await openLayoutEditor(page);
  }
  await layoutEditor(page).getByLabel(tool, { exact: true }).check();
  for (const [x, y] of positions) {
    await tileButton(page, x, y).click();
  }
}

// 保存するとダイアログが閉じ、詳細が保存したレイアウトで出し直される
export async function saveLayout(page: Page) {
  const editor = layoutEditor(page);
  await editor.getByRole("button", { name: "レイアウトを保存する" }).click();
  await expect(editor).toHaveCount(0);
}

// 拠点 1 つ・チェックポイント 1 つが、土地を通ってつながった横一列のレイアウト（公開できる）を画面で作って保存する
export async function savePublishableLayout(page: Page) {
  await putTiles(page, "拠点", [[0, 0]]);
  await putTiles(page, "火属性の土地", [[1, 0]]);
  await putTiles(page, "チェックポイント", [[2, 0]]);
  await saveLayout(page);
}

// 公開できるレイアウト（拠点 1 つ・チェックポイント 1 つが、土地を通ってつながった横一列）の公開中のボードを、画面を使わずに入れ、
// 公開用の ID を返す。スターターセットに割り当てる前準備に使う
export async function createPublishedBoard(
  page: Page,
  name: string,
): Promise<string> {
  const registered = await callCore(page, registerBoardMutation, {
    input: { name },
  });
  expectSuccess(registered.registerBoard, "RegisterBoardSuccess");
  const { id } = registered.registerBoard;
  const reached = (revision: string) =>
    untilReached(`ボード ${id} が詳細に届く`, async () => {
      const read = await callCore(page, boardRevisionQuery, { id });
      return (
        read.board.__typename === "Board" &&
        revisionReached(read.board.revision, revision)
      );
    });
  await reached(registered.registerBoard.revision);

  const read = await callCore(page, boardRevisionQuery, { id });
  expectSuccess(read.board, "Board");
  const changed = await callCore(page, changeBoardLayoutMutation, {
    input: {
      id,
      revision: read.board.revision,
      width: 8,
      height: 8,
      tiles: [
        { base: { x: 0, y: 0 } },
        { land: { x: 1, y: 0, element: "FIRE" } },
        { checkpoint: { x: 2, y: 0 } },
      ],
      connections: [
        { a: { x: 0, y: 0 }, b: { x: 1, y: 0 } },
        { a: { x: 1, y: 0 }, b: { x: 2, y: 0 } },
      ],
      pairs: [],
    },
  });
  expectSuccess(changed.changeBoardLayout, "ChangeBoardLayoutSuccess");
  await reached(changed.changeBoardLayout.revision);

  const published = await callCore(page, publishBoardMutation, {
    input: { id, revision: changed.changeBoardLayout.revision },
  });
  expectSuccess(published.publishBoard, "PublishBoardSuccess");
  await reached(published.publishBoard.revision);
  return id;
}
