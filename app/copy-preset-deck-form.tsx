"use client";

import { Button, Group, Stack, TextInput } from "@mantine/core";
import { useActionState } from "react";
import type { RegisterFromPresetDeckState } from "./deck-form";
import { ErrorText, StatusText, TextLink } from "./ui";

const initialState: RegisterFromPresetDeckState = {};

// 名前は元から写さず、入れてから作る（元の名前のままだと、同じプリセットデッキから 2 つ目を作ると名前の重複になるため）。
// 入力欄には最初から元の名前を入れておき、そのままでよければ直さずに作れる
export function CopyPresetDeckForm({
  action,
  basePath,
  presetDeckId,
  name,
}: {
  action: (
    previous: RegisterFromPresetDeckState,
    form: FormData,
  ) => Promise<RegisterFromPresetDeckState>;
  // 登録したデッキの詳細の親のパス（/grant-decks 等）
  basePath: string;
  presetDeckId: string;
  name: string;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  const errorId = `copy-name-error-${presetDeckId}`;

  return (
    <form action={formAction}>
      <input type="hidden" name="presetDeckId" value={presetDeckId} />
      <Stack gap="xs">
        {/* 送信の後、React は入力欄を defaultValue に戻すため、誤りのときに入力した値が残るよう state の値を渡す */}
        <Group align="flex-start" wrap="nowrap">
          <TextInput
            name="name"
            required
            aria-label={`${name}からコピーして作るデッキの名前`}
            defaultValue={state.value ?? name}
            error={state.nameError}
            errorProps={{ id: errorId, role: "alert" }}
          />
          <Button
            type="submit"
            variant="default"
            loading={isPending}
            aria-label={`${name}をコピーして作る`}
          >
            コピーして作る
          </Button>
        </Group>
        {state.registeredId !== undefined && (
          <StatusText>
            登録しました。詳細に反映されるまで時間がかかっています。{" "}
            <TextLink href={`${basePath}/${state.registeredId}`}>
              詳細へ
            </TextLink>
          </StatusText>
        )}
        {state.error && <ErrorText>{state.error}</ErrorText>}
      </Stack>
    </form>
  );
}
