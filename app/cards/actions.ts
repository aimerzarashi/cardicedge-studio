"use server";

import { refresh } from "next/cache";
import { changeCardAvailabilityMutation } from "@/app/cards/operations";
import { callCore } from "@/lib/core";
import { availabilityTarget, type Notice } from "../deck-form";
import {
  AVAILABILITY_CHANGED,
  CORE_UNAVAILABLE,
  FORBIDDEN,
  INVALID_TARGET,
  NOT_REFLECTED,
  REVISION_CONFLICT,
} from "../messages";
import { waitCard } from "./wait-card";

export async function changeCardAvailability(
  _previous: Notice,
  form: FormData,
): Promise<Notice> {
  const card = availabilityTarget(form);
  if (card === undefined) {
    return { error: INVALID_TARGET };
  }

  const result = await callCore(changeCardAvailabilityMutation, {
    input: card,
  });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const changed = result.data.changeCardAvailability;
  switch (changed.__typename) {
    case "ChangeCardAvailabilitySuccess": {
      const reached = await waitCard(changed.id, changed.revision);
      refresh();
      return {
        status:
          reached === "reached"
            ? AVAILABILITY_CHANGED[card.availability]
            : NOT_REFLECTED,
      };
    }
    case "RevisionConflictError":
      refresh();
      return { error: REVISION_CONFLICT };
    case "CardNotFoundError":
      refresh();
      return { error: "このカードは見つかりません" };
    case "ForbiddenError":
      return { error: FORBIDDEN };
  }
}
