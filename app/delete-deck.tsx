"use client";

import { Button, Group, Stack, Text } from "@mantine/core";
import { useActionState, useState } from "react";
import type { Notice } from "./deck-form";
import { ErrorText } from "./ui";

const initialState: Notice = {};

// 削除は取り消せないため、danger の塗りにする
const DANGER = {
  variant: "filled",
  color: "danger",
  className: "ds-btn-danger",
} as const;

// 削除は取り消せないため、押し間違いを防ぐ確認を同じ画面の中に出す。確認は開いたときの版に結びつけ、ほかの操作で
// 版が変わったら閉じる（開いたまま最新を出し直すと、変わった中身を見直さずに削除できてしまう）
export function DeleteDeck({
  action,
  id,
  revision,
  name,
  deletable,
}: {
  action: (previous: Notice, form: FormData) => Promise<Notice>;
  id: string;
  revision: string;
  name: string;
  // 一度も公開していないか。公開したものは消せないので false にし、ボタンを出さない。部品ごと外すと、
  // ほかの画面で先に公開されて断られたときに、最新を出し直したところで断った理由まで消えてしまう
  deletable: boolean;
}) {
  const [confirmingAt, setConfirmingAt] = useState<string>();
  const [state, formAction, isPending] = useActionState(action, initialState);
  const confirming = confirmingAt === revision;
  if (!deletable) {
    return state.error ? <ErrorText>{state.error}</ErrorText> : null;
  }

  return (
    <Stack gap="xs" align="flex-start">
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {confirming ? (
        <form action={formAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="revision" value={revision} />
          <Stack gap="xs">
            <Text>「{name}」を削除します。よろしいですか？</Text>
            <Group gap="xs">
              <Button type="submit" loading={isPending} {...DANGER}>
                削除する
              </Button>
              <Button
                type="button"
                variant="default"
                disabled={isPending}
                onClick={() => setConfirmingAt(undefined)}
              >
                やめる
              </Button>
            </Group>
          </Stack>
        </form>
      ) : (
        <Button
          type="button"
          onClick={() => setConfirmingAt(revision)}
          {...DANGER}
        >
          削除する
        </Button>
      )}
    </Stack>
  );
}
