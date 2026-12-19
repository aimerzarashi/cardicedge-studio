import type { Page } from "@playwright/test";
import {
  npcAvatarRevisionQuery,
  registerNpcAvatarMutation,
  setNpcAvatarDecksMutation,
  setNpcAvatarMindsetsMutation,
} from "@/app/npc-avatars/operations";
import { revisionReached } from "@/app/revision";
import { uniqueName } from "./card";
import { callCore, expectSuccess, untilReached } from "./core";
import { createPublishedNpcDeck } from "./npc-deck";
import { createPublishedNpcMindset } from "./npc-mindset";
import { publishByCore } from "./publish";

// 確かめたいことの前準備として NPC のアバターを入れる道具。画面で登録する流れは npc-avatars.spec.ts で確かめている。
// ログインしてから呼ぶ。投影に届くまで待つため、返した URL をすぐ開ける

// NPC のアバター（未公開）を登録して、詳細の URL（パス）を返す
export async function createNpcAvatar(
  page: Page,
  name: string,
): Promise<string> {
  const data = await callCore(page, registerNpcAvatarMutation, {
    input: { name },
  });
  expectSuccess(data.registerNpcAvatar, "RegisterNpcAvatarSuccess");
  const { id, revision } = data.registerNpcAvatar;
  await untilReached(`NPC のアバター ${id} が詳細に届く`, async () => {
    const reached = await callCore(page, npcAvatarRevisionQuery, { id });
    return (
      reached.npcAvatar.__typename === "NpcAvatar" &&
      revisionReached(reached.npcAvatar.revision, revision)
    );
  });
  return `/npc-avatars/${id}`;
}

// 公開済みの NPC のデッキと思考パターンを 1 つずつ割り当てた NPC のアバター（未公開。公開できる）を入れ、詳細の URL（パス）を返す
export async function createPublishableNpcAvatar(
  page: Page,
  name: string,
): Promise<string> {
  const deckId = await createPublishedNpcDeck(page, `${name}のデッキ`);
  // 思考パターンの名前は 20 文字までなので、アバターの名前に足さない
  const mindsetId = await createPublishedNpcMindset(page, uniqueName("均衡"));
  const avatarURL = await createNpcAvatar(page, name);
  const id = avatarURL.replace("/npc-avatars/", "");
  const detail = await callCore(page, npcAvatarRevisionQuery, { id });
  expectSuccess(detail.npcAvatar, "NpcAvatar");
  const data = await callCore(page, setNpcAvatarDecksMutation, {
    input: { id, revision: detail.npcAvatar.revision, deckIds: [deckId] },
  });
  expectSuccess(data.setNpcAvatarDecks, "SetNpcAvatarDecksSuccess");
  const assigned = await callCore(page, setNpcAvatarMindsetsMutation, {
    input: {
      id,
      revision: detail.npcAvatar.revision,
      mindsetIds: [mindsetId],
    },
  });
  expectSuccess(assigned.setNpcAvatarMindsets, "SetNpcAvatarMindsetsSuccess");
  const revision = assigned.setNpcAvatarMindsets.revision;
  await untilReached(`NPC のアバター ${id} が詳細に届く`, async () => {
    const reached = await callCore(page, npcAvatarRevisionQuery, { id });
    return (
      reached.npcAvatar.__typename === "NpcAvatar" &&
      revisionReached(reached.npcAvatar.revision, revision)
    );
  });
  return avatarURL;
}

// 公開済みの NPC のアバターを入れ、公開用の ID を返す。スターターセットに割り当てる前準備に使う
export async function createPublishedNpcAvatar(
  page: Page,
  name: string,
): Promise<string> {
  const id = (await createPublishableNpcAvatar(page, name)).replace(
    "/npc-avatars/",
    "",
  );
  const detail = await callCore(page, npcAvatarRevisionQuery, { id });
  expectSuccess(detail.npcAvatar, "NpcAvatar");
  const revision = await publishByCore(page, "NPC_AVATAR", {
    id,
    revision: detail.npcAvatar.revision,
  });
  await untilReached(`NPC のアバター ${id} が詳細に届く`, async () => {
    const reached = await callCore(page, npcAvatarRevisionQuery, { id });
    return (
      reached.npcAvatar.__typename === "NpcAvatar" &&
      revisionReached(reached.npcAvatar.revision, revision)
    );
  });
  return id;
}
