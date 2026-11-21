"use client";

import {
  Button,
  List,
  ListItem,
  SimpleGrid,
  Stack,
  TextInput,
} from "@mantine/core";
import { useActionState } from "react";
import { RULE_LABELS, type RuleField, ruleStep } from "../../messages";
import { ErrorText, StatusText } from "../../ui";
import type { ChangeRulesState, Rules } from "./rules-form";

const initialState: ChangeRulesState = {};

export function RulesEditor({
  action,
  id,
  revision,
  rules,
}: {
  action: (
    previous: ChangeRulesState,
    form: FormData,
  ) => Promise<ChangeRulesState>;
  id: string;
  revision: number;
  rules: Rules;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  const kept = state.revision === revision ? state : {};

  return (
    <Stack gap="sm">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {kept.ruleErrors && (
        <List role="alert" c="var(--danger)" fw={700}>
          {kept.ruleErrors.map((message) => (
            <ListItem key={message}>{message}</ListItem>
          ))}
        </List>
      )}
      {/* 版が変わったら入力欄を作り直し、最新の値を入れる（defaultValue は作った後に変えても入力欄に反映されない） */}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          <SimpleGrid cols={{ base: 1, xs: 2, sm: 3 }}>
            {(Object.keys(RULE_LABELS) as RuleField[]).map((field) => (
              <TextInput
                key={field}
                label={RULE_LABELS[field]}
                type="number"
                name={field}
                step={ruleStep(field)}
                required
                defaultValue={kept.values?.[field] ?? rules[field]}
              />
            ))}
          </SimpleGrid>
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              ルールを保存する
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}
