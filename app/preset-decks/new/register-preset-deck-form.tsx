"use client";

import { Button, Group, Paper, Stack, TextInput } from "@mantine/core";
import { useActionState } from "react";
import { ErrorText, StatusText, TextLink } from "../../ui";
import { type RegisterPresetDeckState, registerPresetDeck } from "./actions";

const initialState: RegisterPresetDeckState = { value: "" };

export function RegisterPresetDeckForm() {
  const [state, formAction, isPending] = useActionState(
    registerPresetDeck,
    initialState,
  );

  return (
    <Paper p="md">
      <Stack gap="xs">
        {state.registeredId !== undefined && (
          <StatusText>
            登録しました。詳細に反映されるまで時間がかかっています。{" "}
            <TextLink href={`/preset-decks/${state.registeredId}`}>
              詳細へ
            </TextLink>
          </StatusText>
        )}
        {state.error && <ErrorText>{state.error}</ErrorText>}
        {/* 送信の後、React は入力欄を defaultValue に戻すため、誤りのときに入力した値が残るよう state の値を渡す */}
        <form action={formAction}>
          <Stack gap="xs">
            <Group align="flex-start">
              <TextInput
                label="名前"
                name="name"
                required
                defaultValue={state.value}
                error={state.nameError}
                errorProps={{ id: "name-error", role: "alert" }}
              />
              <Button type="submit" loading={isPending} mt={28}>
                登録する
              </Button>
            </Group>
          </Stack>
        </form>
      </Stack>
    </Paper>
  );
}
