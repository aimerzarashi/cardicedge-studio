import type { Page } from "@playwright/test";
import { login, signUpAndVerify } from "./account";
import {
  createCreature,
  createPublishedCreatures,
  createUnavailableCreature,
  createUnpublishedCreatures,
  loginAsOperator,
  makeCardUnavailable,
  openCardRow,
  publishCard,
  registerCreature,
  registerItem,
  registerSpell,
  uniqueName,
} from "./card";
import { expectClosed, openEditor } from "./edit-dialog";
import { expect, test } from "./fixtures";

// カードの詳細の性能の値（項目の dt の次の dd。値の隣に「〜を編集する」がある）
function specValue(page: Page, term: string) {
  return page
    .locator("dt", { hasText: new RegExp(`^${term}$`) })
    .locator("xpath=following-sibling::dd[1]");
}

// 効果のまとまりの「〜の効果を編集する」でダイアログを開く（studio#111）
function editEffects(page: Page, category: string) {
  return openEditor(page, `${category}の効果を編集する`, (dialog) =>
    dialog.getByRole("button", { name: "効果を変える" }),
  );
}

// 性能の項目の「〜を編集する」でダイアログを開く（studio#111）
function editSpec(page: Page, term: string) {
  return openEditor(page, `${term}を編集する`, (dialog) =>
    dialog.getByRole("button", { name: /を変える$/ }),
  );
}

function cardRows(page: Page) {
  return page.locator("tbody tr");
}

test("登録したクリーチャーがカードの一覧に出る", async ({ page }) => {
  await loginAsOperator(page);
  const name = uniqueName("ドラゴン");

  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await expect(page.getByLabel("カード名")).toHaveValue("");

  // 一覧は投影されてから出るため、出るまで開き直す
  await expect(async () => {
    await page.goto(`/cards?name=${encodeURIComponent(name)}`);
    await expect(cardRows(page)).toHaveCount(1);
  }).toPass();
  await expect(cardRows(page).first()).toContainText(name);
  await expect(cardRows(page).first()).toContainText("クリーチャー");
});

test("使われているカード名で登録すると名前の重複が表示され、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("ゴブリン");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();

  await registerCreature(page, name);

  // getByRole("alert") は Next.js のルート読み上げ用の要素にも一致するため、文言で探す
  await expect(
    page.getByText("このカード名はすでに使われています"),
  ).toBeVisible();
  await expect(page.getByLabel("カード名")).toHaveValue(name);
});

test("登録したアイテムがカードの一覧にアイテムとして出る", async ({ page }) => {
  await loginAsOperator(page);
  const name = uniqueName("ポーション");

  await registerItem(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await expect(page.getByLabel("カード名")).toHaveValue("");

  await expect(async () => {
    await page.goto(`/cards?name=${encodeURIComponent(name)}`);
    await expect(cardRows(page)).toHaveCount(1);
  }).toPass();
  await expect(cardRows(page).first()).toContainText(name);
  await expect(cardRows(page).first()).toContainText("アイテム");
});

test("使われているカード名でアイテムを登録すると名前の重複が表示され、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("エーテル");
  await registerItem(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();

  await registerItem(page, name);

  await expect(
    page.getByText("このカード名はすでに使われています"),
  ).toBeVisible();
  await expect(page.getByLabel("カード名")).toHaveValue(name);
});

test("クリーチャーと同じカード名でアイテムを登録すると名前の重複が表示される", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("ドラゴン");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();

  await registerItem(page, name);

  await expect(
    page.getByText("このカード名はすでに使われています"),
  ).toBeVisible();
});

test("登録したスペルがカードの一覧にスペルとして出る", async ({ page }) => {
  await loginAsOperator(page);
  const name = uniqueName("ファイアボール");

  await registerSpell(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await expect(page.getByLabel("カード名")).toHaveValue("");

  await expect(async () => {
    await page.goto(`/cards?name=${encodeURIComponent(name)}`);
    await expect(cardRows(page)).toHaveCount(1);
  }).toPass();
  await expect(cardRows(page).first()).toContainText(name);
  await expect(cardRows(page).first()).toContainText("スペル");
});

test("使われているカード名でスペルを登録すると名前の重複が表示され、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("メテオ");
  await registerSpell(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();

  await registerSpell(page, name);

  await expect(
    page.getByText("このカード名はすでに使われています"),
  ).toBeVisible();
  await expect(page.getByLabel("カード名")).toHaveValue(name);
});

for (const { other, register } of [
  { other: "クリーチャー", register: registerCreature },
  { other: "アイテム", register: registerItem },
]) {
  test(`${other}と同じカード名でスペルを登録すると名前の重複が表示される`, async ({
    page,
  }) => {
    await loginAsOperator(page);
    const name = uniqueName("ドラゴン");
    await register(page, name);
    await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();

    await registerSpell(page, name);

    await expect(
      page.getByText("このカード名はすでに使われています"),
    ).toBeVisible();
  });
}

for (const { condition, value, message } of [
  {
    condition: "空白だけ",
    value: " ",
    message: "カード名を入力してください",
  },
  {
    condition: "51 文字",
    value: "あ".repeat(51),
    // 上限は studio に書き写さず、core が返した値を表示する
    message: "カード名は 50 文字以内で入力してください",
  },
]) {
  test(`カード名が${condition}だと入力の誤りが表示され、入力した値が残る`, async ({
    page,
  }) => {
    await loginAsOperator(page);

    await registerCreature(page, value);

    await expect(page.getByText(message)).toBeVisible();
    await expect(page.getByLabel("カード名")).toHaveValue(value);
  });
}

test("core に登録されていないアカウントでは、登録も一覧も権限がないと表示される", async ({
  page,
  request,
}) => {
  const email = `not-operator-${crypto.randomUUID()}@example.com`;
  const password = "not-operator-password";
  await signUpAndVerify(page, request, email, password);
  await login(page, email, password);
  await expect(page).toHaveURL(/\/$/);

  await registerCreature(page, uniqueName("スライム"));
  await expect(page.getByText("この操作をする権限がありません")).toBeVisible();

  await page.goto("/cards");
  await expect(page.getByText("この操作をする権限がありません")).toBeVisible();
});

test("名前で絞り込むと、その文字を含むカードだけが出る", async ({ page }) => {
  await loginAsOperator(page);
  const id = crypto.randomUUID().slice(0, 8);
  await registerCreature(page, `a-${id}`);
  await expect(page.getByText(`「a-${id}」を登録しました`)).toBeVisible();
  await registerCreature(page, `b-${id}`);
  await expect(page.getByText(`「b-${id}」を登録しました`)).toBeVisible();

  await expect(async () => {
    await page.goto("/cards");
    await page.getByLabel("名前").fill(id);
    await page.getByRole("button", { name: "絞り込む" }).click();
    await expect(cardRows(page)).toHaveCount(2);
  }).toPass();
  await expect(cardRows(page).nth(0)).toContainText(`a-${id}`);
  await expect(cardRows(page).nth(1)).toContainText(`b-${id}`);
  // 条件は URL に持つ
  await expect(page).toHaveURL(new RegExp(`name=${id}`));
});

test("登録したカードは使用可・未公開で、使用不可にすると使用不可になり、使用可に戻せる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("ドラゴン");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  const row = await openCardRow(page, name);
  await expect(row.getByRole("cell", { name: "未公開" })).toBeVisible();
  await expect(
    row.getByRole("cell", { name: "使用可", exact: true }),
  ).toBeVisible();

  await makeCardUnavailable(page, name);
  await expect(
    row.getByRole("cell", { name: "使用不可", exact: true }),
  ).toBeVisible();

  await row.getByRole("button", { name: `${name}を使用可に戻す` }).click();
  await expect(row.getByText("使用可に戻しました")).toBeVisible();
  await expect(
    row.getByRole("cell", { name: "使用可", exact: true }),
  ).toBeVisible();
});

test("使用可否・公開で絞り込むと、両方に当てはまるカードだけが出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const id = crypto.randomUUID().slice(0, 8);
  await createUnpublishedCreatures(page, [`a-${id}`], id);
  await createPublishedCreatures(page, [`b-${id}`], id);
  await createUnavailableCreature(page, `c-${id}`);

  await page.goto(`/cards?name=${id}`);
  await page.getByLabel("公開済み").check();
  await page.getByRole("button", { name: "絞り込む" }).click();

  // 条件は URL に持つ
  await expect(page).toHaveURL(/publication=PUBLISHED/);
  await expect(cardRows(page)).toHaveCount(1);
  await expect(cardRows(page).first()).toContainText(`b-${id}`);

  await page.getByLabel("公開済み").uncheck();
  await page.getByLabel("未公開").check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(cardRows(page)).toHaveCount(2);

  await page.getByRole("checkbox", { name: "使用不可" }).check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(
    /availability=UNAVAILABLE&publication=UNPUBLISHED/,
  );
  await expect(cardRows(page)).toHaveCount(1);
  await expect(cardRows(page).first()).toContainText(`c-${id}`);
});

test("ほかの画面で先に使用不可にされていると、変えずに最新の状態を表示して知らせる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("ドラゴン");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  const row = await openCardRow(page, name);
  const other = await page.context().newPage();
  const otherRow = await openCardRow(other, name);
  await makeCardUnavailable(page, name);

  await otherRow
    .getByRole("button", { name: `${name}を使用不可にする` })
    .click();

  await expect(
    otherRow.getByText("ほかの操作で変わっていたため、変えませんでした"),
  ).toBeVisible();
  await expect(
    otherRow.getByRole("button", { name: `${name}を使用可に戻す` }),
  ).toBeVisible();
  await expect(row).toContainText("使用不可");
});

test("カードの詳細でコストと希少度を変えると、詳細と一覧に出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("スペクター");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  // 性能の項目ごとに「〜を編集する」でダイアログを開き、保存して反映したら閉じて表示が変わる（studio#111）
  const cost = await editSpec(page, "コスト");
  await cost.getByLabel("コスト").fill("30");
  await cost.getByRole("button", { name: "コストを変える" }).click();
  await expectClosed(cost);
  await expect(specValue(page, "コスト")).toContainText("30");
  const rarity = await editSpec(page, "希少度");
  await rarity.getByLabel("希少度").selectOption({ label: "R" });
  await rarity.getByRole("button", { name: "希少度を変える" }).click();
  await expectClosed(rarity);
  await expect(specValue(page, "希少度")).toContainText("R");

  // 一覧の列は カード名・種類・使用可否・公開・コスト・希少度 の順
  const row = await openCardRow(page, name);
  await expect(row.locator("td").nth(4)).toHaveText("30");
  await expect(row.locator("td").nth(5)).toHaveText("R");
});

test("クリーチャーの詳細で属性・AT と HP・制限を変えると詳細と一覧に出て、属性の誤りは入力したまま残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("サラマンダー");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  const elementsDialog = await editSpec(page, "属性");
  const elements = elementsDialog.getByRole("group", {
    name: "属性",
    exact: true,
  });
  // 登録の直後は無属性
  await expect(elements.getByLabel("無", { exact: true })).toBeChecked();

  // 無は単独でしか持てない（決まりは core が判定する）。誤りはダイアログの中に出て、開いたまま入力が残る
  await elements.getByLabel("火", { exact: true }).check();
  await elementsDialog.getByRole("button", { name: "属性を変える" }).click();
  await expect(
    elementsDialog.getByText("この属性の組み合わせにはできません"),
  ).toBeVisible();
  await expect(elements.getByLabel("火", { exact: true })).toBeChecked();
  await expect(elements.getByLabel("無", { exact: true })).toBeChecked();

  await elements.getByLabel("無", { exact: true }).uncheck();
  await elements.getByLabel("水", { exact: true }).check();
  await elementsDialog.getByRole("button", { name: "属性を変える" }).click();
  await expectClosed(elementsDialog);
  const reopened = (await editSpec(page, "属性")).getByRole("group", {
    name: "属性",
    exact: true,
  });
  await expect(reopened.getByLabel("火", { exact: true })).toBeChecked();
  await expect(reopened.getByLabel("水", { exact: true })).toBeChecked();
  await expect(reopened.getByLabel("無", { exact: true })).not.toBeChecked();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: "やめる" })
    .click();

  const stats = await editSpec(page, "AT・HP");
  await stats.getByLabel("AT", { exact: true }).fill("40");
  await stats.getByLabel("HP", { exact: true }).fill("50");
  await stats.getByRole("button", { name: "AT と HP を変える" }).click();
  await expectClosed(stats);
  await expect(specValue(page, "AT・HP")).toContainText("AT 40・HP 50");

  // アイテム制限と配置制限は既定で無く、1 つのダイアログで一緒に変える（core#229）。
  // アイテム制限はチェックした分類を持てなくし、配置制限はチェックした属性の土地に置けなくする（無は選べない）
  const restrictions = await editSpec(page, "制限");
  const items = restrictions.getByRole("group", { name: /^アイテム制限/ });
  const placement = restrictions.getByRole("group", { name: /^配置制限/ });
  await expect(items.getByLabel("防具", { exact: true })).not.toBeChecked();
  await items.getByLabel("防具", { exact: true }).check();
  await items.getByLabel("巻物", { exact: true }).check();
  await expect(placement.getByLabel("無", { exact: true })).toHaveCount(0);
  await placement.getByLabel("地", { exact: true }).check();
  await placement.getByLabel("風", { exact: true }).check();
  await restrictions.getByRole("button", { name: "制限を変える" }).click();
  await expectClosed(restrictions);
  await expect(specValue(page, "制限")).toContainText(
    "アイテム制限 防具・巻物／配置制限 地風",
  );

  // 一覧にも、属性・AT・HP と、持っている制限が出る（studio#73）
  await expect((await openCardRow(page, name)).getByRole("cell")).toContainText(
    ["水", "40", "50", "アイテム制限 防具・巻物／配置制限 地風"],
  );
});

// 手順が多くテストの上限を超えたので、効果のまとまりで 2 本に分けた（studio#111。studio#108 と同じ）
test("クリーチャーの詳細で戦闘の値・戦闘の決まり・ボードの効果を変えると詳細に出て、効果の誤りは入力したまま残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("サラマンダー");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  // 効果はまとまりごとのダイアログで変え（studio#111）、クリーチャーが持てる種類（core の allowedEffectKinds）だけを出す
  // （core#178）。相手の地形効果を無効にするはアイテムだけ
  const battle = await editEffects(page, "戦闘の決まり");
  await expect(
    battle.getByLabel("相手の地形効果を無効にする", { exact: true }),
  ).toHaveCount(0);
  await battle.getByRole("button", { name: "やめる" }).click();

  const board = await editEffects(page, "ボード");
  await board.getByLabel("侵略できない", { exact: true }).check();
  await board.getByLabel("移動できない", { exact: true }).check();
  // 値の欄はチェックを入れたときだけ入力でき、外すと初めの値に戻る
  await expect(board.getByLabel("通行料の倍率（%）")).toBeDisabled();
  await board.getByLabel("通行料の倍率", { exact: true }).check();
  await board.getByLabel("通行料の倍率（%）").fill("0");
  // 値の要る効果は、範囲の誤りが文言で出て、ダイアログが開いたまま入力が残る
  await board.getByRole("button", { name: "効果を変える" }).click();
  await expect(
    board.getByText("通行料の倍率（%）は 1 以上にしてください"),
  ).toBeVisible();
  await expect(board.getByLabel("通行料の倍率（%）")).toHaveValue("0");
  await board.getByLabel("通行料の倍率", { exact: true }).uncheck();
  await expect(board.getByLabel("通行料の倍率（%）")).toBeDisabled();
  await expect(board.getByLabel("通行料の倍率（%）")).toHaveValue("150");
  await board.getByLabel("通行料の倍率", { exact: true }).check();
  await board.getByLabel("通行料の倍率（%）").fill("150");
  await board.getByRole("button", { name: "効果を変える" }).click();
  await expectClosed(board);
  await expect(specValue(page, "ボード")).toContainText("侵略できない");

  // HP の増減は負も保存できる。上書きは範囲で、最大が最小より小さいと誤りが文言で出て入力が残る
  const stats = await editEffects(page, "戦闘の値");
  await stats.getByLabel("HP の増減", { exact: true }).check();
  await stats.getByLabel("HP の増減の値").fill("-20");
  await stats.getByLabel("HP の上書き", { exact: true }).check();
  await stats.getByLabel("上書きした後の HP の最小").fill("70");
  await stats.getByLabel("上書きした後の HP の最大").fill("10");
  await stats.getByRole("button", { name: "効果を変える" }).click();
  await expect(
    stats.getByText("上書きした後の HP の最大は 70 以上にしてください"),
  ).toBeVisible();
  await expect(stats.getByLabel("上書きした後の HP の最大")).toHaveValue("10");
  await stats.getByLabel("上書きした後の HP の最小").fill("10");
  await stats.getByLabel("上書きした後の HP の最大").fill("70");
  await stats.getByRole("button", { name: "効果を変える" }).click();
  await expectClosed(stats);

  // 先制と後手は一緒に選べず、誤りが文言で出て選んだものが残る
  const order = await editEffects(page, "戦闘の決まり");
  await order.getByLabel("先制（先に攻撃する）", { exact: true }).check();
  await order.getByLabel("後手（後に攻撃する）", { exact: true }).check();
  await order.getByRole("button", { name: "効果を変える" }).click();
  await expect(order.getByText("先制と後手は一緒に選べません")).toBeVisible();
  await expect(
    order.getByLabel("後手（後に攻撃する）", { exact: true }),
  ).toBeChecked();
  await order.getByLabel("後手（後に攻撃する）", { exact: true }).uncheck();
  // 攻撃無効は相手の属性を制約にする（無も選べる）
  await order
    .getByLabel("攻撃無効（受けるダメージを 0 にする）", { exact: true })
    .check();
  const immunity = order.getByRole("group", {
    name: /攻撃無効にする相手の属性/,
  });
  await expect(immunity.getByLabel("無", { exact: true })).toHaveCount(1);
  await immunity.getByLabel("地", { exact: true }).check();
  await immunity.getByLabel("火", { exact: true }).check();
  await order.getByRole("button", { name: "効果を変える" }).click();
  await expectClosed(order);

  // ほかのまとまりのダイアログで保存しても、前に保存したまとまりの効果は残る
  const saved = await editEffects(page, "戦闘の決まり");
  await expect(
    saved.getByLabel("先制（先に攻撃する）", { exact: true }),
  ).toBeChecked();
  await expect(
    saved
      .getByRole("group", { name: /攻撃無効にする相手の属性/ })
      .getByLabel("火", { exact: true }),
  ).toBeChecked();
  await saved.getByRole("button", { name: "やめる" }).click();
  const savedStats = await editEffects(page, "戦闘の値");
  await expect(savedStats.getByLabel("上書きした後の HP の最大")).toHaveValue(
    "70",
  );
  await savedStats.getByRole("button", { name: "やめる" }).click();

  await expect(specValue(page, "戦闘の値")).toContainText(
    "HP -20・HP を 10〜70 に上書き",
  );
  await expect(specValue(page, "戦闘の決まり")).toContainText(
    "先制・攻撃無効（相手が火地）",
  );
  await expect(specValue(page, "ボード")).toContainText(
    "通行料の倍率 150%・侵略できない・移動できない",
  );
});

test("クリーチャーの詳細で破壊されたとき・援護の効果を変えると詳細と一覧に出て、選ばなければ文言が出る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("サラマンダー");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  // 破壊されたときの効果は、発動する破壊を 1 つ以上選ぶ（選ばなければ文言が出て、入力が残る。core#182）
  const destruction = await editEffects(page, "破壊されたとき");
  await destruction
    .getByLabel("破壊されたら魔力を得る", { exact: true })
    .check();
  await destruction.getByLabel("受け取る魔力の額").fill("200");
  await destruction.getByRole("button", { name: "効果を変える" }).click();
  await expect(
    destruction.getByText("発動する破壊を 1 つ以上選んでください"),
  ).toBeVisible();
  await expect(destruction.getByLabel("受け取る魔力の額")).toHaveValue("200");
  const destructions = destruction.getByRole("group", {
    name: /魔力を得る破壊/,
  });
  await destructions.getByLabel("守るとき", { exact: true }).check();
  await destructions.getByLabel("ボード", { exact: true }).check();
  await destruction.getByRole("button", { name: "効果を変える" }).click();
  await expectClosed(destruction);

  // 援護は、新しく選ぶと指定の無い援護としてすべての属性が選ばれている。すべて外すと文言が出る（core#114）
  const supportDialog = await editEffects(page, "援護");
  await supportDialog
    .getByLabel("援護（手札のクリーチャーをアイテムとして使える）", {
      exact: true,
    })
    .check();
  const support = supportDialog.getByRole("group", {
    name: /援護に使えるクリーチャー/,
  });
  for (const element of ["火", "地", "水", "風", "無"]) {
    await expect(support.getByLabel(element, { exact: true })).toBeChecked();
    await support.getByLabel(element, { exact: true }).uncheck();
  }
  await supportDialog.getByRole("button", { name: "効果を変える" }).click();
  await expect(
    supportDialog.getByText(
      "援護に使えるクリーチャーの属性を 1 つ以上選んでください",
    ),
  ).toBeVisible();
  // 参考サイトの「援護無地」は、無と地のクリーチャーを使える
  await support.getByLabel("地", { exact: true }).check();
  await support.getByLabel("無", { exact: true }).check();
  await supportDialog.getByRole("button", { name: "効果を変える" }).click();
  await expectClosed(supportDialog);

  // 効果は core の並び（選択肢の順）で一覧に出る（制限は持たないので効果だけ。studio#73）
  await expect((await openCardRow(page, name)).getByRole("cell")).toContainText(
    ["破壊されたら魔力 +200（守るとき・ボード）・援護（地無）"],
  );
  // 詳細では、まとまりごとに効果が出る
  await page.getByRole("link", { name }).click();
  await expect(specValue(page, "破壊されたとき")).toContainText(
    "破壊されたら魔力 +200（守るとき・ボード）",
  );
  await expect(specValue(page, "援護")).toContainText("援護（地無）");
});

test("コストに 0 未満を入れると入力の誤りが表示され、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("ウルフ");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  const cost = await editSpec(page, "コスト");
  await cost.getByLabel("コスト").fill("-1");
  await cost.getByRole("button", { name: "コストを変える" }).click();

  await expect(cost.getByText("コストは 0 以上にしてください")).toBeVisible();
  await expect(cost.getByLabel("コスト")).toHaveValue("-1");
});

test("公開済みのカードでも詳細で性能を変えられ、変更ありになる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("ノーム");
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await publishCard(page, name);
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  // ライフサイクルの状態はほかの情報と依存させないため、性能はどの状態でも変えられる（core#223）
  const cost = await editSpec(page, "コスト");
  await cost.getByLabel("コスト").fill("40");
  await cost.getByRole("button", { name: "コストを変える" }).click();
  await expectClosed(cost);
  await expect(specValue(page, "コスト")).toContainText("40");
  await expect(specValue(page, "公開")).toHaveText("変更あり");
});

test("公開済みのカードの名前を変えると詳細と一覧に出て、使われている名前では重複が表示され、入力した値が残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("サラマンダー");
  const used = uniqueName("ウンディーネ");
  await createCreature(page, used);
  await registerCreature(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await publishCard(page, name);
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();

  const dialog = await openEditor(page, "名前を編集する", (editor) =>
    editor.getByRole("button", { name: "名前を変える" }),
  );
  await dialog.getByLabel("名前").fill(used);
  await dialog.getByRole("button", { name: "名前を変える" }).click();
  await expect(
    dialog.getByText("この名前はすでに使われています"),
  ).toBeVisible();
  await expect(dialog.getByLabel("名前")).toHaveValue(used);

  const renamed = uniqueName("イフリート");
  await dialog.getByLabel("名前").fill(renamed);
  await dialog.getByRole("button", { name: "名前を変える" }).click();
  await expectClosed(dialog);
  await expect(
    page.getByRole("heading", { level: 1, name: renamed }),
  ).toBeVisible();
  const row = await openCardRow(page, renamed);
  await expect(row).toContainText("変更あり");
});

test("ログインした後の画面からトップへ戻れる", async ({ page }) => {
  await loginAsOperator(page);
  await page.goto("/cards");

  await page
    .getByRole("navigation", { name: "全体" })
    .getByRole("link", { name: "トップへ" })
    .click();

  await expect(
    page.getByRole("heading", { level: 1, name: "studio" }),
  ).toBeVisible();
});

test("アイテムの詳細で分類と効果を変えると詳細に出て、今の効果を持てない分類には変えられない", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("まきもの");
  await registerItem(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  // 登録の直後は武器で、選べる効果は武器で持てるもの（core の allowedEffectKinds）だけ
  await expect(specValue(page, "分類")).toContainText("武器");
  const weaponEffects = await editEffects(page, "戦闘の値");
  await expect(
    weaponEffects.getByLabel("AT の増減", { exact: true }),
  ).not.toBeChecked();
  await expect(
    weaponEffects.getByLabel("AT の上書き", { exact: true }),
  ).toHaveCount(0);
  await weaponEffects.getByRole("button", { name: "やめる" }).click();

  const category = await editSpec(page, "分類");
  await category.getByLabel("分類").selectOption("SCROLL");
  await category.getByRole("button", { name: "分類を変える" }).click();
  await expectClosed(category);
  await expect(specValue(page, "分類")).toContainText("巻物");

  // 巻物の効果（AT の上書き・強打・相手の地形効果を無効にする）。強打は相手の属性を制約にする
  const effects = await editEffects(page, "戦闘の値");
  await expect(effects.getByLabel("AT の増減", { exact: true })).toHaveCount(0);
  await effects.getByLabel("AT の上書き", { exact: true }).check();
  await effects.getByLabel("上書きした後の AT の最小").fill("30");
  await effects.getByLabel("上書きした後の AT の最大").fill("30");
  await effects.getByLabel("強打（AT の倍率）", { exact: true }).check();
  await effects.getByLabel("強打の倍率（%）").fill("150");
  await effects
    .getByRole("group", { name: /強打する相手の属性/ })
    .getByLabel("水", { exact: true })
    .check();
  await effects.getByRole("button", { name: "効果を変える" }).click();
  await expectClosed(effects);
  const terrain = await editEffects(page, "戦闘の決まり");
  await terrain
    .getByLabel("相手の地形効果を無効にする", { exact: true })
    .check();
  await terrain.getByRole("button", { name: "効果を変える" }).click();
  await expectClosed(terrain);
  const saved = await editEffects(page, "戦闘の値");
  await expect(saved.getByLabel("AT の上書き", { exact: true })).toBeChecked();
  await expect(saved.getByLabel("上書きした後の AT の最小")).toHaveValue("30");
  await saved.getByRole("button", { name: "やめる" }).click();

  // 巻物の効果を持ったままでは防具に変えられない（誤りはダイアログの中に出て、開いたまま）
  const armor = await editSpec(page, "分類");
  await armor.getByLabel("分類").selectOption("ARMOR");
  await armor.getByRole("button", { name: "分類を変える" }).click();
  await expect(
    armor.getByText(
      "今の分類では持てない効果があります。先に効果を外してから分類を変えてください",
    ),
  ).toBeVisible();
  await armor.getByRole("button", { name: "やめる" }).click();

  // 一覧では、クリーチャーだけの列は「—」で、性能の列に分類と効果が出る（studio#73）
  await expect((await openCardRow(page, name)).getByRole("cell")).toContainText(
    [
      "—",
      "—",
      "—",
      "巻物／AT を 30 に上書き・強打 150%（相手が水）・相手の地形効果を無効にする",
    ],
  );
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(specValue(page, "分類")).toContainText("巻物");
  await expect(specValue(page, "戦闘の値")).toContainText(
    "AT を 30 に上書き・強打 150%（相手が水）",
  );
  await expect(specValue(page, "戦闘の決まり")).toContainText(
    "相手の地形効果を無効にする",
  );
});

test("スペルの詳細で効果を変えると詳細に出て、引く枚数の誤りは入力したまま残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("ホープ");
  await registerSpell(page, name);
  await expect(page.getByText(`「${name}」を登録しました`)).toBeVisible();
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  // 登録の直後は効果なし
  await expect(specValue(page, "効果")).toContainText("なし");
  const effect = await editSpec(page, "効果");
  await expect(effect.getByRole("combobox", { name: "効果" })).toHaveValue(
    "none",
  );

  await effect
    .getByRole("combobox", { name: "効果" })
    .selectOption("drawCards");
  await effect.getByLabel("値", { exact: true }).fill("0");
  await effect.getByRole("button", { name: "効果を変える" }).click();
  await expect(
    effect.getByText("引く枚数は 1 以上にしてください"),
  ).toBeVisible();
  await expect(effect.getByLabel("値", { exact: true })).toHaveValue("0");
  await effect.getByLabel("値", { exact: true }).fill("2");
  await effect.getByRole("button", { name: "効果を変える" }).click();
  await expectClosed(effect);
  await expect(specValue(page, "効果")).toContainText("カードを 2 枚引く");
  const saved = await editSpec(page, "効果");
  await expect(saved.getByRole("combobox", { name: "効果" })).toHaveValue(
    "drawCards",
  );
  await expect(saved.getByLabel("値", { exact: true })).toHaveValue("2");
  await saved.getByRole("button", { name: "やめる" }).click();

  await expect(await openCardRow(page, name)).toContainText(
    "カードを 2 枚引く",
  );
  await (await openCardRow(page, name)).getByRole("link", { name }).click();
  await expect(page.locator("dl").last()).toHaveText(
    /効果\s*カードを 2 枚引く/,
  );
});
