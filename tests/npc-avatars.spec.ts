import type { Page } from "@playwright/test";
import { loginAsOperator, uniqueName } from "./card";
import { section } from "./deck";
import {
  closeEditor,
  expectClosed,
  openEditor,
  statusActions,
} from "./edit-dialog";
import { expect, test } from "./fixtures";
import { createNpcAvatar, createPublishedNpcAvatar } from "./npc-avatar";
import { createPublishedNpcDeck } from "./npc-deck";
import { createPublishedNpcMindset } from "./npc-mindset";

// 前準備の NPC のアバターは GraphQL で入れ（tests/npc-avatar.ts）、確かめる画面の操作だけを画面でする。
// 画面で登録する流れは、1 本目のテストで確かめている。名前は 20 文字までのため、uniqueName の元は短くする

function avatarRows(page: Page) {
  return page.locator("tbody tr");
}

// 詳細の「用語 → 説明」の説明を返す
function detail(page: Page, term: string) {
  return page
    .locator("dt", { hasText: new RegExp(`^${term}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

// 公開済み・使用不可でも、名前・使うデッキ・使う思考パターンの編集は出し、削除だけを出さない（core#226）
async function expectEditorsWithoutDelete(page: Page) {
  await expect(
    page.getByRole("button", { name: "名前を編集する" }),
  ).toBeVisible();
  for (const name of ["使うデッキを編集する", "使う思考パターンを編集する"]) {
    await expect(page.getByRole("link", { name })).toBeVisible();
  }
  await expect(
    statusActions(page).getByRole("button", { name: "削除する" }),
  ).toHaveCount(0);
}

test("登録すると詳細の画面に移り、一覧に使用可・未公開で出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("炎の剣士");

  await page.goto("/npc-avatars/new");
  await page.getByLabel("名前").fill(name);
  await page.getByRole("button", { name: "登録する" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page).toHaveURL(/\/npc-avatars\/[0-9a-f-]{36}$/);
  await expect(detail(page, "使用可否")).toHaveText("使用可");
  await expect(detail(page, "公開")).toHaveText("未公開");
  await expect(async () => {
    await page.goto(`/npc-avatars?name=${encodeURIComponent(name)}`);
    await expect(avatarRows(page)).toHaveCount(1, { timeout: 1_000 });
  }).toPass();
  await expect(avatarRows(page).first()).toContainText(name);
  await expect(avatarRows(page).first()).toContainText("未公開");
});

test("使われている名前で登録すると名前の重複が表示され、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("森の番人");
  await createNpcAvatar(page, name);

  await page.goto("/npc-avatars/new");
  await page.getByLabel("名前").fill(name);
  await page.getByRole("button", { name: "登録する" }).click();

  await expect(page.getByText("この名前はすでに使われています")).toBeVisible();
  await expect(page.getByLabel("名前")).toHaveValue(name);
});

test("名前を変えると詳細の見出しと入力欄が新しい名前になる", async ({
  page,
}) => {
  await loginAsOperator(page);
  await page.goto(await createNpcAvatar(page, uniqueName("見習い")));
  const renamed = uniqueName("魔術師");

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

test("公開済み・使用不可でも名前と割り当てを変えられ、削除だけができず、使用可に戻せる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const id = await createPublishedNpcAvatar(page, uniqueName("炎の剣士"));
  await page.goto(`/npc-avatars/${id}`);

  await expect(detail(page, "使用可否")).toHaveText("使用可");
  await expect(detail(page, "公開")).toHaveText("公開済み");
  await expectEditorsWithoutDelete(page);

  const state = statusActions(page);
  await state.getByRole("button", { name: "使用不可にする" }).click();
  await expect(state.getByText("使用不可にしました")).toBeVisible();
  await expect(detail(page, "使用可否")).toHaveText("使用不可");
  await expect(detail(page, "公開")).toHaveText("変更あり");
  await expectEditorsWithoutDelete(page);
  const renamed = uniqueName("森の番人");
  const rename = await openEditor(page, "名前を編集する", (d) =>
    d.getByLabel("名前"),
  );
  await rename.getByLabel("名前").fill(renamed);
  await rename.getByRole("button", { name: "名前を変える" }).click();
  await expectClosed(rename);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(renamed);

  await state.getByRole("button", { name: "使用可に戻す" }).click();
  await expect(state.getByText("使用可に戻しました")).toBeVisible();
  await expect(detail(page, "使用可否")).toHaveText("使用可");
});

test("NPC のデッキを探して割り当てると使うデッキと一覧に出て、外すと消える", async ({
  page,
}) => {
  await loginAsOperator(page);
  const deckName = uniqueName("火・地");
  await createPublishedNpcDeck(page, deckName);
  const avatarName = uniqueName("森の番人");
  const avatarURL = await createNpcAvatar(page, avatarName);
  // 探して割り当てるのは「使うデッキを編集する」のダイアログ（?edit=decks）の中（studio#111）
  const decks = section(page, "割り当てたデッキ");
  const candidates = section(page, "デッキを探す");
  await expect(async () => {
    await page.goto(
      `${avatarURL}?edit=decks&name=${encodeURIComponent(deckName)}`,
    );
    await expect(
      candidates.getByRole("button", { name: `${deckName}を割り当てる` }),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect(decks.getByText("デッキを割り当てていません")).toBeVisible();

  await candidates
    .getByRole("button", { name: `${deckName}を割り当てる` })
    .click();

  // 押したボタンの行は「割り当て済み」に置き換わり、ボタンの知らせも消えるため、使うデッキの表に出たことで確かめる
  await expect(decks.locator("tbody tr")).toHaveCount(1);
  await expect(decks.locator("tbody tr").first()).toContainText(deckName);
  await expect(candidates.getByText("割り当て済み")).toBeVisible();
  await closeEditor(page.getByRole("dialog"));
  await expect(section(page, "使うデッキ")).toContainText(deckName);
  await page.goto(`/npc-avatars?name=${encodeURIComponent(avatarName)}`);
  await expect(avatarRows(page).first()).toContainText(deckName);
  // 探す条件も付けて開き直す（外した後に、探した結果に割り当てるボタンが戻ることを確かめるため）
  await page.goto(
    `${avatarURL}?edit=decks&name=${encodeURIComponent(deckName)}`,
  );

  await decks.getByRole("button", { name: `${deckName}を外す` }).click();

  await expect(decks.getByText("デッキを割り当てていません")).toBeVisible();
  await expect(
    candidates.getByRole("button", { name: `${deckName}を割り当てる` }),
  ).toBeVisible();
});

test("NPC の思考パターンを探して割り当てると使う思考パターンと一覧に出て、外すと消える", async ({
  page,
}) => {
  await loginAsOperator(page);
  const mindsetName = uniqueName("侵略型");
  await createPublishedNpcMindset(page, mindsetName);
  const avatarName = uniqueName("森の番人");
  const avatarURL = await createNpcAvatar(page, avatarName);
  // 探して割り当てるのは「使う思考パターンを編集する」のダイアログ（?edit=mindsets）の中（studio#111）
  const mindsets = section(page, "割り当てた思考パターン");
  const candidates = section(page, "思考パターンを探す");
  await expect(async () => {
    await page.goto(
      `${avatarURL}?edit=mindsets&mindsetName=${encodeURIComponent(mindsetName)}`,
    );
    await expect(
      candidates.getByRole("button", { name: `${mindsetName}を割り当てる` }),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect(
    mindsets.getByText("思考パターンを割り当てていません"),
  ).toBeVisible();

  await candidates
    .getByRole("button", { name: `${mindsetName}を割り当てる` })
    .click();

  // 押したボタンの行は「割り当て済み」に置き換わり、ボタンの知らせも消えるため、使う思考パターンの表に出たことで確かめる
  await expect(mindsets.locator("tbody tr")).toHaveCount(1);
  await expect(mindsets.locator("tbody tr").first()).toContainText(mindsetName);
  await expect(candidates.getByText("割り当て済み")).toBeVisible();
  await closeEditor(page.getByRole("dialog"));
  await expect(section(page, "使う思考パターン")).toContainText(mindsetName);
  await page.goto(`/npc-avatars?name=${encodeURIComponent(avatarName)}`);
  await expect(avatarRows(page).first()).toContainText(mindsetName);
  await page.goto(`${avatarURL}?edit=mindsets`);

  await mindsets.getByRole("button", { name: `${mindsetName}を外す` }).click();

  await expect(
    mindsets.getByText("思考パターンを割り当てていません"),
  ).toBeVisible();
});

test("使用可否・公開で絞り込むと、当てはまる NPC のアバターだけが出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("森の番人");
  await createNpcAvatar(page, name);
  await expect(async () => {
    await page.goto(`/npc-avatars?name=${encodeURIComponent(name)}`);
    await expect(avatarRows(page)).toHaveCount(1, { timeout: 1_000 });
  }).toPass();

  await page.getByLabel("公開済み").check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(/publication=PUBLISHED/);
  await expect(page.getByText("NPC のアバターがありません")).toBeVisible();

  await page.getByLabel("公開済み").uncheck();
  await page.getByLabel("未公開").check();
  await page.getByLabel("使用可", { exact: true }).check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(
    /availability=AVAILABLE&publication=UNPUBLISHED/,
  );
  await expect(avatarRows(page)).toHaveCount(1);
  await expect(avatarRows(page).first()).toContainText(name);
});

test("削除を確かめてから削除すると一覧の画面に移り、詳細は見つからなくなる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("見習い");
  const avatarURL = await createNpcAvatar(page, name);
  await page.goto(avatarURL);

  const del = statusActions(page);
  await del.getByRole("button", { name: "削除する" }).click();
  await expect(
    del.getByText(`「${name}」を削除します。よろしいですか？`),
  ).toBeVisible();
  await del.getByRole("button", { name: "削除する" }).click();

  await expect(page).toHaveURL(/\/npc-avatars$/);
  await expect(async () => {
    await page.goto(avatarURL);
    await expect(
      page.getByText("この NPC のアバターは見つかりません"),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass();
});

test("ほかの画面で先に名前を変えられていると、名前は変わらず、最新の名前に切り替わる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const avatarURL = await createNpcAvatar(page, uniqueName("炎の剣士"));
  await page.goto(avatarURL);
  const other = await page.context().newPage();
  await other.goto(avatarURL);
  const stale = other.getByRole("dialog");
  await expect(async () => {
    await other.getByRole("button", { name: "名前を編集する" }).click();
    await expect(stale.getByLabel("名前")).toBeVisible({ timeout: 1000 });
  }).toPass();
  const first = uniqueName("森の番人");
  const rename = await openEditor(page, "名前を編集する", (d) =>
    d.getByLabel("名前"),
  );
  await rename.getByLabel("名前").fill(first);
  await rename.getByRole("button", { name: "名前を変える" }).click();
  await expectClosed(rename);

  // もう 1 つのページは、変わる前の詳細のままダイアログを開いておいた（開き直すと読み直して、変わった後の版になる）
  await stale.getByLabel("名前").fill(uniqueName("見習い"));
  await stale.getByRole("button", { name: "名前を変える" }).click();

  // 名前の変更どうしは同じ名前の持ち主のタグを書くため、先に変えられたことになり、出し直した画面は先の名前になる。
  // 名前はどの状態でも変えられるので、ダイアログは開いたまま理由を出す
  await expect(
    stale.getByText("ほかの操作で変わっていたため、変えませんでした"),
  ).toBeVisible();
  await expect(other.getByRole("heading", { level: 1 })).toHaveText(first);
});
