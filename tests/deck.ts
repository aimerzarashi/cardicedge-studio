import type { Page } from "@playwright/test";
import { expect } from "./fixtures";

export function section(page: Page, heading: string) {
  return page.getByRole("region", { name: heading });
}

// カードの一覧は投影されてから出るため、出るまで絞り込み直す
export async function searchCards(
  page: Page,
  deckURL: string,
  name: string,
  count: number,
) {
  await expect(async () => {
    // 探す欄は「入れたカードを編集する」のダイアログ（?edit=cards）の中にある（studio#111）
    await page.goto(`${deckURL}?edit=cards&name=${encodeURIComponent(name)}`);
    await expect(
      section(page, "カードを探す").locator("[data-card]"),
    ).toHaveCount(count);
  }).toPass();
}
