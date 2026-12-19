"use client";

import {
  Button,
  Checkbox,
  Group,
  Stack,
  Table,
  TableScrollContainer,
  TableTbody,
  TableTd,
  TableTh,
  TableThead,
  TableTr,
  Text,
} from "@mantine/core";
import { useRouter } from "next/navigation";
import { startTransition, useActionState, useEffect, useState } from "react";
import type { PublishCandidatesQuery } from "@/graphql/graphql";
import { MASTER_KINDS } from "@/lib/master-kind";
import { AVAILABILITY_LABELS, PUBLICATION_LABELS } from "@/lib/master-state";
import { useHydrated } from "@/lib/use-hydrated";
import { ErrorText, StatusText, TextLink } from "../ui";
import { type PublishState, publishMasters } from "./actions";
import {
  countSelected,
  isPublishable,
  masterField,
  masterKey,
} from "./selection";

type Candidate = Extract<
  PublishCandidatesQuery["publishCandidates"],
  { __typename: "PublishCandidates" }
>["candidates"][number];

const initialState: PublishState = {};

export function PublishForm({
  candidates,
  filtered,
}: {
  candidates: Candidate[];
  // 種類・名前・公開のどれかで絞り込んでいるか
  filtered: boolean;
}) {
  const router = useRouter();
  const hydrated = useHydrated();
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  // 行を初めて見たときの revision。読み直しで変わった行に「更新あり」を付けるため、後から変えない。
  // 絞り込みを変えて初めて出た行は、そのときに足す
  const [opened, setOpened] = useState<ReadonlyMap<string, string>>(new Map());
  const unseen = candidates.filter(
    (candidate) => !opened.has(masterKey(candidate)),
  );
  if (unseen.length > 0) {
    setOpened(
      new Map([
        ...opened,
        ...unseen.map(
          (candidate) => [masterKey(candidate), candidate.revision] as const,
        ),
      ]),
    );
  }
  const [state, formAction, isPending] = useActionState(
    async (previous: PublishState, form: FormData) => {
      const next = await publishMasters(previous, form);
      // 公開できたものを外しておかないと、後で変えて一覧に戻ったときに、選んだままになる
      setSelected(
        (current) =>
          new Set([...current].filter((key) => !next.published?.includes(key))),
      );
      return next;
    },
    initialState,
  );

  // 別タブの詳細で直して戻ったときに、一覧を読み直す（選択はこの部品が持つので残る）
  useEffect(() => {
    const reread = () => {
      if (document.visibilityState === "visible") {
        router.refresh();
      }
    };
    document.addEventListener("visibilitychange", reread);
    return () => document.removeEventListener("visibilitychange", reread);
  }, [router]);

  const toggle = (key: string, checked: boolean) =>
    setSelected((current) => {
      const next = new Set(current);
      if (checked) {
        next.add(key);
      } else {
        next.delete(key);
      }
      return next;
    });
  const count = countSelected(selected, candidates, filtered);

  return (
    <Stack gap="md">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {count.hidden > 0 && (
        <Text>
          ほかに {count.hidden}{" "}
          件を選んでいます（絞り込みで隠れているものは公開しません）
        </Text>
      )}
      {candidates.length === 0 ? (
        <Text>
          {filtered ? "条件に合うものはありません" : "公開するものはありません"}
        </Text>
      ) : (
        // action で送ると、React が送信の後にフォームをリセットし、公開できずに選んだまま残した行のチェックが外れて見える。
        // チェックはハイドレーションの後にしか付けられないので、その前に送れる必要は無い
        <form
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            startTransition(() => formAction(form));
          }}
        >
          <Stack gap="md">
            <Group gap="md">
              <Button
                type="submit"
                variant="filled"
                loading={isPending}
                disabled={count.visible === 0}
              >
                選んだものを公開する
              </Button>
              <Text>{count.visible} 件を選んでいます</Text>
            </Group>
            <TableScrollContainer minWidth={640}>
              <Table>
                <TableThead>
                  <TableTr>
                    <TableTh>選択</TableTh>
                    <TableTh>種類</TableTh>
                    <TableTh>名前</TableTh>
                    <TableTh>公開</TableTh>
                  </TableTr>
                </TableThead>
                <TableTbody>
                  {candidates.map((candidate) => {
                    const key = masterKey(candidate);
                    const seen = opened.get(key);
                    return (
                      <CandidateRow
                        key={key}
                        candidate={candidate}
                        checked={selected.has(key)}
                        onChange={(checked) => toggle(key, checked)}
                        disabled={!hydrated || isPending}
                        // 公開そのものでも revision が進むため、公開済みの行には付けない
                        updated={
                          isPublishable(candidate) &&
                          seen !== undefined &&
                          seen !== candidate.revision
                        }
                        refusals={state.refusals?.[key] ?? []}
                      />
                    );
                  })}
                </TableTbody>
              </Table>
            </TableScrollContainer>
          </Stack>
        </form>
      )}
    </Stack>
  );
}

function CandidateRow({
  candidate,
  checked,
  onChange,
  disabled,
  updated,
  refusals,
}: {
  candidate: Candidate;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled: boolean;
  updated: boolean;
  refusals: string[];
}) {
  const { label, path } = MASTER_KINDS[candidate.kind];
  return (
    <TableTr>
      <TableTd>
        {isPublishable(candidate) && (
          <Checkbox
            name="master"
            value={masterField(candidate)}
            aria-label={`${label}「${candidate.name}」を選ぶ`}
            checked={checked}
            onChange={(event) => onChange(event.currentTarget.checked)}
            disabled={disabled}
          />
        )}
      </TableTd>
      <TableTd>{label}</TableTd>
      <TableTd>
        <Group gap="xs">
          {/* 選択を失わずに中身を確かめ・直せるように、別のタブで開く */}
          <TextLink
            href={`${path}/${candidate.id}`}
            target="_blank"
            aria-label={`${candidate.name}（別のタブで開く）`}
          >
            {candidate.name} ↗
          </TextLink>
          {candidate.availability === "UNAVAILABLE" && (
            <Text span size="sm" c="dimmed">
              {AVAILABILITY_LABELS.UNAVAILABLE}
            </Text>
          )}
          {updated && (
            <Text span size="sm" fw={700}>
              更新あり
            </Text>
          )}
        </Group>
        {refusals.map((message) => (
          <Text key={message} size="sm" c="var(--danger)">
            {message}
          </Text>
        ))}
      </TableTd>
      <TableTd>{PUBLICATION_LABELS[candidate.publication]}</TableTd>
    </TableTr>
  );
}
