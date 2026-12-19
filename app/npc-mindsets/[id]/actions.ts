"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import {
  changeNpcMindsetAvailabilityMutation,
  setNpcMindsetActionWeightsMutation,
  setNpcMindsetCriterionWeightsMutation,
} from "@/app/npc-mindsets/operations";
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
  REVISION_CONFLICT,
} from "../../messages";
import { isCriterion, isMatchAction } from "../labels";
import { waitNpcMindset } from "../wait-npc-mindset";
import {
  parseWeights,
  type SetWeightsState,
  weightsErrors,
} from "../weights-parse";

const renameNpcMindsetMutation = graphql(`
  mutation RenameNpcMindset($input: RenameNpcMindsetInput!) {
    renameNpcMindset(input: $input) {
      __typename
      ... on RenameNpcMindsetSuccess {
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

const deleteNpcMindsetMutation = graphql(`
  mutation DeleteNpcMindset($input: DeleteNpcMindsetInput!) {
    deleteNpcMindset(input: $input) {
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
  const reached = await waitNpcMindset(id, revision);
  refresh();
  return reached === "reached" ? { status } : { status: NOT_REFLECTED };
}

export async function renameNpcMindset(
  _previous: RenameDeckState,
  form: FormData,
): Promise<RenameDeckState> {
  const mindset = target(form);
  const name = form.get("name");
  if (mindset === undefined || typeof name !== "string") {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(renameNpcMindsetMutation, {
    input: { ...mindset, name },
  });
  if (!result.ok) {
    return { revision: mindset.revision, value: name, error: CORE_UNAVAILABLE };
  }

  const renamed = result.data.renameNpcMindset;
  switch (renamed.__typename) {
    case "RenameNpcMindsetSuccess":
      return showChanged(renamed.id, renamed.revision, "名前を変えました");
    case "ValidationErrors":
      return {
        revision: mindset.revision,
        value: name,
        nameError: nameErrorMessage(renamed.errors),
      };
    case "NpcMindsetNameAlreadyInUseError":
      return {
        revision: mindset.revision,
        value: name,
        nameError: NAME_ALREADY_IN_USE,
      };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    // 出し直すと「見つからない」になり、削除されたことが分からないため、出し直さずに知らせる
    case "NpcMindsetDeletedError":
      return { error: DELETED };
    // 画面を出し直すと「見つからない」になる
    case "NpcMindsetNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { revision: mindset.revision, value: name, error: FORBIDDEN };
  }
}

export async function setNpcMindsetActionWeights(
  _previous: SetWeightsState,
  form: FormData,
): Promise<SetWeightsState> {
  const mindset = target(form);
  if (mindset === undefined) {
    return { error: INVALID_TARGET };
  }

  const parsed = parseWeights(form, mindset.revision);
  if (parsed.kind === "invalid") {
    return parsed.state;
  }
  const { values, weights } = parsed;
  const input = weights.flatMap(({ key, weight }) =>
    isMatchAction(key) ? [{ action: key, weight }] : [],
  );
  if (input.length !== weights.length) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(setNpcMindsetActionWeightsMutation, {
    input: { ...mindset, weights: input },
  });
  if (!result.ok) {
    return { revision: mindset.revision, values, error: CORE_UNAVAILABLE };
  }

  const changed = result.data.setNpcMindsetActionWeights;
  switch (changed.__typename) {
    case "SetNpcMindsetActionWeightsSuccess":
      return showChanged(changed.id, changed.revision, "重みを保存しました");
    case "ValidationErrors":
      return {
        revision: mindset.revision,
        values,
        ...weightsErrors(changed.errors, weights),
      };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "NpcMindsetDeletedError":
      return { error: DELETED };
    case "NpcMindsetNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { revision: mindset.revision, values, error: FORBIDDEN };
  }
}

export async function setNpcMindsetCriterionWeights(
  _previous: SetWeightsState,
  form: FormData,
): Promise<SetWeightsState> {
  const mindset = target(form);
  if (mindset === undefined) {
    return { error: INVALID_TARGET };
  }

  const parsed = parseWeights(form, mindset.revision);
  if (parsed.kind === "invalid") {
    return parsed.state;
  }
  const { values, weights } = parsed;
  const input = weights.flatMap(({ key, weight }) =>
    isCriterion(key) ? [{ criterion: key, weight }] : [],
  );
  if (input.length !== weights.length) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(setNpcMindsetCriterionWeightsMutation, {
    input: { ...mindset, weights: input },
  });
  if (!result.ok) {
    return { revision: mindset.revision, values, error: CORE_UNAVAILABLE };
  }

  const changed = result.data.setNpcMindsetCriterionWeights;
  switch (changed.__typename) {
    case "SetNpcMindsetCriterionWeightsSuccess":
      return showChanged(changed.id, changed.revision, "重みを保存しました");
    case "ValidationErrors":
      return {
        revision: mindset.revision,
        values,
        ...weightsErrors(changed.errors, weights),
      };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "NpcMindsetDeletedError":
      return { error: DELETED };
    case "NpcMindsetNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { revision: mindset.revision, values, error: FORBIDDEN };
  }
}

export async function deleteNpcMindset(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const mindset = target(form);
  if (mindset === undefined) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(deleteNpcMindsetMutation, { input: mindset });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const deleted = result.data.deleteNpcMindset;
  switch (deleted.__typename) {
    // 一覧は投影から読むため、移った直後は少し残ることがある。消えるまでは待たない（プリセットデッキと同じ）
    case "DeleteNpcMindsetSuccess":
      return redirect("/npc-mindsets");
    case "NpcMindsetAlreadyPublishedError":
      refresh();
      return { error: ALREADY_PUBLISHED };
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "NpcMindsetDeletedError":
      return { error: DELETED };
    case "NpcMindsetNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}

export async function changeNpcMindsetAvailability(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const mindset = availabilityTarget(form);
  if (mindset === undefined) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(changeNpcMindsetAvailabilityMutation, {
    input: mindset,
  });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const changed = result.data.changeNpcMindsetAvailability;
  switch (changed.__typename) {
    case "ChangeNpcMindsetAvailabilitySuccess":
      return showChanged(
        changed.id,
        changed.revision,
        AVAILABILITY_CHANGED[mindset.availability],
      );
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "NpcMindsetDeletedError":
      return { error: DELETED };
    case "NpcMindsetNotFoundError":
      refresh();
      return {};
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}
