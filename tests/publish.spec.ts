import type { Page } from "@playwright/test";
import {
  registerPresetDeckMutation,
  setPresetDeckCardCountsMutation,
} from "@/app/preset-decks/operations";
import {
  createPublishedCreatures,
  createUnpublishedCreatures,
  loginAsOperator,
  openCardRow,
  uniqueName,
} from "./card";
import { callCore, expectSuccess } from "./core";
import { statusActions } from "./edit-dialog";
import { expect, test } from "./fixtures";
import { createPresetDeck, untilPresetDeckReached } from "./preset-deck";

// 一覧には、並列に動くほかのテストが作ったものも出るため、名前で行を絞って確かめる

function candidateRow(page: Page, name: string) {
  return page.locator("tbody tr", { hasText: name });
}

function checkbox(page: Page, label: string, name: string) {
  return page.getByRole("checkbox", { name: `${label}「${name}」を選ぶ` });
}

function publishButton(page: Page) {
  return page.getByRole("button", { name: "選んだものを公開する" });
}

// 投影が追いつくまで読み直す
async function openPublishPage(page: Page, names: string[]) {
  await expect(async () => {
    await page.goto("/publish");
    for (const name of names) {
      await expect(candidateRow(page, name)).toHaveCount(1, { timeout: 1_000 });
    }
  }).toPass();
}

test("新しいカードとそのカードを入れた新しいデッキを、まとめて選んで 1 回で公開できる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const id = crypto.randomUUID().slice(0, 8);
  const cardNames = Array.from({ length: 10 }, (_, i) => `card${i}-${id}`);
  const cards = await createUnpublishedCreatures(page, cardNames, id);
  const deckName = `deck-${id}`;
  const registered = await callCore(page, registerPresetDeckMutation, {
    input: { name: deckName },
  });
  expectSuccess(registered.registerPresetDeck, "RegisterPresetDeckSuccess");
  const filled = await callCore(page, setPresetDeckCardCountsMutation, {
    input: {
      id: registered.registerPresetDeck.id,
      revision: registered.registerPresetDeck.revision,
      cards: cards.map((card) => ({ cardId: card.id, count: 4 })),
    },
  });
  expectSuccess(
    filled.setPresetDeckCardCounts,
    "SetPresetDeckCardCountsSuccess",
  );
  // 枚数の変更が届く前に一覧を開くと、古い revision を送って断られる
  await untilPresetDeckReached(
    page,
    registered.registerPresetDeck.id,
    filled.setPresetDeckCardCounts.revision,
  );

  await openPublishPage(page, [deckName, ...cardNames]);
  await expect(publishButton(page)).toBeDisabled();
  await checkbox(page, "プリセットデッキ", deckName).check();
  for (const name of cardNames) {
    await checkbox(page, "カード", name).check();
  }
  await expect(page.getByText("11 件を選んでいます")).toBeVisible();
  await publishButton(page).click();

  await expect(page.getByText("11 件を公開しました")).toBeVisible();
  await expect(candidateRow(page, id)).toHaveCount(0);
  await page.goto(`/preset-decks/${registered.registerPresetDeck.id}`);
  await expect(page.getByRole("definition").nth(1)).toHaveText("公開済み");
});

test("公開できないものは理由と選択が一覧に残り、一緒に選んだほかのものは公開される", async ({
  page,
}) => {
  await loginAsOperator(page);
  const cardName = uniqueName("ノーム");
  const deckName = uniqueName("作りかけ");
  await createUnpublishedCreatures(page, [cardName], cardName);
  await createPresetDeck(page, deckName);

  await openPublishPage(page, [cardName, deckName]);
  await checkbox(page, "カード", cardName).check();
  await checkbox(page, "プリセットデッキ", deckName).check();
  await publishButton(page).click();

  await expect(page.getByText("1 件を公開しました")).toBeVisible();
  await expect(
    page.getByText("1 件は公開できませんでした。理由は一覧にあります"),
  ).toBeVisible();
  await expect(candidateRow(page, cardName)).toHaveCount(0);
  await expect(candidateRow(page, deckName)).toContainText(
    "カードが 0 枚です。40 枚にしてください",
  );
  await expect(checkbox(page, "プリセットデッキ", deckName)).toBeChecked();
});

test("別のタブで変えて戻ると、選択を残したまま「更新あり」が付き、そのまま公開できる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("ノーム");
  await createUnpublishedCreatures(page, [name], name);
  await openPublishPage(page, [name]);
  await checkbox(page, "カード", name).check();

  const opened = page.waitForEvent("popup");
  await page.getByRole("link", { name: `${name}（別のタブで開く）` }).click();
  const detail = await opened;
  await statusActions(detail)
    .getByRole("button", { name: "使用不可にする" })
    .click();
  await expect(detail.getByText("使用不可にしました")).toBeVisible();
  await detail.close();
  // ヘッドレスのブラウザは裏のタブも見えている扱いで、タブを戻しても知らせが起きないため、知らせだけを起こす
  await page.evaluate(() =>
    document.dispatchEvent(new Event("visibilitychange")),
  );

  await expect(candidateRow(page, name)).toContainText("更新あり");
  await expect(candidateRow(page, name)).toContainText("使用不可");
  await expect(checkbox(page, "カード", name)).toBeChecked();
  await publishButton(page).click();
  await expect(page.getByText("1 件を公開しました")).toBeVisible();
  await expect(candidateRow(page, name)).toHaveCount(0);
});

test("一覧を読んだ後に変わったものは公開されずに理由が出て、もう一度押すと公開できる", async ({
  page,
}) => {
  await loginAsOperator(page);
  const name = uniqueName("ノーム");
  await createUnpublishedCreatures(page, [name], name);
  await openPublishPage(page, [name]);
  await checkbox(page, "カード", name).check();
  const other = await page.context().newPage();
  const row = await openCardRow(other, name);
  await row.getByRole("button", { name: `${name}を使用不可にする` }).click();
  await expect(row.getByText("使用不可にしました")).toBeVisible();

  await publishButton(page).click();

  await expect(candidateRow(page, name)).toContainText(
    "一覧を読んだ後に変わっていたため、公開しませんでした",
  );
  await expect(candidateRow(page, name)).toContainText("更新あり");
  await publishButton(page).click();
  await expect(page.getByText("1 件を公開しました")).toBeVisible();
});

test("種類と名前で絞り込んでも選択は残り、隠れているものは公開されない", async ({
  page,
}) => {
  await loginAsOperator(page);
  const id = crypto.randomUUID().slice(0, 8);
  const cardNames = [`絞る-${id}`, `隠れる-${id}`];
  const deckName = `デッキ-${id}`;
  await createUnpublishedCreatures(page, cardNames, id);
  await createPresetDeck(page, deckName);
  await openPublishPage(page, [...cardNames, deckName]);
  for (const name of cardNames) {
    await checkbox(page, "カード", name).check();
  }

  await page.getByRole("textbox", { name: "名前" }).fill(`絞る-${id}`);
  await page.getByRole("button", { name: "絞り込む" }).click();

  await expect(page).toHaveURL(/name=/);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(checkbox(page, "カード", cardNames[0])).toBeChecked();
  await expect(
    page.getByText("1 件を選んでいます", { exact: true }),
  ).toBeVisible();
  await expect(page.getByText("ほかに 1 件を選んでいます")).toBeVisible();
  await publishButton(page).click();
  await expect(page.getByText("1 件を公開しました")).toBeVisible();
  await expect(page.getByText("条件に合うものはありません")).toBeVisible();

  await page.getByRole("textbox", { name: "名前" }).fill(id);
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(checkbox(page, "カード", cardNames[1])).toBeChecked();
  await expect(page.getByText("ほかに")).toHaveCount(0);

  await page
    .getByRole("checkbox", { name: "プリセットデッキ", exact: true })
    .check();
  await page.getByRole("button", { name: "絞り込む" }).click();
  await expect(page).toHaveURL(/kind=PRESET_DECK/);
  await expect(page.locator("tbody tr")).toHaveCount(1);
  await expect(candidateRow(page, deckName)).toHaveCount(1);
});

test("公開済みで絞り込むと、公開済みのものが選ぶ欄なしで並び、公開したものもそこに残る", async ({
  page,
}) => {
  await loginAsOperator(page);
  const id = crypto.randomUUID().slice(0, 8);
  const publishedName = `済み-${id}`;
  const unpublishedName = `まだ-${id}`;
  await createPublishedCreatures(page, [publishedName], publishedName);
  await createUnpublishedCreatures(page, [unpublishedName], unpublishedName);
  await openPublishPage(page, [unpublishedName]);
  await expect(candidateRow(page, publishedName)).toHaveCount(0);

  await page.getByRole("textbox", { name: "名前" }).fill(id);
  await page.getByRole("checkbox", { name: "公開済み", exact: true }).check();
  await page.getByRole("checkbox", { name: "未公開", exact: true }).check();
  await page.getByRole("button", { name: "絞り込む" }).click();

  await expect(page.locator("tbody tr")).toHaveCount(2);
  await expect(candidateRow(page, publishedName)).toContainText("公開済み");
  await expect(checkbox(page, "カード", publishedName)).toHaveCount(0);
  await checkbox(page, "カード", unpublishedName).check();
  await publishButton(page).click();

  await expect(page.getByText("1 件を公開しました")).toBeVisible();
  await expect(candidateRow(page, unpublishedName)).toContainText("公開済み");
  await expect(candidateRow(page, unpublishedName)).not.toContainText(
    "更新あり",
  );
  await expect(checkbox(page, "カード", unpublishedName)).toHaveCount(0);
});
