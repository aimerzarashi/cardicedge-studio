"use client";

import { Button, Group } from "@mantine/core";
import { useActionState } from "react";
import type { Notice } from "../../deck-form";
import { ErrorText, StatusText } from "../../ui";
import { setNpcAvatarMindsets } from "./actions";

const initialState: Notice = {};

// 割り当てる・外すボタン。押すと、変えた後の一覧（mindsetIds）をまるごと送る（core が一覧にそろえる操作のため、足す・外すを
// 別の操作にしない）
export function SetMindsetsButton({
  id,
  revision,
  mindsetIds,
  kind,
  label,
  accessibleName,
}: {
  id: string;
  revision: string;
  mindsetIds: string[];
  kind: "assign" | "unassign";
  label: string;
  accessibleName: string;
}) {
  const [state, formAction, isPending] = useActionState(
    setNpcAvatarMindsets,
    initialState,
  );

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="kind" value={kind} />
      {mindsetIds.map((mindsetId) => (
        <input
          key={mindsetId}
          type="hidden"
          name="mindsetId"
          value={mindsetId}
        />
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
