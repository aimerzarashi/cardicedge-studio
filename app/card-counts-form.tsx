"use client";

import {
  Button,
  Stack,
  Table,
  TableScrollContainer,
  TableTbody,
  TableTd,
  TableTh,
  TableThead,
  TableTr,
  TextInput,
} from "@mantine/core";
import { useActionState } from "react";
import type { SetCardCountsState } from "./deck-form";
import { ErrorText, StatusText, TextLink } from "./ui";

export type CardCountRow = {
  cardId: string;
  name: string;
  typeLabel: string;
  count: number;
};

const initialState: SetCardCountsState = {};

// 表の各行で枚数を変え、変えた行だけをまとめて送る（1 回の保存が core の 1 回の操作になる）
export function CardCountsForm({
  action,
  id,
  revision,
  rows,
}: {
  action: (
    previous: SetCardCountsState,
    form: FormData,
  ) => Promise<SetCardCountsState>;
  id: string;
  revision: number;
  rows: CardCountRow[];
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  const kept = state.revision === revision ? state : {};

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {/* 版が変わったら入力欄を作り直し、最新の枚数を入れる。作り直さないと、ほかの表で保存した後に古い枚数が残り、
          画面で見た枚数（shown）だけが新しくなって、変えていない行まで送ってしまう */}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="xs" align="flex-start">
          <TableScrollContainer minWidth={640} w="100%">
            <Table>
              <TableThead>
                <TableTr>
                  <TableTh>カード名</TableTh>
                  <TableTh>種類</TableTh>
                  <TableTh>枚数</TableTh>
                </TableTr>
              </TableThead>
              <TableTbody>
                {rows.map((row) => {
                  const error = kept.cardErrors?.[row.cardId];
                  const errorId = `count-error-${row.cardId}`;
                  return (
                    <TableTr key={row.cardId}>
                      <TableTd>
                        <TextLink href={`/cards/${row.cardId}`}>
                          {row.name}
                        </TextLink>
                      </TableTd>
                      <TableTd>{row.typeLabel}</TableTd>
                      <TableTd>
                        <input
                          type="hidden"
                          name={`shown.${row.cardId}`}
                          value={row.count}
                        />
                        {/* 範囲は core が判定する（studio に書き写さない）ため、min・max は付けない */}
                        <TextInput
                          type="number"
                          name={`count.${row.cardId}`}
                          aria-label={`${row.name}の枚数`}
                          step={1}
                          required
                          defaultValue={kept.counts?.[row.cardId] ?? row.count}
                          error={error}
                          errorProps={{ id: errorId, role: "alert" }}
                        />
                      </TableTd>
                    </TableTr>
                  );
                })}
              </TableTbody>
            </Table>
          </TableScrollContainer>
          <Button type="submit" loading={isPending}>
            枚数を保存する
          </Button>
        </Stack>
      </form>
    </Stack>
  );
}
