import type { Page } from "@playwright/test";
import { revisionReached } from "@/app/revision";
import {
  registerStarterSetMutation,
  setStarterSetUnlockPresetDecksMutation,
  starterSetRevisionQuery,
} from "@/app/starter-sets/operations";
import { callCore, expectSuccess, untilReached } from "./core";
import { createPublishedPresetDeck } from "./preset-deck";
import { publishByCore } from "./publish";

// 確かめたいことの前準備としてスターターセットを入れる道具。画面で登録する流れは starter-sets.spec.ts で確かめている。
// ログインしてから呼ぶ。投影に届くまで待つため、返した URL をすぐ開ける

async function untilStarterSetReached(
  page: Page,
  id: string,
  revision: string,
) {
  await untilReached(`スターターセット ${id} が詳細に届く`, async () => {
    const reached = await callCore(page, starterSetRevisionQuery, { id });
    return (
      reached.starterSet.__typename === "StarterSet" &&
      revisionReached(reached.starterSet.revision, revision)
    );
  });
}

// スターターセット（未公開）を登録して、詳細の URL（パス）を返す
export async function createStarterSet(
  page: Page,
  name: string,
): Promise<string> {
  const data = await callCore(page, registerStarterSetMutation, {
    input: { name },
  });
  expectSuccess(data.registerStarterSet, "RegisterStarterSetSuccess");
  const { id, revision } = data.registerStarterSet;
  await untilStarterSetReached(page, id, revision);
  return `/starter-sets/${id}`;
}

// 公開済みのスターターセット（公開済みのプリセットデッキだけを割り当てたもの）を入れ、公開用の ID を返す
export async function createPublishedStarterSet(
  page: Page,
  name: string,
): Promise<string> {
  const deckId = await createPublishedPresetDeck(
    page,
    `デッキ-${crypto.randomUUID().slice(0, 8)}`,
  );
  const registered = await callCore(page, registerStarterSetMutation, {
    input: { name },
  });
  expectSuccess(registered.registerStarterSet, "RegisterStarterSetSuccess");
  const { id, revision } = registered.registerStarterSet;
  const data = await callCore(page, setStarterSetUnlockPresetDecksMutation, {
    input: { id, revision, unlockPresetDeckIds: [deckId] },
  });
  expectSuccess(
    data.setStarterSetUnlockPresetDecks,
    "SetStarterSetUnlockPresetDecksSuccess",
  );
  const published = await publishByCore(page, "STARTER_SET", {
    id,
    revision: data.setStarterSetUnlockPresetDecks.revision,
  });
  await untilStarterSetReached(page, id, published);
  return id;
}
