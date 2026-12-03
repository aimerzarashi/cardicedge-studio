"use client";

import { Button, SimpleGrid, Stack, TextInput } from "@mantine/core";
import { useActionState } from "react";
import { useCloseOnSaved } from "../edit-dialog";
import { ErrorText, StatusText } from "../ui";
import type { SetWeightsState } from "./weights-parse";

const initialState: SetWeightsState = {};

export type WeightRow = {
  key: string;
  label: string;
  // 行の説明（無ければ出さない）
  description?: string;
  weight: number;
};

export function WeightsForm({
  action,
  id,
  revision,
  idPrefix,
  rows,
  submitLabel,
}: {
  action: (
    previous: SetWeightsState,
    form: FormData,
  ) => Promise<SetWeightsState>;
  id: string;
  revision: number;
  // 入力欄の id の頭（同じ画面に重みのフォームが 2 つあるため、行の key だけでは重なる）
  idPrefix: string;
  rows: WeightRow[];
  submitLabel: string;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);
  const kept = state.revision === revision ? state : {};

  return (
    <Stack gap="sm">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {/* 版が変わったら入力欄を作り直し、最新の重みを入れる（defaultValue は作った後に変えても入力欄に反映されない） */}
      <form key={revision} action={formAction}>
        <Stack gap="sm" align="flex-end">
          <input type="hidden" name="id" value={id} />
          <input type="hidden" name="revision" value={revision} />
          {/* 詳細の表示（WeightGrid）と同じ 4 列・同じ順に並べ、ラベルの下に欄を置く（縦と横の線をそろえ、縦のスクロールを
              出さない。2026-11-30 オーナー。studio#111） */}
          <SimpleGrid
            cols={{ base: 2, sm: 4 }}
            w="100%"
            style={{ alignItems: "end" }}
          >
            {rows.map((row) => {
              const inputId = `${idPrefix}-${row.key}`;
              const error = kept.rowErrors?.[row.key];
              return (
                <TextInput
                  key={row.key}
                  id={inputId}
                  label={row.label}
                  name={`weight.${row.key}`}
                  type="number"
                  required
                  defaultValue={kept.values?.[row.key] ?? row.weight}
                  // 説明と誤りは Mantine に渡して欄の下に出す。Mantine は渡した aria-invalid・aria-describedby を
                  // 自分の値で上書きするため、別に出して id で結ぶ形にはできない
                  description={row.description}
                  descriptionProps={{ id: `${inputId}-description` }}
                  error={error}
                  errorProps={{ id: `${inputId}-error`, role: "alert" }}
                />
              );
            })}
          </SimpleGrid>
          <Button
            type="submit"
            variant="filled"
            loading={isPending}
            disabled={isPending}
          >
            {submitLabel}
          </Button>
        </Stack>
      </form>
    </Stack>
  );
}
