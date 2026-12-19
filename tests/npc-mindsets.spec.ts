import type { Page } from "@playwright/test";
import { loginAsOperator, uniqueName } from "./card";
import { expectClosed, openEditor, statusActions } from "./edit-dialog";
import { expect, test } from "./fixtures";
import { createNpcMindset, createPublishedNpcMindset } from "./npc-mindset";

// 前準備の NPC の思考パターンは GraphQL で入れ（tests/npc-mindset.ts）、確かめる画面の操作だけを画面でする。
// 画面で登録する流れは、1 本目のテストで確かめている。名前は 20 文字までのため、uniqueName の元は短くする

function mindsetRows(page: Page) {
  return page.locator("tbody tr");
}

// 詳細の重みの表示の 1 つ（ラベルの下に値）
function weight(page: Page, label: string) {
  return page.locator("[data-weight]", { hasText: label });
}

// 詳細の「用語 → 説明」の説明を返す
function detail(page: Page, term: string) {
  return page
    .locator("dt", { hasText: new RegExp(`^${term}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

test("登録すると詳細の画面に移り、一覧に使用可・未公開で出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("侵略型");

  await page.goto("/npc-mindsets/new");
  await page.getByLabel("名前").fill(name);
  await page.getByRole("button", { name: "登録する" }).click();

  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
  await expect(page).toHaveURL(/\/npc-mindsets\/[0-9a-f-]{36}$/);
  await expect(detail(page, "使用可否")).toHaveText("使用可");
  await expect(detail(page, "公開")).toHaveText("未公開");
  await expect(async () => {
    await page.goto(`/npc-mindsets?name=${encodeURIComponent(name)}`);
    await expect(mindsetRows(page)).toHaveCount(1, { timeout: 1_000 });
  }).toPass();
  await expect(mindsetRows(page).first()).toContainText(name);
  await expect(mindsetRows(page).first()).toContainText("未公開");
});

test("使われている名前で登録すると名前の重複が表示され、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("育成型");
  await createNpcMindset(page, name);

  await page.goto("/npc-mindsets/new");
  await page.getByLabel("名前").fill(name);
  await page.getByRole("button", { name: "登録する" }).click();

  await expect(page.getByText("この名前はすでに使われています")).toBeVisible();
  await expect(page.getByLabel("名前")).toHaveValue(name);
});

test("名前を変えると詳細の見出しと入力欄が新しい名前になる", async ({
  page,
}) => {
  await loginAsOperator(page);
  await page.goto(await createNpcMindset(page, uniqueName("のんびり")));
  const renamed = uniqueName("のんびり");

  const rename = await openEditor(page, "名前を編集する", (d) =>
    d.getByLabel("名前"),
  );
  await rename.getByLabel("名前").fill(renamed);
  await rename.getByRole("button", { name: "名前を変える" }).click();

  // 保存して反映したらダイアログが閉じ、見出しと、開き直した入力欄が新しい名前になる
  await expectClosed(rename);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(renamed);
  const reopened = await openEditor(page, "名前を編集する", (d) =>
    d.getByLabel("名前"),
  );
  await expect(reopened.getByLabel("名前")).toHaveValue(renamed);
});

test("行動の種類ごとの重みと採点基準ごとの重みを保存すると、詳細の表示と、開き直した入力欄が保存した値になる", async ({
  page,
}) => {
  await loginAsOperator(page);
  await page.goto(await createNpcMindset(page, uniqueName("侵略型")));
  await expect(
    page.getByText("点を付けない段階（引く・捨てる・振る前）で使います"),
  ).toBeVisible();
  await expect(
    page.getByText("相手の総魔力（平均）を減らす（奪う）"),
  ).toBeVisible();

  const actions = await openEditor(
    page,
    "行動の種類ごとの重みを編集する",
    (d) => d.getByLabel("カードを引く", { exact: true }),
  );
  await actions.getByLabel("カードを引く", { exact: true }).fill("20");
  await actions.getByLabel("サイコロを振る", { exact: true }).fill("0");
  await actions
    .getByRole("button", { name: "行動の種類の重みを保存する" })
    .click();
  await expectClosed(actions);
  await expect(weight(page, "カードを引く")).toContainText("20");

  const criteria = await openEditor(page, "採点基準ごとの重みを編集する", (d) =>
    d.getByLabel("領地の数", { exact: true }),
  );
  await criteria.getByLabel("領地の数", { exact: true }).fill("70");
  await criteria
    .getByRole("button", { name: "採点基準の重みを保存する" })
    .click();
  await expectClosed(criteria);
  await expect(weight(page, "領地の数")).toContainText("70");

  const reopened = await openEditor(
    page,
    "行動の種類ごとの重みを編集する",
    (d) => d.getByLabel("カードを引く", { exact: true }),
  );
  await expect(
    reopened.getByLabel("カードを引く", { exact: true }),
  ).toHaveValue("20");
  await expect(
    reopened.getByLabel("サイコロを振る", { exact: true }),
  ).toHaveValue("0");
});

test("範囲外の重みを保存しようとすると、ダイアログが開いたままその欄に範囲が出て、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  await page.goto(await createNpcMindset(page, uniqueName("育成型")));
  const criteria = await openEditor(page, "採点基準ごとの重みを編集する", (d) =>
    d.getByLabel("領地の数", { exact: true }),
  );

  await criteria.getByLabel("領地の数", { exact: true }).fill("101");
  await criteria
    .getByRole("button", { name: "採点基準の重みを保存する" })
    .click();

  await expect(
    criteria.getByText("重みは 0〜100 の整数にしてください"),
  ).toBeVisible();
  await expect(criteria.getByLabel("領地の数", { exact: true })).toHaveValue(
    "101",
  );
  await expect(
    criteria.getByLabel("領地の数", { exact: true }),
  ).toHaveAttribute("aria-invalid", "true");
});

test("公開済み・使用不可でも名前と重みを変えられ、削除だけができず、使用可に戻せる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const id = await createPublishedNpcMindset(page, uniqueName("バランス"));
  await page.goto(`/npc-mindsets/${id}`);

  await expect(detail(page, "使用可否")).toHaveText("使用可");
  await expect(detail(page, "公開")).toHaveText("公開済み");
  await expect(page.getByRole("button", { name: /を編集する$/ })).toHaveCount(
    3,
  );
  await expect(
    statusActions(page).getByRole("button", { name: "削除する" }),
  ).toHaveCount(0);

  const state = statusActions(page);
  await state.getByRole("button", { name: "使用不可にする" }).click();
  await expect(state.getByText("使用不可にしました")).toBeVisible();
  await expect(detail(page, "使用可否")).toHaveText("使用不可");
  await expect(detail(page, "公開")).toHaveText("変更あり");
  await expect(page.getByRole("button", { name: /を編集する$/ })).toHaveCount(
    3,
  );
  await expect(
    statusActions(page).getByRole("button", { name: "削除する" }),
  ).toHaveCount(0);
  const renamed = uniqueName("侵略型");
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

test("使用可否・公開で絞り込むと、当てはまる NPC の思考パターンだけが出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("育成型");
  await createNpcMindset(page, name);
  await expect(async () => {
    await page.goto(`/npc-mindsets?name=${encodeURIComponent(name)}`);
    await expect(mindsetRows(page)).toHaveCount(1, { timeout: 1_000 });
  }).toPass();

  await page.getByLabel("公開済み").check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(/publication=PUBLISHED/);
  await expect(page.getByText("NPC の思考パターンがありません")).toBeVisible();

  await page.getByLabel("公開済み").uncheck();
  await page.getByLabel("未公開").check();
  await page.getByLabel("使用可", { exact: true }).check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(
    /availability=AVAILABLE&publication=UNPUBLISHED/,
  );
  await expect(mindsetRows(page)).toHaveCount(1);
  await expect(mindsetRows(page).first()).toContainText(name);
});

test("削除を確かめてから削除すると一覧の画面に移り、詳細は見つからなくなる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("バランス");
  const mindsetURL = await createNpcMindset(page, name);
  await page.goto(mindsetURL);

  const del = statusActions(page);
  await del.getByRole("button", { name: "削除する" }).click();
  await expect(
    del.getByText(`「${name}」を削除します。よろしいですか？`),
  ).toBeVisible();
  await del.getByRole("button", { name: "削除する" }).click();

  await expect(page).toHaveURL(/\/npc-mindsets$/);
  await expect(async () => {
    await page.goto(mindsetURL);
    await expect(
      page.getByText("この NPC の思考パターンは見つかりません"),
    ).toBeVisible({ timeout: 1_000 });
  }).toPass();
});
