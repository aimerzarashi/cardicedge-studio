"use client";

import { Button, Group, Paper, Stack, TextInput } from "@mantine/core";
import { useActionState } from "react";
import type { RenameDeckState } from "./deck-form";
import { useCloseOnSaved } from "./edit-dialog";
import { ErrorText, StatusText } from "./ui";

const initialState: RenameDeckState = {};

export function RenameDeckForm({
  action,
  id,
  revision,
  name,
}: {
  action: (
    previous: RenameDeckState,
    form: FormData,
  ) => Promise<RenameDeckState>;
  id: string;
  revision: number;
  name: string;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);
  const kept = state.revision === revision ? state : {};

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {/* 版が変わったら入力欄を作り直し、最新の名前を入れる（defaultValue は作った後に変えても入力欄に反映されない） */}
      <Paper p="md">
        <form key={revision} action={formAction}>
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="revision" value={revision} />
          <Stack gap="xs">
            <Group align="flex-start">
              <TextInput
                label="名前"
                name="name"
                required
                defaultValue={kept.value ?? name}
                error={kept.nameError}
                errorProps={{ id: "name-error", role: "alert" }}
              />
              <Button type="submit" loading={isPending} mt={28}>
                名前を変える
              </Button>
            </Group>
          </Stack>
        </form>
      </Paper>
    </Stack>
  );
}
