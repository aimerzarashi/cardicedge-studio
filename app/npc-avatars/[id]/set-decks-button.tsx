"use client";

import { Button, Group } from "@mantine/core";
import { useActionState } from "react";
import type { Notice } from "../../deck-form";
import { ErrorText, StatusText } from "../../ui";
import { setNpcAvatarDecks } from "./actions";

const initialState: Notice = {};

// 割り当てる・外すボタン。押すと、変えた後の一覧（deckIds）をまるごと送る（core が一覧にそろえる操作のため、足す・外すを
// 別の操作にしない）
export function SetDecksButton({
  id,
  revision,
  deckIds,
  kind,
  label,
  accessibleName,
}: {
  id: string;
  revision: string;
  deckIds: string[];
  kind: "assign" | "unassign";
  label: string;
  accessibleName: string;
}) {
  const [state, formAction, isPending] = useActionState(
    setNpcAvatarDecks,
    initialState,
  );

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="kind" value={kind} />
      {deckIds.map((deckId) => (
        <input key={deckId} type="hidden" name="deckId" value={deckId} />
      ))}
      <Group gap="xs">
        <Button
          type="submit"
          variant="default"
          size="xs"
          loading={isPending}
          disabled={isPending}
          aria-label={accessibleName}
        >
          {label}
        </Button>
        {state.status && <StatusText>{state.status}</StatusText>}
        {state.error && <ErrorText>{state.error}</ErrorText>}
      </Group>
    </form>
  );
}
