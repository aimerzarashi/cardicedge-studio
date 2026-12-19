import type { Page } from "@playwright/test";
import {
  npcMindsetRevisionQuery,
  registerNpcMindsetMutation,
} from "@/app/npc-mindsets/operations";
import { revisionReached } from "@/app/revision";
import { callCore, expectSuccess, untilReached } from "./core";
import { publishByCore } from "./publish";

// 確かめたいことの前準備として NPC の思考パターンを入れる道具。画面で登録する流れは npc-mindsets.spec.ts で確かめている。
// ログインしてから呼ぶ。投影に届くまで待つため、返した URL をすぐ開ける
async function untilNpcMindsetReached(
  page: Page,
  id: string,
  revision: string,
) {
  await untilReached(`NPC の思考パターン ${id} が詳細に届く`, async () => {
    const data = await callCore(page, npcMindsetRevisionQuery, { id });
    return (
      data.npcMindset.__typename === "NpcMindset" &&
      revisionReached(data.npcMindset.revision, revision)
    );
  });
}

// NPC の思考パターン（未公開）を登録して、詳細の URL（パス）を返す
export async function createNpcMindset(
  page: Page,
  name: string,
): Promise<string> {
  const data = await callCore(page, registerNpcMindsetMutation, {
    input: { name },
  });
  expectSuccess(data.registerNpcMindset, "RegisterNpcMindsetSuccess");
  const { id, revision } = data.registerNpcMindset;
  await untilNpcMindsetReached(page, id, revision);
  return `/npc-mindsets/${id}`;
}

// 公開済みの NPC の思考パターンを入れ、公開用の ID を返す。NPC のアバターに割り当てる前準備に使う
export async function createPublishedNpcMindset(
  page: Page,
  name: string,
): Promise<string> {
  const id = (await createNpcMindset(page, name)).replace("/npc-mindsets/", "");
  await publishNpcMindset(page, id);
  return id;
}

// 入れてある NPC の思考パターンを、今の内容で公開する。詳細に届くまで待つ
export async function publishNpcMindset(page: Page, id: string) {
  const detail = await callCore(page, npcMindsetRevisionQuery, { id });
  expectSuccess(detail.npcMindset, "NpcMindset");
  const revision = await publishByCore(page, "NPC_MINDSET", {
    id,
    revision: detail.npcMindset.revision,
  });
  await untilNpcMindsetReached(page, id, revision);
}
