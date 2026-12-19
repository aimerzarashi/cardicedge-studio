import type { Page } from "@playwright/test";
import {
  presetDeckRevisionQuery,
  registerPresetDeckMutation,
  setPresetDeckCardCountsMutation,
} from "@/app/preset-decks/operations";
import { revisionReached } from "@/app/revision";
import { createPublishedCreatures } from "./card";
import { callCore, expectSuccess, untilReached } from "./core";
import { expect } from "./fixtures";
import { publishByCore } from "./publish";

// 空から登録すると、詳細に反映されてから詳細の画面に移る
export async function registerPresetDeck(page: Page, name: string) {
  await page.goto("/preset-decks/new");
  await page.getByLabel("名前").fill(name);
  await page.getByRole("button", { name: "登録する" }).click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText(name);
}

// ここから下は、確かめたいことの前準備としてプリセットデッキを入れる道具。画面で空から登録する流れは preset-decks.spec.ts で確かめている。
// ログインしてから呼ぶ。投影に届くまで待つため、返した URL をすぐ開ける
export async function untilPresetDeckReached(
  page: Page,
  id: string,
  revision: string,
) {
  await untilReached(`プリセットデッキ ${id} が詳細に届く`, async () => {
    const data = await callCore(page, presetDeckRevisionQuery, { id });
    return (
      data.presetDeck.__typename === "PresetDeck" &&
      revisionReached(data.presetDeck.revision, revision)
    );
  });
}

async function registerPresetDeckByCore(page: Page, name: string) {
  const data = await callCore(page, registerPresetDeckMutation, {
    input: { name },
  });
  expectSuccess(data.registerPresetDeck, "RegisterPresetDeckSuccess");
  return data.registerPresetDeck;
}

// 空のプリセットデッキ（未公開）を登録して、詳細の URL（パス）を返す
export async function createPresetDeck(
  page: Page,
  name: string,
): Promise<string> {
  const deck = await registerPresetDeckByCore(page, name);
  await untilPresetDeckReached(page, deck.id, deck.revision);
  return `/preset-decks/${deck.id}`;
}

// 4 枚ずつ 10 種類の公開済みのクリーチャー（合計 40 枚）を作る。名前は共通の接尾辞 id を持つ
export async function createTenCreatures(page: Page) {
  const id = crypto.randomUUID().slice(0, 8);
  const names = Array.from({ length: 10 }, (_, i) => `c${i}-${id}`);
  const created = await createPublishedCreatures(page, names, id);
  return { id, names, cardIds: created.map((card) => card.id) };
}

// 合計がちょうど 40 枚のプリセットデッキ（4 枚ずつ 10 種類の公開済みのクリーチャー）を入れ、詳細の URL とカード名を返す
export async function createFullPresetDeck(
  page: Page,
  name: string,
): Promise<{ deckURL: string; cards: string[] }> {
  const { names, cardIds } = await createTenCreatures(page);
  const deck = await registerPresetDeckByCore(page, name);
  const data = await callCore(page, setPresetDeckCardCountsMutation, {
    input: {
      id: deck.id,
      revision: deck.revision,
      cards: cardIds.map((cardId) => ({ cardId, count: 4 })),
    },
  });
  expectSuccess(data.setPresetDeckCardCounts, "SetPresetDeckCardCountsSuccess");
  await untilPresetDeckReached(
    page,
    deck.id,
    data.setPresetDeckCardCounts.revision,
  );
  return { deckURL: `/preset-decks/${deck.id}`, cards: names };
}

// 公開済みのプリセットデッキ（40 枚）を入れ、公開用の ID を返す。スターターセットに割り当てる前準備に使う
export async function createPublishedPresetDeck(
  page: Page,
  name: string,
): Promise<string> {
  const { deckURL } = await createFullPresetDeck(page, name);
  const id = deckURL.replace("/preset-decks/", "");
  await publishPresetDeck(page, id);
  return id;
}

// 入れてあるプリセットデッキを、今の内容で公開する。詳細に届くまで待つ
export async function publishPresetDeck(page: Page, id: string) {
  const detail = await callCore(page, presetDeckRevisionQuery, { id });
  expectSuccess(detail.presetDeck, "PresetDeck");
  const revision = await publishByCore(page, "PRESET_DECK", {
    id,
    revision: detail.presetDeck.revision,
  });
  await untilPresetDeckReached(page, id, revision);
}
