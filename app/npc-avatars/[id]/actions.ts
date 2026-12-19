"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  changeNpcAvatarAvailabilityMutation,
  setNpcAvatarDecksMutation,
  setNpcAvatarMindsetsMutation,
} from "@/app/npc-avatars/operations";
import { graphql } from "@/graphql";
import { callCore } from "@/lib/core";
import {
  availabilityTarget,
  type Notice,
  type RenameDeckState,
  target,
} from "../../deck-form";
import {
  ALREADY_PUBLISHED,
  AVAILABILITY_CHANGED,
  CORE_UNAVAILABLE,
  DELETED,
  FORBIDDEN,
  INVALID_TARGET,
  NAME_ALREADY_IN_USE,
  NOT_REFLECTED,
  nameErrorMessage,
  npcAvatarDeckErrorMessage,
  npcAvatarMindsetErrorMessage,
  REVISION_CONFLICT,
} from "../../messages";
import { waitNpcAvatar } from "../wait-npc-avatar";

const renameNpcAvatarMutation = graphql(`
  mutation RenameNpcAvatar($input: RenameNpcAvatarInput!) {
    renameNpcAvatar(input: $input) {
      __typename
      ... on RenameNpcAvatarSuccess {
        id
        revision
      }
      ... on ValidationErrors {
        errors {
          __typename
          ... on FieldTooLong {
            max
          }
        }
      }
    }
  }
`);

const deleteNpcAvatarMutation = graphql(`
  mutation DeleteNpcAvatar($input: DeleteNpcAvatarInput!) {
    deleteNpcAvatar(input: $input) {
      __typename
    }
  }
`);

// 操作の結果の revision が詳細に届いてから出し直す（届く前に出し直すと、古い revision のまま次の操作をしてしまう）
async function showChanged(
  id: string,
  revision: string,
  status: string,
): Promise<Notice> {
  const reached = await waitNpcAvatar(id, revision);
  refresh();
  return reached === "reached" ? { status } : { status: NOT_REFLECTED };
}

export async function renameNpcAvatar(
  _previous: RenameDeckState,
  form: FormData,
): Promise<RenameDeckState> {
  const avatar = target(form);
  const name = form.get("name");
  if (avatar === undefined || typeof name !== "string") {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(renameNpcAvatarMutation, {
    input: { ...avatar, name },
  });
  if (!result.ok) {
    return { revision: avatar.revision, value: name, error: CORE_UNAVAILABLE };
  }

  const renamed = result.data.renameNpcAvatar;
  switch (renamed.__typename) {
    case "RenameNpcAvatarSuccess":
      return showChanged(renamed.id, renamed.revision, "名前を変えました");
    case "ValidationErrors":
      return {
        revision: avatar.revision,
        value: name,
        nameError: nameErrorMessage(renamed.errors),
      };
    case "NpcAvatarNameAlreadyInUseError":
      return {
        revision: avatar.revision,
        value: name,
        nameError: NAME_ALREADY_IN_USE,
      };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    // 出し直すと「見つからない」になり、削除されたことが分からないため、出し直さずに知らせる
    case "NpcAvatarDeletedError":
      return { error: DELETED };
    // 画面を出し直すと「見つからない」になる
    case "NpcAvatarNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { revision: avatar.revision, value: name, error: FORBIDDEN };
  }
}

export async function deleteNpcAvatar(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const avatar = target(form);
  if (avatar === undefined) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(deleteNpcAvatarMutation, { input: avatar });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const deleted = result.data.deleteNpcAvatar;
  switch (deleted.__typename) {
    // 一覧は投影から読むため、移った直後は少し残ることがある。消えるまでは待たない（プリセットデッキと同じ）
    case "DeleteNpcAvatarSuccess":
      return redirect("/npc-avatars");
    case "NpcAvatarAlreadyPublishedError":
      refresh();
      return { error: ALREADY_PUBLISHED };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "NpcAvatarDeletedError":
      return { error: DELETED };
    case "NpcAvatarNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}

export async function changeNpcAvatarAvailability(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const avatar = availabilityTarget(form);
  if (avatar === undefined) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(changeNpcAvatarAvailabilityMutation, {
    input: avatar,
  });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const changed = result.data.changeNpcAvatarAvailability;
  switch (changed.__typename) {
    case "ChangeNpcAvatarAvailabilitySuccess":
      return showChanged(
        changed.id,
        changed.revision,
        AVAILABILITY_CHANGED[avatar.availability],
      );
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "NpcAvatarDeletedError":
      return { error: DELETED };
    case "NpcAvatarNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}

// 割り当てる・外すのどちらも、変えた後の一覧（deckId を並べた隠し項目）をまるごと送る（core の setNpcAvatarDecks が一覧に
// そろえる操作のため）。並びは画面に出ている割り当てた順のまま
export async function setNpcAvatarDecks(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const avatar = target(form);
  const deckIds = form.getAll("deckId");
  // 知らせの文言は、押したボタンの種類（割り当てる・外す）から作る
  const kind = form.get("kind");
  if (
    avatar === undefined ||
    !deckIds.every((deckId) => typeof deckId === "string") ||
    (kind !== "assign" && kind !== "unassign")
  ) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(setNpcAvatarDecksMutation, {
    input: { ...avatar, deckIds },
  });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const changed = result.data.setNpcAvatarDecks;
  switch (changed.__typename) {
    case "SetNpcAvatarDecksSuccess":
      return showChanged(
        changed.id,
        changed.revision,
        kind === "assign" ? "割り当てました" : "外しました",
      );
    case "ValidationErrors":
      refresh();
      return { error: npcAvatarDeckErrorMessage(changed.errors) };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "NpcAvatarDeletedError":
      return { error: DELETED };
    case "NpcAvatarNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}

// 割り当てる・外すのどちらも、変えた後の一覧（mindsetId を並べた隠し項目）をまるごと送る（デッキと同じ。core の
// setNpcAvatarMindsets が一覧にそろえる操作のため）
export async function setNpcAvatarMindsets(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const avatar = target(form);
  const mindsetIds = form.getAll("mindsetId");
  // 知らせの文言は、押したボタンの種類（割り当てる・外す）から作る
  const kind = form.get("kind");
  if (
    avatar === undefined ||
    !mindsetIds.every((mindsetId) => typeof mindsetId === "string") ||
    (kind !== "assign" && kind !== "unassign")
  ) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(setNpcAvatarMindsetsMutation, {
    input: { ...avatar, mindsetIds },
  });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const changed = result.data.setNpcAvatarMindsets;
  switch (changed.__typename) {
    case "SetNpcAvatarMindsetsSuccess":
      return showChanged(
        changed.id,
        changed.revision,
        kind === "assign" ? "割り当てました" : "外しました",
      );
    case "ValidationErrors":
      refresh();
      return { error: npcAvatarMindsetErrorMessage(changed.errors) };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "NpcAvatarDeletedError":
      return { error: DELETED };
    case "NpcAvatarNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}
