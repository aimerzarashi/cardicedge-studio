import {
  Button,
  Checkbox,
  Fieldset,
  Group,
  Paper,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import Form from "next/form";
import type {
  MasterKind,
  PublishCandidatesQuery,
  PublishCandidatesQueryVariables,
} from "@/graphql/graphql";
import { type CoreResult, callCore } from "@/lib/core";
import { isMasterKind, MASTER_KINDS } from "@/lib/master-kind";
import { isPublication } from "@/lib/master-state";
import { all, first } from "@/lib/search-params";
import { PublicationFilter } from "../master-state-filter";
import { ErrorText, PageShell, TextLink } from "../ui";
import { publishCandidatesQuery } from "./operations";
import { PublishForm } from "./publish-form";

// 公開の操作はこの画面だけに置く。公開には順番があり（デッキの前に中のカード）、リソースごとの画面では渡り歩くことになるため
// （2026-12-19 オーナー。studio#119）
export default async function PublishPage({
  searchParams,
}: PageProps<"/publish">) {
  const params = await searchParams;
  const name = first(params.name) ?? "";
  // 形だけを確かめる（知らない値を core に渡すと GraphQL の誤りになり、想定外として扱われるため）
  const kinds = all(params.kind).filter(isMasterKind);
  const publications = all(params.publication).filter(isPublication);
  const variables: PublishCandidatesQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      ...(kinds.length > 0 && { kinds }),
      ...(publications.length > 0 && { publications }),
    },
  };
  const result = await callCore(publishCandidatesQuery, variables);

  return (
    <PageShell title="公開">
      <Text>
        選んだものを、使われる側から順に公開します。「公開」で絞り込まなければ、未公開と変更ありのものだけを並べます
      </Text>
      <Paper p="md">
        <Form action="/publish">
          <Stack gap="sm">
            <TextInput label="名前" name="name" defaultValue={name} />
            <Fieldset legend="種類" variant="unstyled">
              <Group gap="md">
                {(
                  Object.entries(MASTER_KINDS) as [
                    MasterKind,
                    { label: string },
                  ][]
                ).map(([kind, { label }]) => (
                  <Checkbox
                    key={kind}
                    name="kind"
                    value={kind}
                    label={label}
                    defaultChecked={kinds.includes(kind)}
                  />
                ))}
              </Group>
            </Fieldset>
            <PublicationFilter publications={publications} />
            <div>
              <Button type="submit" variant="default">
                絞り込む
              </Button>
            </div>
          </Stack>
        </Form>
      </Paper>
      <PublishResult
        result={result}
        filtered={name !== "" || kinds.length > 0 || publications.length > 0}
      />
    </PageShell>
  );
}

function PublishResult({
  result,
  filtered,
}: {
  result: CoreResult<PublishCandidatesQuery>;
  filtered: boolean;
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href="/publish">再読み込み</TextLink>
      </ErrorText>
    );
  }
  const candidates = result.data.publishCandidates;
  switch (candidates.__typename) {
    case "ForbiddenError":
      return <ErrorText>この操作をする権限がありません</ErrorText>;
    case "ValidationErrors":
      return (
        <ErrorText>
          条件が正しくありません。{" "}
          <TextLink href="/publish">絞り込みを外す</TextLink>
        </ErrorText>
      );
    case "PublishCandidates":
      return (
        <PublishForm candidates={candidates.candidates} filtered={filtered} />
      );
  }
}
