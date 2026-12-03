import type { Page } from "@playwright/test";
import {
  connectionButton,
  createPublishedBoard,
  layoutEditor,
  layoutView,
  openLayoutEditor,
  putTiles,
  registerBoard,
  saveLayout,
  savePublishableLayout,
  setBoardLayout,
  tileButton,
  viewConnection,
  viewTile,
} from "./board";
import { loginAsOperator, uniqueName } from "./card";
import { expectClosed, openEditor, statusActions } from "./edit-dialog";
import { expect, test } from "./fixtures";

// 名前で絞った一覧の 1 行（登録・保存の後は投影が追いつくまで読み直す）
async function boardRow(page: Page, name: string) {
  await expect(async () => {
    await page.goto(`/boards?name=${encodeURIComponent(name)}`);
    await expect(boardRows(page)).toHaveCount(1, { timeout: 1_000 });
  }).toPass();
  return boardRows(page);
}

function boardRows(page: Page) {
  return page.locator("tbody tr");
}

// マスの中心と、格子の枠の中心の距離（px）
async function centerOffset(page: Page, x: number, y: number) {
  const tile = await tileButton(page, x, y).boundingBox();
  const frame = await viewport(page).boundingBox();
  if (!tile || !frame) throw new Error("位置が取れません");
  return Math.hypot(
    tile.x + tile.width / 2 - (frame.x + frame.width / 2),
    tile.y + tile.height / 2 - (frame.y + frame.height / 2),
  );
}

// 詳細の「用語 → 説明」の説明を返す
function detail(page: Page, term: string) {
  return page
    .locator("dt", { hasText: new RegExp(`^${term}$`) })
    .locator("xpath=following-sibling::dd[1]");
}
test("登録すると詳細の画面に移り、一覧に準備中・8×8 で出る。マスは 0", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("草原");

  await registerBoard(page, name);

  await expect(page).toHaveURL(/\/boards\/[0-9a-f-]{36}$/);
  await expect(detail(page, "状態")).toHaveText("準備中");
  await expect(detail(page, "大きさ")).toHaveText("8×8");
  await expect(detail(page, "マス")).toHaveText("0");
  await expect(detail(page, "つながり")).toHaveText("0");
  await expect(async () => {
    await page.goto(`/boards?name=${encodeURIComponent(name)}`);
    await expect(boardRows(page)).toHaveCount(1, { timeout: 1_000 });
  }).toPass();
  await expect(boardRows(page).first()).toContainText(name);
  await expect(boardRows(page).first()).toContainText("準備中");
  await expect(boardRows(page).first()).toContainText("8×8");
});
test("使われている名前で登録すると名前の重複が表示され、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("砂漠");
  await registerBoard(page, name);

  await page.goto("/boards/new");
  await page.getByLabel("名前").fill(name);
  await page.getByRole("button", { name: "登録する" }).click();

  await expect(page.getByText("この名前はすでに使われています")).toBeVisible();
  await expect(page.getByLabel("名前")).toHaveValue(name);
});

test("名前を変えると詳細の見出しと入力欄が新しい名前になる", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("草原"));
  const renamed = uniqueName("高原");

  const rename = await openEditor(page, "名前を編集する", (d) =>
    d.getByLabel("名前"),
  );
  await rename.getByLabel("名前").fill(renamed);
  await rename.getByRole("button", { name: "名前を変える" }).click();

  await expectClosed(rename);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(renamed);
  const reopened = await openEditor(page, "名前を編集する", (d) =>
    d.getByLabel("名前"),
  );
  await expect(reopened.getByLabel("名前")).toHaveValue(renamed);
});

// レイアウトの編集のダイアログの、公開できない理由の一覧（開いた直後は保存したレイアウト、編集中は今の形を core が判定したもの）
function problemList(page: Page) {
  return layoutEditor(page).getByRole("list", {
    name: "公開できない理由",
  });
}

// 座標のある理由を試すための、拠点から行けないマスが 2 つあるレイアウト
const unreachableLayout: Parameters<typeof setBoardLayout>[1] = {
  width: 8,
  height: 8,
  tiles: [
    { base: { x: 0, y: 0 } },
    { checkpoint: { x: 1, y: 0 } },
    { land: { x: 2, y: 3, element: "FIRE" } },
    { land: { x: 4, y: 5, element: "FIRE" } },
  ],
  connections: [{ a: { x: 0, y: 0 }, b: { x: 1, y: 0 } }],
};

test("拠点が 2 つのレイアウトでは、数が一覧に出て、2 つの拠点に印が付き、項目を押すと拠点へ動いて目立つ", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("二つの拠点"));
  await setBoardLayout(page, {
    width: 8,
    height: 8,
    tiles: [
      { base: { x: 0, y: 0 } },
      { base: { x: 7, y: 7 } },
      { checkpoint: { x: 1, y: 0 } },
    ],
    connections: [],
  });
  await openLayoutEditor(page);

  const item = problemList(page).getByRole("button", {
    name: "拠点が 2 つあります。ちょうど 1 つにしてください",
  });
  await expect(item).toBeVisible();
  await expect(tileButton(page, 0, 0)).toHaveAttribute("data-mark", "base");
  await expect(tileButton(page, 7, 7)).toHaveAttribute("data-mark", "base");
  await expect(tileButton(page, 1, 0)).not.toHaveAttribute("data-mark");
  await expect(tileButton(page, 7, 7)).not.toHaveAttribute("data-focused");

  await item.click();

  // 先頭の拠点が枠の中央へ動き、座標の全部が目立つ
  await expect(tileButton(page, 0, 0)).toHaveAttribute("data-focused", "true");
  await expect(tileButton(page, 7, 7)).toHaveAttribute("data-focused", "true");
  await expect
    .poll(() => centerOffset(page, 0, 0), { message: "枠の中央に動く" })
    .toBeLessThan(3);
});

test("拠点を 2 つ置くと保存せずに数が一覧に出て、つながりを切ると行けないマスが一覧と印に出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("置きながら確かめる"));
  await savePublishableLayout(page);
  await openLayoutEditor(page);
  await expect(
    layoutEditor(page).getByText("公開できます", { exact: true }),
  ).toBeVisible();

  // 拠点をもう 1 つ置く
  await putTiles(page, "拠点", [[3, 0]]);
  await expect(
    problemList(page).getByRole("button", {
      name: "拠点が 2 つあります。ちょうど 1 つにしてください",
    }),
  ).toBeVisible();
  await expect(tileButton(page, 3, 0)).toHaveAttribute("data-mark", "base");

  // 消すと「公開できます」に戻る
  await putTiles(page, "消す", [[3, 0]]);
  await expect(
    layoutEditor(page).getByText("公開できます", { exact: true }),
  ).toBeVisible();

  // つながりを切ると、チェックポイントに行けなくなる
  await connectionButton(page, [1, 0], [2, 0]).click();
  await expect(
    problemList(page).getByText("拠点から行けないマスが 1 つあります"),
  ).toBeVisible();
  await expect(tileButton(page, 2, 0)).toHaveAttribute(
    "data-mark",
    "unreachable",
  );
});

test("公開しようとして理由が残っていると、公開の操作にも同じ一覧が出て準備中のまま", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("公開の失敗"));
  await setBoardLayout(page, unreachableLayout);

  const publish = statusActions(page);
  await publish.getByRole("button", { name: "公開する" }).click();

  const list = publish.getByRole("list", { name: "公開できない理由" });
  await expect(
    list.getByText("拠点から行けないマスが 2 つあります"),
  ).toBeVisible();
  // 公開の操作の一覧は文言だけで、座標の文字の羅列は出さない
  await expect(list.getByRole("button")).toHaveCount(0);
  await expect(list).not.toContainText("(2, 3)");
  await expect(detail(page, "状態")).toHaveText("準備中");
});

test("画面でマスを置いて間の印でつながりを切る・つなぐと、保存した数が詳細に出て、公開できる", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("一本道"));
  await openLayoutEditor(page);

  // 空のボードの理由には座標が無いので、押せる項目も印も無い。マスの無い側の間の印は押せない
  const list = problemList(page);
  await expect(
    list.getByText("拠点がありません。ちょうど 1 つ置いてください"),
  ).toBeVisible();
  await expect(list.getByRole("button")).toHaveCount(0);
  await expect(page.locator("[data-mark]")).toHaveCount(0);
  await expect(connectionButton(page, [0, 0], [1, 0])).toBeDisabled();

  await putTiles(page, "拠点", [[0, 0]]);
  await putTiles(page, "火属性の土地", [[1, 0]]);
  await putTiles(page, "チェックポイント", [[2, 0]]);

  // 置いたマスは隣とつながる
  await expect(tileButton(page, 1, 0)).toHaveAccessibleName(
    "(1, 0) のマス 火属性の土地",
  );
  const between = connectionButton(page, [0, 0], [1, 0]);
  await expect(between).toHaveAttribute("aria-pressed", "true");
  await expect(connectionButton(page, [1, 0], [2, 0])).toHaveAttribute(
    "aria-pressed",
    "true",
  );

  await between.click();
  await expect(between).toHaveAttribute("aria-pressed", "false");
  await saveLayout(page);
  await expect(detail(page, "マス")).toHaveText("3");
  await expect(detail(page, "つながり")).toHaveText("1");
  await expect(viewConnection(page, [0, 0], [1, 0])).toHaveAttribute(
    "aria-pressed",
    "false",
  );

  // 開き直すと、保存したつながりで編集を続けられる
  await openLayoutEditor(page);
  await between.click();
  await expect(between).toHaveAttribute("aria-pressed", "true");
  await saveLayout(page);
  await expect(detail(page, "つながり")).toHaveText("2");

  const publish = statusActions(page);
  await publish.getByRole("button", { name: "公開する" }).click();
  await expect(publish.getByText("公開しました")).toBeVisible();
  await expect(detail(page, "状態")).toHaveText("公開中");
});

// 手順が多く負荷が高いときにテストの上限を超えたので、マスの種類と、転送円・橋の対の番号に分けた（studio#108）
test("属性ごとの土地・拠点・チェックポイント・施設 4 つを置いて保存すると、詳細を開き直しても、種類・属性ごと出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("全部の種類"));

  const elements = ["火", "地", "水", "風", "無", "複"] as const;
  for (const [x, element] of elements.entries()) {
    await putTiles(page, `${element}属性の土地`, [[x, 0]]);
  }
  await putTiles(page, "拠点", [[0, 1]]);
  await putTiles(page, "チェックポイント", [[1, 1]]);
  // 施設は文字でなく線画の記号で見せる（記号の対応は単体テストの board-paint.test.ts の tileSymbol で確かめる）
  const facilities = ["聖堂", "ほこら", "占い館", "カード屋"] as const;
  for (const [x, tool] of facilities.entries()) {
    await putTiles(page, tool, [[x, 2]]);
  }
  await saveLayout(page);
  await page.reload();

  for (const [x, element] of elements.entries()) {
    await expect(viewTile(page, x, 0)).toHaveAccessibleName(
      `(${x}, 0) のマス ${element}属性の土地`,
    );
  }
  await expect(viewTile(page, 0, 1)).toHaveAccessibleName("(0, 1) のマス 拠点");
  await expect(viewTile(page, 1, 1)).toHaveAccessibleName(
    "(1, 1) のマス チェックポイント",
  );
  for (const [x, tool] of facilities.entries()) {
    await expect(viewTile(page, x, 2)).toHaveAccessibleName(
      `(${x}, 2) のマス ${tool}`,
    );
  }
  await expect(layoutView(page).getByLabel("凡例")).toHaveText(
    "拠点チェックポイント火属性の土地地属性の土地水属性の土地風属性の土地無属性の土地複属性の土地転送円橋聖堂ほこら占い館カード屋",
  );
});

test("転送円と橋の対を置いて保存すると、詳細を開き直しても、対の番号ごと出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("対"));

  // 1 つ目は相手待ちで、相手のいない印の「?」が出る
  await putTiles(page, "転送円", [[0, 4]]);
  await expect(tileButton(page, 0, 4)).toHaveAccessibleName(
    /^\(0, 4\) のマス 転送円 相手なし（相手待ち）/,
  );
  await expect(tileButton(page, 0, 4)).toHaveText("?");
  await putTiles(page, "転送円", [[3, 4]]);
  await putTiles(page, "橋", [
    [0, 6],
    [3, 6],
  ]);
  await saveLayout(page);
  await page.reload();

  // 行けないマスの印の説明が末尾に付くので、番号までを確かめる
  await expect(viewTile(page, 0, 4)).toHaveAccessibleName(
    /^\(0, 4\) のマス 転送円 1-1/,
  );
  await expect(viewTile(page, 3, 4)).toHaveAccessibleName(
    /^\(3, 4\) のマス 転送円 1-2/,
  );
  await expect(viewTile(page, 0, 4)).toHaveText("1-1");
  await expect(viewTile(page, 3, 6)).toHaveAccessibleName(
    /^\(3, 6\) のマス 橋 1-2/,
  );
});

test("公開中は、格子も既定のルールも表示だけで出て、編集の操作と入力欄は出ない", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("一本道"));
  await savePublishableLayout(page);
  const publish = statusActions(page);
  await publish.getByRole("button", { name: "公開する" }).click();
  await expect(detail(page, "状態")).toHaveText("公開中");

  await expect(viewTile(page, 1, 0)).toHaveAccessibleName(
    "(1, 0) のマス 火属性の土地",
  );
  await expect(viewTile(page, 1, 0)).toBeDisabled();
  await expect(viewConnection(page, [0, 0], [1, 0])).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(
    page.getByRole("button", { name: "レイアウトを編集する" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "既定のルールを編集する" }),
  ).toHaveCount(0);

  await expect(detail(page, "目標の魔力")).toHaveText("8000");
  await expect(detail(page, "開始時の魔力")).toHaveText("600");
  await expect(detail(page, "周回のボーナス")).toHaveText("300");
  await expect(detail(page, "チェックポイントのボーナス")).toHaveText("100");
  await expect(detail(page, "ラウンドの上限")).toHaveText("30");
  await expect(detail(page, "サイコロの目（最小）")).toHaveText("1");
  await expect(detail(page, "サイコロの目（最大）")).toHaveText("6");
  await expect(detail(page, "土地の価値の基準")).toHaveText("100");
  await expect(detail(page, "周回のボーナス（領地 1 つあたり）")).toHaveText(
    "20",
  );
  await expect(page.getByLabel("目標の魔力")).toHaveCount(0);
});

test("置いてあるマスより幅を小さくした値では保存できず、マスを消すと入力した幅になる", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("狭い"));
  await putTiles(page, "火属性の土地", [[5, 0]]);

  const editor = layoutEditor(page);
  const width = editor.getByLabel("幅");
  await expect(width).toHaveAttribute("min", "6");
  await width.fill("3");
  await editor.getByRole("button", { name: "レイアウトを保存する" }).click();

  // 入力の下限でブラウザが送信を止める
  expect(
    await width.evaluate((input: HTMLInputElement) => input.validity.valid),
  ).toBe(false);
  await expect(editor).toBeVisible();
  await expect(tileButton(page, 5, 0)).toHaveAccessibleName(
    "(5, 0) のマス 火属性の土地",
  );

  // 入力欄に残っている 3 に、格子が合う
  await putTiles(page, "消す", [[5, 0]]);
  await expect(tileButton(page, 3, 0)).toHaveCount(0);
  await expect(tileButton(page, 2, 0)).toBeVisible();
});

// 公開中・使用不可では、名前・レイアウト・既定のルールの編集と削除を出さない
async function expectNoEditors(page: Page) {
  for (const name of [
    "名前を編集する",
    "レイアウトを編集する",
    "既定のルールを編集する",
  ]) {
    await expect(page.getByRole("button", { name })).toHaveCount(0);
  }
  await expect(
    statusActions(page).getByRole("button", { name: "削除する" }),
  ).toHaveCount(0);
}

test("公開すると変更と削除ができなくなり、使用不可にすると公開し直せる", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("一本道"));
  await savePublishableLayout(page);

  const publish = statusActions(page);
  await publish.getByRole("button", { name: "公開する" }).click();
  await expect(publish.getByText("公開しました")).toBeVisible();
  await expect(detail(page, "状態")).toHaveText("公開中");
  await expectNoEditors(page);

  await publish.getByRole("button", { name: "使用不可にする" }).click();
  await expect(publish.getByText("使用不可にしました")).toBeVisible();
  await expect(detail(page, "状態")).toHaveText("使用不可");
  await expectNoEditors(page);

  await publish.getByRole("button", { name: "公開する" }).click();
  await expect(detail(page, "状態")).toHaveText("公開中");
});

test("状態で絞り込むと、その状態のボードだけが出る", async ({ page }) => {
  await loginAsOperator(page);
  const name = uniqueName("草原");
  await registerBoard(page, name);
  await expect(async () => {
    await page.goto(`/boards?name=${encodeURIComponent(name)}`);
    await expect(boardRows(page)).toHaveCount(1, { timeout: 1_000 });
  }).toPass();

  await page.getByLabel("公開中").check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(/status=PUBLISHED/);
  await expect(page.getByText("ボードがありません")).toBeVisible();

  await page.getByLabel("公開中").uncheck();
  await page.getByLabel("準備中").check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(/status=DRAFT/);
  await expect(boardRows(page)).toHaveCount(1);
  await expect(boardRows(page).first()).toContainText(name);
});

test("削除を確かめてから削除すると一覧の画面に移り、詳細は見つからなくなる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("砂漠");
  await registerBoard(page, name);
  const boardURL = new URL(page.url()).pathname;

  const del = statusActions(page);
  await del.getByRole("button", { name: "削除する" }).click();
  await expect(
    del.getByText(`「${name}」を削除します。よろしいですか？`),
  ).toBeVisible();
  await del.getByRole("button", { name: "削除する" }).click();

  await expect(page).toHaveURL(/\/boards$/);
  await expect(async () => {
    await page.goto(boardURL);
    await expect(page.getByText("このボードは見つかりません")).toBeVisible({
      timeout: 1_000,
    });
  }).toPass();
});

test("ほかの画面で先に公開されていると、名前は変わらず、最新の状態に切り替わって変更の欄が無くなる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("一本道");
  await registerBoard(page, name);
  await savePublishableLayout(page);
  const other = await page.context().newPage();
  await other.goto(page.url());
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(name);
  const stale = other.getByRole("dialog");
  await expect(async () => {
    await other.getByRole("button", { name: "名前を編集する" }).click();
    await expect(stale.getByLabel("名前")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const publish = statusActions(page);
  await publish.getByRole("button", { name: "公開する" }).click();
  await expect(publish.getByText("公開しました")).toBeVisible();

  // もう 1 つのページは、変わる前の詳細のままダイアログを開いておいた（開き直すと読み直して、変わった後の版になる）
  await stale.getByLabel("名前").fill(uniqueName("高原"));
  await stale.getByRole("button", { name: "名前を変える" }).click();

  // 公開すると revision が進むため、先に変えられたことになり、出し直した画面は公開中のものになる
  await expect(detail(other, "状態")).toHaveText("公開中");
  await expect(stale).toHaveCount(0);
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(name);
});

// 「既定のルールを編集する」のダイアログを開く
function openRulesEditor(page: Page) {
  return openEditor(page, "既定のルールを編集する", (d) =>
    d.getByLabel("目標の魔力"),
  );
}

// 編集のダイアログの格子の枠（表示の倍率は data-scale）
function viewport(page: Page) {
  return layoutEditor(page).locator("[data-scale]");
}

async function scaleOf(page: Page) {
  return Number(await viewport(page).getAttribute("data-scale"));
}

test("格子をドラッグしてもマスは置かれない", async ({ page }) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("ドラッグ"));
  await openLayoutEditor(page);
  const box = await tileButton(page, 3, 3).boundingBox();
  if (!box) throw new Error("マスの位置が取れません");
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;

  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 40, y + 10, { steps: 5 });
  await page.mouse.up();

  await expect(tileButton(page, 3, 3)).toHaveAccessibleName("(3, 3) のマス");
  await expect(detail(page, "マス")).toHaveText("0");
  await expect(
    layoutEditor(page).getByRole("button", {
      name: /のマス 火属性の土地/,
    }),
  ).toHaveCount(0);
});

test("拡大・縮小・全体を表示のボタンで、表示の倍率が変わる", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("倍率"));
  const editor = await openLayoutEditor(page);
  await expect(viewport(page)).toHaveAttribute("data-scale", /.+/);
  const fitted = await scaleOf(page);

  await editor.getByRole("button", { name: "拡大" }).click();
  expect(await scaleOf(page)).toBeGreaterThan(fitted);
  await editor.getByRole("button", { name: "縮小" }).click();
  await editor.getByRole("button", { name: "縮小" }).click();
  expect(await scaleOf(page)).toBeLessThan(fitted);
  await editor.getByRole("button", { name: "全体を表示" }).click();
  expect(await scaleOf(page)).toBeCloseTo(fitted, 3);
});

test("Z・X・0 のキーで拡大・縮小・全体を表示ができ、入力欄の中では効かない", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("キー"));
  const editor = await openLayoutEditor(page);
  await expect(viewport(page)).toHaveAttribute("data-scale", /.+/);
  const fitted = await scaleOf(page);

  await page.keyboard.press("z");
  await expect.poll(() => scaleOf(page)).toBeGreaterThan(fitted);
  await page.keyboard.press("0");
  await expect.poll(() => scaleOf(page)).toBeCloseTo(fitted, 3);
  await page.keyboard.press("x");
  await expect.poll(() => scaleOf(page)).toBeLessThan(fitted);
  await page.keyboard.press("0");
  await expect.poll(() => scaleOf(page)).toBeCloseTo(fitted, 3);

  await editor.getByLabel("幅").focus();
  await page.keyboard.press("z");
  await expect.poll(() => scaleOf(page)).toBeCloseTo(fitted, 3);
});

test("幅・高さが最大のボードでも、端のマスを押せる", async ({ page }) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("広い"));
  const editor = await openLayoutEditor(page);
  const max = await editor.getByLabel("幅").getAttribute("max");
  await editor.getByLabel("幅").fill(String(max));
  await editor.getByLabel("高さ").fill(String(max));
  const last = Number(max) - 1;

  await putTiles(page, "拠点", [[last, last]]);

  await expect(tileButton(page, last, last)).toHaveAccessibleName(
    `(${last}, ${last}) のマス 拠点`,
  );
});

test("準備中のボードの既定のルールを変えて保存すると、詳細と開き直したダイアログに変えた値が出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("ルール"));
  const rules = await openRulesEditor(page);
  await expect(rules.getByLabel("目標の魔力")).toHaveValue("8000");

  await rules.getByLabel("目標の魔力").fill("12000");
  await rules.getByLabel("開始時の魔力").fill("0");
  await rules.getByLabel("周回のボーナス", { exact: true }).fill("500");
  await rules.getByLabel("チェックポイントのボーナス").fill("100");
  await rules.getByLabel("ラウンドの上限").fill("20");
  await rules.getByLabel("サイコロの目（最小）").fill("2");
  await rules.getByLabel("サイコロの目（最大）").fill("12");
  await rules.getByLabel("土地の価値の基準").fill("150");
  await rules.getByLabel("周回のボーナス（領地 1 つあたり）").fill("40");
  await rules.getByRole("button", { name: "ルールを保存する" }).click();

  await expectClosed(rules);
  await expect(detail(page, "目標の魔力")).toHaveText("12000");
  await expect(detail(page, "開始時の魔力")).toHaveText("0");
  await expect(detail(page, "周回のボーナス")).toHaveText("500");
  await expect(detail(page, "チェックポイントのボーナス")).toHaveText("100");
  await expect(detail(page, "ラウンドの上限")).toHaveText("20");
  await expect(detail(page, "サイコロの目（最小）")).toHaveText("2");
  await expect(detail(page, "サイコロの目（最大）")).toHaveText("12");
  await expect(detail(page, "土地の価値の基準")).toHaveText("150");
  await expect(detail(page, "周回のボーナス（領地 1 つあたり）")).toHaveText(
    "40",
  );
  const reopened = await openRulesEditor(page);
  await expect(reopened.getByLabel("目標の魔力")).toHaveValue("12000");
  await expect(
    reopened.getByLabel("周回のボーナス（領地 1 つあたり）"),
  ).toHaveValue("40");
});

test("決まりに反する既定のルールを保存すると誤りが出て、入力した値が残り、保存した値は変わらない", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("ルール"));
  const rules = await openRulesEditor(page);
  const save = rules.getByRole("button", { name: "ルールを保存する" });

  await rules.getByLabel("目標の魔力").fill("0");
  await save.click();
  await expect(
    rules.getByText("目標の魔力は 1 以上にしてください"),
  ).toBeVisible();
  await expect(rules.getByLabel("目標の魔力")).toHaveValue("0");

  await rules.getByLabel("目標の魔力").fill("600");
  await save.click();
  await expect(
    rules.getByText("目標の魔力は開始時の魔力より大きくしてください"),
  ).toBeVisible();

  await rules.getByLabel("目標の魔力").fill("8000");
  await rules.getByLabel("周回のボーナス", { exact: true }).fill("-100");
  await rules.getByLabel("ラウンドの上限").fill("0");
  await rules.getByLabel("サイコロの目（最小）").fill("4");
  // 最大と最小が同じだとサイコロを振る意味が無いので、同じでも誤り
  await rules.getByLabel("サイコロの目（最大）").fill("4");
  await save.click();
  await expect(
    rules.getByText("周回のボーナスは 0 以上にしてください"),
  ).toBeVisible();
  await expect(
    rules.getByText("ラウンドの上限は 1 以上にしてください"),
  ).toBeVisible();
  await expect(
    rules.getByText(
      "サイコロの目（最大）はサイコロの目（最小）より大きくしてください",
    ),
  ).toBeVisible();

  // 誤りではダイアログを閉じず、詳細の値も変わらない
  await expect(rules).toBeVisible();
  await page.reload();
  await expect(detail(page, "目標の魔力")).toHaveText("8000");
  await expect(detail(page, "周回のボーナス")).toHaveText("300");
  await expect(detail(page, "サイコロの目（最大）")).toHaveText("6");
});

// 手順が多く負荷が高いときにテストの上限を超えたので、マスの数と既定のルールと、状態ごとの公開できない理由の出し分けに分けた（studio#108）
test("一覧に、マスの数（土地・拠点・チェックポイント・転送円・橋・施設）と既定のルールが出て、公開できる準備中のボードには「公開できます」が出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const ready = uniqueName("公開可");
  await registerBoard(page, ready);
  // 拠点から行ける一本道に、土地・施設・転送円と橋の対を足す（対は道として数えられる）
  await putTiles(page, "拠点", [[0, 0]]);
  await putTiles(page, "火属性の土地", [
    [1, 0],
    [2, 0],
  ]);
  await putTiles(page, "水属性の土地", [[3, 0]]);
  await putTiles(page, "チェックポイント", [[4, 0]]);
  await putTiles(page, "聖堂", [[0, 1]]);
  await putTiles(page, "ほこら", [[1, 1]]);
  await putTiles(page, "占い館", [[2, 1]]);
  await putTiles(page, "カード屋", [[3, 1]]);
  await putTiles(page, "転送円", [
    [5, 0],
    [7, 0],
  ]);
  await putTiles(page, "橋", [
    [0, 2],
    [2, 2],
  ]);
  await saveLayout(page);

  const readyRow = await boardRow(page, ready);
  // マスの数は凡例と同じ並びの札（種類の名前は読み上げ用の見えない文字）
  await expect(
    readyRow.getByRole("list", { name: "マスの数" }).getByRole("listitem"),
  ).toHaveText([
    "拠点 1",
    "チェックポイント 1",
    "火属性の土地 2",
    "地属性の土地 0",
    "水属性の土地 1",
    "風属性の土地 0",
    "無属性の土地 0",
    "複属性の土地 0",
    "転送円 2",
    "橋 2",
    "聖堂 1",
    "ほこら 1",
    "占い館 1",
    "カード屋 1",
  ]);
  // 既定のルールは 1 項目 1 列（見出しと同じ並び）
  await expect(readyRow.getByRole("cell")).toContainText([
    "8000",
    "600",
    "300",
    "100",
    "30",
    "1",
    "6",
  ]);
  await expect(
    page.getByRole("columnheader", { name: "目標の魔力" }),
  ).toBeVisible();
  await expect(readyRow).toContainText("公開できます");
});

test("一覧の公開できない理由の数は準備中のボードだけに出て、公開中のボードには出ない", async ({
  page,
}) => {
  await loginAsOperator(page);
  const problem = uniqueName("理由あり");
  await registerBoard(page, problem);
  // 公開中のボードは前準備なので、画面を通さずに入れる（公開の流れは「公開すると変更と削除ができなくなり…」で確かめる）
  const published = uniqueName("公開済");
  await createPublishedBoard(page, published);

  // 空のボードの理由は、拠点の数とチェックポイントの 2 件
  await expect(await boardRow(page, problem)).toContainText(
    "公開できない理由 2 件",
  );
  const publishedRow = await boardRow(page, published);
  await expect(publishedRow).toContainText("8000");
  await expect(publishedRow).not.toContainText("公開できない理由");
  await expect(publishedRow).not.toContainText("公開できます");
});

test("転送円の相手待ちはインクの点線の枠と凡例の印の欄に出て、道具を変えると外れ、転送円の道具に戻しても無い", async ({
  page,
}) => {
  await loginAsOperator(page);
  await registerBoard(page, uniqueName("相手待ち"));
  const editor = await openLayoutEditor(page);
  await putTiles(page, "転送円", [[0, 0]]);

  await expect(tileButton(page, 0, 0)).toHaveAttribute("data-waiting", "true");
  await expect(editor.getByRole("list", { name: "印" })).toContainText(
    "相手待ちの枠",
  );

  await editor.getByLabel("拠点", { exact: true }).check();
  await expect(editor.locator("[data-waiting]")).toHaveCount(0);
  await expect(editor.getByText("相手待ちの枠")).toHaveCount(0);
  await editor.getByLabel("転送円", { exact: true }).check();
  await expect(editor.locator("[data-waiting]")).toHaveCount(0);
  await expect(editor.getByText("相手待ちの枠")).toHaveCount(0);
});
