"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  publishPresetDeckMutation,
  setPresetDeckCardCountsMutation,
} from "@/app/preset-decks/operations";
import { graphql } from "@/graphql";
import { callCore } from "@/lib/core";
import {
  cardCountsErrors,
  type Notice,
  parseCardCounts,
  type RenameDeckState,
  type SetCardCountsState,
  target,
} from "../../deck-form";
import {
  CORE_UNAVAILABLE,
  DELETED,
  FORBIDDEN,
  INVALID_STATUS_TRANSITION,
  INVALID_TARGET,
  NAME_ALREADY_IN_USE,
  NOT_REFLECTED,
  nameErrorMessage,
  PRESET_DECK_NOT_DRAFT,
  REVISION_CONFLICT,
} from "../../messages";
import { waitPresetDeck } from "../wait-preset-deck";

const renamePresetDeckMutation = graphql(`
  mutation RenamePresetDeck($input: RenamePresetDeckInput!) {
    renamePresetDeck(input: $input) {
      __typename
      ... on RenamePresetDeckSuccess {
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

const deletePresetDeckMutation = graphql(`
  mutation DeletePresetDeck($input: DeletePresetDeckInput!) {
    deletePresetDeck(input: $input) {
      __typename
    }
  }
`);

const retirePresetDeckMutation = graphql(`
  mutation RetirePresetDeck($input: RetirePresetDeckInput!) {
    retirePresetDeck(input: $input) {
      __typename
      ... on RetirePresetDeckSuccess {
        id
        revision
      }
    }
  }
`);

// 操作の結果の revision が詳細に届いてから出し直す（届く前に出し直すと、古い revision のまま次の操作をしてしまう）
async function showChanged(
  id: string,
  revision: string,
  status: string,
): Promise<Notice> {
  const reached = await waitPresetDeck(id, revision);
  refresh();
  return reached === "reached" ? { status } : { status: NOT_REFLECTED };
}

export async function renamePresetDeck(
  _previous: RenameDeckState,
  form: FormData,
): Promise<RenameDeckState> {
  const deck = target(form);
  const name = form.get("name");
  if (deck === undefined || typeof name !== "string") {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(renamePresetDeckMutation, {
    input: { ...deck, name },
  });
  if (!result.ok) {
    return { revision: deck.revision, value: name, error: CORE_UNAVAILABLE };
  }

  const renamed = result.data.renamePresetDeck;
  switch (renamed.__typename) {
    case "RenamePresetDeckSuccess":
      return showChanged(renamed.id, renamed.revision, "名前を変えました");
    case "ValidationErrors":
      return {
        revision: deck.revision,
        value: name,
        nameError: nameErrorMessage(renamed.errors),
      };
    case "PresetDeckNameAlreadyInUseError":
      return {
        revision: deck.revision,
        value: name,
        nameError: NAME_ALREADY_IN_USE,
      };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    // 出し直すと「見つからない」になり、削除されたことが分からないため、出し直さずに知らせる
    case "PresetDeckDeletedError":
      return { error: DELETED };
    // 画面を出し直すと「見つからない」になる
    case "PresetDeckNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { revision: deck.revision, value: name, error: FORBIDDEN };
  }
}

export async function setPresetDeckCardCounts(
  _previous: SetCardCountsState,
  form: FormData,
): Promise<SetCardCountsState> {
  const deck = target(form);
  if (deck === undefined) {
    return { error: INVALID_TARGET };
  }

  const parsed = parseCardCounts(form, deck.revision);
  if (parsed.kind === "invalid") {
    return parsed.state;
  }
  if (parsed.kind === "unchanged") {
    return { status: "変えた枚数がありません" };
  }
  const { counts, changes } = parsed;

  const result = await callCore(setPresetDeckCardCountsMutation, {
    input: { ...deck, cards: changes },
  });
  if (!result.ok) {
    return { revision: deck.revision, counts, error: CORE_UNAVAILABLE };
  }

  const changed = result.data.setPresetDeckCardCounts;
  switch (changed.__typename) {
    case "SetPresetDeckCardCountsSuccess":
      return showChanged(changed.id, changed.revision, "枚数を保存しました");
    case "ValidationErrors":
      return {
        revision: deck.revision,
        counts,
        ...cardCountsErrors(changed.errors, changes),
      };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "PresetDeckDeletedError":
      return { error: DELETED };
    case "PresetDeckNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { revision: deck.revision, counts, error: FORBIDDEN };
  }
}

export async function deletePresetDeck(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const deck = target(form);
  if (deck === undefined) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(deletePresetDeckMutation, { input: deck });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const deleted = result.data.deletePresetDeck;
  switch (deleted.__typename) {
    // 一覧は投影から読むため、移った直後は少し残ることがある。消えるまでは待たない
    case "DeletePresetDeckSuccess":
      return redirect("/preset-decks");
    case "PresetDeckNotDraftError":
      refresh();
      return { error: PRESET_DECK_NOT_DRAFT };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "PresetDeckDeletedError":
      return { error: DELETED };
    case "PresetDeckNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}

export async function publishPresetDeck(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const deck = target(form);
  if (deck === undefined) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(publishPresetDeckMutation, { input: deck });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const published = result.data.publishPresetDeck;
  switch (published.__typename) {
    case "PublishPresetDeckSuccess":
      return showChanged(published.id, published.revision, "公開しました");
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "PresetDeckDeletedError":
      return { error: DELETED };
    case "PresetDeckNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}

export async function retirePresetDeck(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const deck = target(form);
  if (deck === undefined) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(retirePresetDeckMutation, { input: deck });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const retired = result.data.retirePresetDeck;
  switch (retired.__typename) {
    case "RetirePresetDeckSuccess":
      return showChanged(retired.id, retired.revision, "使用不可にしました");
    case "InvalidPresetDeckStatusTransitionError":
      refresh();
      return { error: INVALID_STATUS_TRANSITION };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "PresetDeckDeletedError":
      return { error: DELETED };
    case "PresetDeckNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}
