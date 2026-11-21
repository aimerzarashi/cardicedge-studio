"use client";

import { Button, Paper, Stack, TextInput } from "@mantine/core";
import { useActionState } from "react";
import { ErrorText, StatusText, TextLink } from "../../ui";
import { type RegisterCreatureState, registerCreature } from "./actions";

const initialState: RegisterCreatureState = { value: "" };

export function RegisterCreatureForm() {
  const [state, formAction, isPending] = useActionState(
    registerCreature,
    initialState,
  );

  return (
    <Stack gap="md">
      {state.registeredName !== undefined && (
        <StatusText>
          「{state.registeredName}
          」を登録しました。一覧に出るまで少し時間がかかることがあります。{" "}
          <TextLink href="/cards">カードの一覧へ</TextLink>
        </StatusText>
      )}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <Paper p="md">
        {/* 送信の後、React は入力欄を defaultValue に戻すため、誤りのときに入力した値が残るよう state の値を渡す */}
        <form action={formAction}>
          <Stack gap="sm">
            <TextInput
              label="カード名"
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
