import type { Locator, Page } from "@playwright/test";
import { expect } from "./fixtures";

// 詳細の画面の「〜を編集する」でダイアログを開き、中の target が出るまで読み直して開き直す（studio#111。game#130 と同じ形）。
// ボタンはハイドレーションの前に押すと開かず、選べるもの・保存した値は core の投影が追いつくまで出ないので、両方を同じ形で待つ
export async function openEditor(
  page: Page,
  button: string,
  target: (dialog: Locator) => Locator,
): Promise<Locator> {
  const dialog = page.getByRole("dialog");
  await expect(async () => {
    await page.reload();
    await page.getByRole("button", { name: button }).click();
    await expect(target(dialog)).toBeVisible({ timeout: 1000 });
  }).toPass();
  return dialog;
}

// 保存したら閉じるダイアログが閉じたこと（保存して詳細に反映し終えた）
export async function expectClosed(dialog: Locator) {
  await expect(dialog).toHaveCount(0);
}

// 続けて決めるダイアログを閉じる。右上の × は「ダイアログを閉じる」なので、下のボタンだけを名前の全体で選ぶ
export async function closeEditor(dialog: Locator) {
  await dialog.getByRole("button", { name: "閉じる", exact: true }).click();
  await expectClosed(dialog);
}

// 詳細の使用不可にする（使用可に戻す）・削除するのボタンの行
export function statusActions(page: Page) {
  return page.getByRole("group", { name: "状態の操作" });
}
