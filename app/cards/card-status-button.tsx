"use client";

import { Button, Stack } from "@mantine/core";
import { useActionState } from "react";
import type { Notice } from "../deck-form";
import { BUTTON_TONES, type ButtonTone, ErrorText, StatusText } from "../ui";

const initialState: Notice = {};

// 一覧の 1 行ごとに送る。送るのは画面で見た版（revision）で、ほかの操作で変わっていれば core が「先に変えられた」にする。
// 使用不可にするは取り消せないため、呼び出し側が tone="danger" で danger の塗りを選ぶ（app/status-button.tsx と同じ）
export function CardStatusButton({
  action,
  label,
  id,
  revision,
  name,
  tone = "primary",
}: {
  action: (previous: Notice, form: FormData) => Promise<Notice>;
  label: string;
  id: string;
  revision: string;
  name: string;
  tone?: ButtonTone;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);

  return (
    <form action={formAction}>
      <Stack gap="xs" align="flex-start">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <input type="hidden" name="name" value={name} />
        <Button
          type="submit"
          loading={isPending}
          aria-label={`${name}を${label}`}
          {...BUTTON_TONES[tone]}
        >
          {label}
        </Button>
        {state.status && <StatusText>{state.status}</StatusText>}
        {state.error && <ErrorText>{state.error}</ErrorText>}
      </Stack>
    </form>
  );
}
