"use client";

import { Button, Paper, Stack, TextInput } from "@mantine/core";
import { useActionState } from "react";
import { ErrorText, StatusText, TextLink } from "../../ui";
import { type RegisterNpcMindsetState, registerNpcMindset } from "./actions";

const initialState: RegisterNpcMindsetState = { value: "" };

export function RegisterNpcMindsetForm() {
  const [state, formAction, isPending] = useActionState(
    registerNpcMindset,
    initialState,
  );

  return (
    <Stack gap="sm">
      {state.registeredId !== undefined && (
        <StatusText>
          登録しました。詳細に反映されるまで時間がかかっています。{" "}
          <TextLink href={`/npc-mindsets/${state.registeredId}`}>
            詳細へ
          </TextLink>
        </StatusText>
      )}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <Paper p="md">
        {/* 送信の後、React は入力欄を defaultValue に戻すため、誤りのときに入力した値が残るよう state の値を渡す */}
        <form action={formAction}>
          <Stack gap="sm">
            <TextInput
              label="名前"
              name="name"
              required
              defaultValue={state.value}
              error={state.nameError}
              errorProps={{ id: "name-error", role: "alert" }}
            />
            <div>
              <Button type="submit" variant="filled" loading={isPending}>
                登録する
              </Button>
            </div>
          </Stack>
        </form>
      </Paper>
    </Stack>
  );
}
