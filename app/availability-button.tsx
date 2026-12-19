"use client";

import { Button, Stack } from "@mantine/core";
import { useActionState } from "react";
import type { Availability } from "@/graphql/graphql";
import type { Notice } from "./deck-form";
import { ErrorText, StatusText } from "./ui";

const initialState: Notice = {};

// 使用可否を切り替えるボタン。使用不可は使用可に戻せるので、danger の塗りにしない（2026-12-19 オーナー。studio#119）
export function AvailabilityButton({
  action,
  id,
  revision,
  availability,
  name,
}: {
  action: (previous: Notice, form: FormData) => Promise<Notice>;
  id: string;
  revision: string;
  // 今の使用可否
  availability: Availability;
  // 一覧の行に置くときの対象の名前。同じ言葉のボタンが並ぶので、読み上げで見分けられるようにする
  name?: string;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  const [next, label] =
    availability === "AVAILABLE"
      ? ["UNAVAILABLE", "使用不可にする"]
      : ["AVAILABLE", "使用可に戻す"];

  return (
    <Stack gap="xs" align="flex-start">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <form action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <input type="hidden" name="availability" value={next} />
        <Button
          type="submit"
          variant="default"
          loading={isPending}
          aria-label={name === undefined ? undefined : `${name}を${label}`}
        >
          {label}
        </Button>
      </form>
    </Stack>
  );
}
