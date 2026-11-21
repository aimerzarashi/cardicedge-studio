"use client";

import { Button, Stack } from "@mantine/core";
import { useActionState } from "react";
import { PublishProblemList } from "./boards/publish-problems";
import type { PublishState } from "./deck-form";
import { BUTTON_TONES, type ButtonTone, ErrorText, StatusText } from "./ui";

const initialState: PublishState = {};

// 使用不可にするは取り消せないため、呼び出し側が tone="danger" で danger の塗りを選ぶ
export function StatusButton({
  action,
  label,
  id,
  revision,
  tone = "primary",
}: {
  action: (previous: PublishState, form: FormData) => Promise<PublishState>;
  label: string;
  id: string;
  revision: number;
  tone?: ButtonTone;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);

  return (
    <Stack gap="xs" align="flex-start">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {/* 版が変わった後は、古い版の理由を残さない */}
      {state.problems && state.revision === revision && (
        <PublishProblemList problems={state.problems} />
      )}
      <form action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Button type="submit" loading={isPending} {...BUTTON_TONES[tone]}>
          {label}
        </Button>
      </form>
    </Stack>
  );
}
