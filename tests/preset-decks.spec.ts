import type { Page } from "@playwright/test";
import { createDraftCreatures, loginAsOperator, uniqueName } from "./card";
import { searchCards, section } from "./deck";
import { expectClosed, openEditor, statusActions } from "./edit-dialog";
import { expect, test } from "./fixtures";
import {
  createPresetDeck,
  createTenCreatures,
  registerPresetDeck,
} from "./preset-deck";

// 前準備（カード・プリセットデッキ）は GraphQL で入れ（tests/core.ts）、確かめる画面の操作だけを画面でする。
// 画面で空から登録する流れは、1 本目のテストで確かめている

function deckRows(page: Page) {
  return page.locator("tbody tr");
}

test("空から登録すると詳細の画面に移り、一覧に準備中・合計 0 枚で出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("火・地");

  await registerPresetDeck(page, name);

  await expect(page).toHaveURL(/\/preset-decks\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("definition").first()).toHaveText("準備中");
  await expect(section(page, "入れたカード")).toContainText(
    "カードが入っていません",
  );
  await expect(async () => {
    await page.goto(`/preset-decks?name=${encodeURIComponent(name)}`);
    await expect(deckRows(page)).toHaveCount(1, { timeout: 1_000 });
  }).toPass();
  await expect(deckRows(page).first()).toContainText(name);
  await expect(deckRows(page).first()).toContainText("準備中");
  await expect(deckRows(page).first().locator("td").nth(2)).toHaveText("0");
});

test("使われている名前で登録すると名前の重複が表示され、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("水・風");
  await createPresetDeck(page, name);

  await page.goto("/preset-decks/new");
  await page.getByLabel("名前").fill(name);
  await page.getByRole("button", { name: "登録する" }).click();

  await expect(page.getByText("この名前はすでに使われています")).toBeVisible();
  await expect(page.getByLabel("名前")).toHaveValue(name);
});

test("名前を変えると詳細の見出しと入力欄が新しい名前になる", async ({
  page,
}) => {
  await loginAsOperator(page);
  await page.goto(await createPresetDeck(page, uniqueName("火・地")));
  const renamed = uniqueName("炎・大地");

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

test("公開中のカードだけを探して枚数を保存すると入れたカードに出て、0 にすると外れる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const { id, names: cards } = await createTenCreatures(page);
  // 新しく入れられるのは公開中のカードだけなので（core#228）、同じ名前で探しても準備中のカードは出ない
  await createDraftCreatures(page, [`draft-${id}`], id);
  const deckURL = await createPresetDeck(page, uniqueName("火・地"));
  await searchCards(page, deckURL, id, 10);
  await expect(
    section(page, "カードを探す").getByText(`draft-${id}`),
  ).toHaveCount(0);
  const candidates = section(page, "カードを探す");
  for (const card of cards) {
    await candidates.getByLabel(`${card}の枚数`).fill("4");
  }
  await candidates.getByRole("button", { name: "枚数を保存する" }).click();
  await expect(candidates.getByText("枚数を保存しました")).toBeVisible();
  // 保存してもダイアログ（?edit=cards）は開いたままで、左の「デッキの中身」に出る（studio#111）

  const deckCards = section(page, "デッキの中身");
  await expect(deckCards.locator("[data-card]")).toHaveCount(10);
  await expect(page.getByRole("definition").nth(1)).toHaveText("40");

  await deckCards.getByLabel(`${cards[0]}の枚数`).fill("0");
  await deckCards.getByRole("button", { name: "枚数を保存する" }).click();

  await expect(deckCards.getByText("枚数を保存しました")).toBeVisible();
  await expect(deckCards.getByLabel(`${cards[0]}の枚数`)).toHaveCount(0);
  await expect(page.getByRole("definition").nth(1)).toHaveText("36");
});

test("合計が 40 枚でなくても公開でき、公開中・使用不可でも名前と入れたカードを変えられ、削除だけができない", async ({
  page,
}) => {
  await loginAsOperator(page);
  await page.goto(await createPresetDeck(page, uniqueName("作りかけ")));

  // 公開の条件（合計・カードの状態）は使うとき・選ぶときに確かめるため、公開では確かめない（core#223）
  const publish = statusActions(page);
  await publish.getByRole("button", { name: "公開する" }).click();
  await expect(publish.getByText("公開しました")).toBeVisible();
  await expect(page.getByRole("definition").first()).toHaveText("公開中");
  await expect(
    statusActions(page).getByRole("button", { name: "削除する" }),
  ).toHaveCount(0);
  await expect(
    page.getByRole("button", { name: "名前を編集する" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "入れたカードを編集する" }),
  ).toBeVisible();

  await publish.getByRole("button", { name: "使用不可にする" }).click();
  await expect(publish.getByText("使用不可にしました")).toBeVisible();
  await expect(page.getByRole("definition").first()).toHaveText("使用不可");
  const renamed = uniqueName("炎・大地");
  const rename = await openEditor(page, "名前を編集する", (d) =>
    d.getByLabel("名前"),
  );
  await rename.getByLabel("名前").fill(renamed);
  await rename.getByRole("button", { name: "名前を変える" }).click();
  await expectClosed(rename);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(renamed);

  // 使用不可から公開に戻せる。戻したら使用不可にして終える
  await publish.getByRole("button", { name: "公開する" }).click();
  await expect(page.getByRole("definition").first()).toHaveText("公開中");
  await publish.getByRole("button", { name: "使用不可にする" }).click();
  await expect(page.getByRole("definition").first()).toHaveText("使用不可");
});
test("状態で絞り込むと、その状態のプリセットデッキだけが出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("火・地");
  await createPresetDeck(page, name);
  await expect(async () => {
    await page.goto(`/preset-decks?name=${encodeURIComponent(name)}`);
    await expect(deckRows(page)).toHaveCount(1, { timeout: 1_000 });
  }).toPass();

  await page.getByLabel("公開中").check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(/status=PUBLISHED/);
  await expect(page.getByText("プリセットデッキがありません")).toBeVisible();

  await page.getByLabel("公開中").uncheck();
  await page.getByLabel("準備中").check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(/status=DRAFT/);
  await expect(deckRows(page)).toHaveCount(1);
  await expect(deckRows(page).first()).toContainText(name);
});

test("削除を確かめてから削除すると一覧の画面に移り、詳細は見つからなくなる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("水・風");
  const deckURL = await createPresetDeck(page, name);
  await page.goto(deckURL);

  const del = statusActions(page);
  await del.getByRole("button", { name: "削除する" }).click();
  await expect(
    del.getByText(`「${name}」を削除します。よろしいですか？`),
  ).toBeVisible();
  await del.getByRole("button", { name: "削除する" }).click();

  await expect(page).toHaveURL(/\/preset-decks$/);
  await expect(async () => {
    await page.goto(deckURL);
    await expect(
      page.getByText("このプリセットデッキは見つかりません"),
    ).toBeVisible({
      timeout: 1_000,
    });
  }).toPass();
});

test("ほかの画面で先に削除されていると、古い画面からの操作は出し直さずに削除済みと知らせる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("火・地");
  const deckURL = await createPresetDeck(page, name);
  await page.goto(deckURL);
  const other = await page.context().newPage();
  await other.goto(deckURL);
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(name);

  const del = statusActions(page);
  await del.getByRole("button", { name: "削除する" }).click();
  await del.getByRole("button", { name: "削除する" }).click();
  await expect(page).toHaveURL(/\/preset-decks$/);

  // 6 つのリソースの画面は同じ形で削除済みを扱うので、プリセットデッキで代表して確かめる（studio#116）。
  // 出し直すと「見つからない」になり削除されたと分からないため、古い画面のまま文言を出す
  await statusActions(other).getByRole("button", { name: "公開する" }).click();
  await expect(other.getByText("すでに削除されています")).toBeVisible();
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(name);
});

test("ほかの画面で先に名前を変えられていると、名前は変わらず、最新の名前に切り替わる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const deckURL = await createPresetDeck(page, uniqueName("火・地"));
  await page.goto(deckURL);
  const other = await page.context().newPage();
  await other.goto(deckURL);
  const stale = other.getByRole("dialog");
  await expect(async () => {
    await other.getByRole("button", { name: "名前を編集する" }).click();
    await expect(stale.getByLabel("名前")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const first = uniqueName("炎・大地");
  const rename = await openEditor(page, "名前を編集する", (d) =>
    d.getByLabel("名前"),
  );
  await rename.getByLabel("名前").fill(first);
  await rename.getByRole("button", { name: "名前を変える" }).click();
  await expectClosed(rename);

  // もう 1 つのページは、変わる前の詳細のままダイアログを開いておいた（開き直すと読み直して、変わった後の版になる）
  await stale.getByLabel("名前").fill(uniqueName("水・風"));
  await stale.getByRole("button", { name: "名前を変える" }).click();

  // 名前の変更どうしは同じ名前の持ち主のタグを書くため、先に変えられたことになり、出し直した画面は先の名前になる。
  // 名前はどの状態でも変えられるので、ダイアログは開いたまま理由を出す
  await expect(
    stale.getByText("ほかの操作で変わっていたため、変えませんでした"),
  ).toBeVisible();
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(first);
});
