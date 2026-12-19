"use client";

import { Button, Group } from "@mantine/core";
import { useActionState } from "react";
import type { Notice } from "../../deck-form";
import { ErrorText, StatusText } from "../../ui";

const initialState: Notice = {};

// 割り当てる・外すボタン。押すと、変えた後の一覧（ids）をまるごと送る（core が一覧にそろえる操作のため、足す・外すを
// 別の操作にしない）。解放するプリセットデッキ・解放するボード・解放する NPC で同じ形のため、操作（action）と隠し項目の名前（field）を受け取る
export function SetItemsButton({
  action,
  field,
  id,
  revision,
  ids,
  kind,
  label,
  accessibleName,
}: {
  action: (previous: Notice, form: FormData) => Promise<Notice>;
  field: string;
  id: string;
  revision: string;
  ids: string[];
  kind: "assign" | "unassign";
  label: string;
  accessibleName: string;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);

  return (
    <form action={formAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="revision" value={revision} />
      <input type="hidden" name="kind" value={kind} />
      {ids.map((itemId) => (
        <input key={itemId} type="hidden" name={field} value={itemId} />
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
