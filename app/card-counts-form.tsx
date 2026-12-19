"use client";

import {
  ActionIcon,
  Button,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useActionState, useRef } from "react";
import { PUBLICATION_LABELS } from "@/lib/master-state";
import type { SetCardCountsState } from "./deck-form";
import { useCloseOnSaved } from "./edit-dialog";
import { ErrorText, StatusText, TextLink } from "./ui";

export type CardCountRow = {
  cardId: string;
  name: string;
  typeLabel: string;
  // 候補の札に付ける「未公開」の印（デッキを公開する前に、一緒に公開する必要がある）
  unpublished?: boolean;
  count: number;
};

const initialState: SetCardCountsState = {};

// カードの札を何枚か横に並べ（1 行に 1 枚だと場所を取った。2026-11-30 オーナー。studio#111）、札ごとに枚数を変えて、変えた札
// だけをまとめて送る（1 回の保存が core の 1 回の操作になる）
export function CardCountsForm({
  action,
  id,
  revision,
  rows,
  columns = 3,
}: {
  action: (
    previous: SetCardCountsState,
    form: FormData,
  ) => Promise<SetCardCountsState>;
  id: string;
  revision: string;
  rows: CardCountRow[];
  // 1 行に並べる札の数
  columns?: number;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);
  const kept = state.revision === revision ? state : {};

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {/* 版が変わったら入力欄を作り直し、最新の枚数を入れる。作り直さないと、ほかの欄で保存した後に古い枚数が残り、
          画面で見た枚数（shown）だけが新しくなって、変えていない札まで送ってしまう */}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="xs" align="flex-start">
          <SimpleGrid cols={{ base: 1, sm: columns }} spacing="xs" w="100%">
            {rows.map((row) => (
              <CountTile
                key={row.cardId}
                row={row}
                value={kept.counts?.[row.cardId] ?? String(row.count)}
                error={kept.cardErrors?.[row.cardId]}
              />
            ))}
          </SimpleGrid>
          <Button type="submit" loading={isPending}>
            枚数を保存する
          </Button>
        </Stack>
      </form>
    </Stack>
  );
}

// カード 1 枚の札。枚数は −・＋ で 1 枚ずつ変える（手で打つのは手間だった。2026-11-30 オーナー）。打っても変えられる。欄は
// 制御しない（ハイドレーションの前に打った値を戻さないため）ので、ボタンは欄の値を直に 1 つ動かす。0 で外れるので − は 0 で
// 止める（上限は core が判定するので、studio に書き写さない）
function CountTile({
  row,
  value,
  error,
}: {
  row: CardCountRow;
  value: string;
  error?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  const step = (delta: number) => {
    const element = input.current;
    if (!element) return;
    const next = Math.max(0, (Number.parseInt(element.value, 10) || 0) + delta);
    element.value = String(next);
  };
  const errorId = `count-error-${row.cardId}`;
  return (
    <Paper p="xs" data-card={row.cardId}>
      {/* 1 段目に名前（溢れた分は省略。全体は title で読める）、2 段目に種類と枚数 */}
      <Group justify="space-between" wrap="nowrap" gap="xs">
        <Text truncate="end" fz="sm" title={row.name}>
          <TextLink href={`/cards/${row.cardId}`}>{row.name}</TextLink>
        </Text>
        {row.unpublished && (
          <Text fz="xs" c="dimmed" flex="none">
            {PUBLICATION_LABELS.UNPUBLISHED}
          </Text>
        )}
      </Group>
      <Group justify="space-between" wrap="nowrap" gap="xs" mt={4}>
        <Text fz="xs" c="dimmed" truncate="end">
          {row.typeLabel}
        </Text>
        <Group gap={4} wrap="nowrap">
          <input type="hidden" name={`shown.${row.cardId}`} value={row.count} />
          <ActionIcon
            variant="default"
            size="sm"
            aria-label={`${row.name}を 1 枚減らす`}
            onClick={() => step(-1)}
          >
            −
          </ActionIcon>
          <TextInput
            ref={input}
            type="number"
            name={`count.${row.cardId}`}
            aria-label={`${row.name}の枚数`}
            step={1}
            required
            w={52}
            size="xs"
            defaultValue={value}
            error={error}
            errorProps={{ id: errorId, role: "alert" }}
          />
          <ActionIcon
            variant="default"
            size="sm"
            aria-label={`${row.name}を 1 枚増やす`}
            onClick={() => step(1)}
          >
            ＋
          </ActionIcon>
        </Group>
      </Group>
    </Paper>
  );
}
