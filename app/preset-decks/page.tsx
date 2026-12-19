import {
  Button,
  Group,
  Paper,
  Table,
  TableScrollContainer,
  TableTbody,
  TableTd,
  TableTh,
  TableThead,
  TableTr,
  Text,
  TextInput,
} from "@mantine/core";
import Form from "next/form";
import { graphql } from "@/graphql";
import type {
  PresetDecksQuery,
  PresetDecksQueryVariables,
} from "@/graphql/graphql";
import { type CoreResult, callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import {
  AVAILABILITY_LABELS,
  appendStateFilter,
  isAvailability,
  isPublication,
  PUBLICATION_LABELS,
  type StateFilter,
  stateFilterInput,
} from "@/lib/master-state";
import { all, first } from "@/lib/search-params";
import { MasterStateFilter } from "../master-state-filter";
import { ErrorText, LinkButton, PageShell, TextLink } from "../ui";

const presetDecksQuery = graphql(`
  query PresetDecks($filter: PresetDeckFilter, $after: String) {
    presetDecks(filter: $filter, after: $after) {
      __typename
      ... on PresetDeckConnection {
        edges {
          node {
            id
            name
            availability
            publication
            totalCount
            registeredAt
            updatedAt
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

// 条件は URL に持つ（再読み込み・共有で同じ一覧に戻るため）
function pageURL(name: string, state: StateFilter, after?: string): string {
  const params = new URLSearchParams();
  if (name !== "") {
    params.set("name", name);
  }
  appendStateFilter(params, state);
  if (after !== undefined) {
    params.set("after", after);
  }
  const query = params.toString();
  return query === "" ? "/preset-decks" : `/preset-decks?${query}`;
}

export default async function PresetDecksPage({
  searchParams,
}: PageProps<"/preset-decks">) {
  const params = await searchParams;
  const name = first(params.name) ?? "";
  // 形だけを確かめる（知らない値を core に渡すと GraphQL の誤りになり、想定外として扱われるため）
  const state: StateFilter = {
    availabilities: all(params.availability).filter(isAvailability),
    publications: all(params.publication).filter(isPublication),
  };
  const after = first(params.after);

  const variables: PresetDecksQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      ...stateFilterInput(state),
    },
    after,
  };
  const result = await callCore(presetDecksQuery, variables);

  return (
    <PageShell
      title="プリセットデッキの一覧"
      links={
        <LinkButton href="/preset-decks/new" size="xs">
          プリセットデッキを登録
        </LinkButton>
      }
    >
      <Paper p="md">
        <Form action="/preset-decks">
          <Group align="flex-end">
            <TextInput label="名前" name="name" defaultValue={name} />
            <MasterStateFilter filter={state} />
            <Button type="submit" variant="default">
              絞り込む
            </Button>
          </Group>
        </Form>
      </Paper>
      <PresetDecksResult result={result} name={name} state={state} />
    </PageShell>
  );
}

function PresetDecksResult({
  result,
  name,
  state,
}: {
  result: CoreResult<PresetDecksQuery>;
  name: string;
  state: StateFilter;
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href={pageURL(name, state)}>再読み込み</TextLink>
      </ErrorText>
    );
  }
  const decks = result.data.presetDecks;
  switch (decks.__typename) {
    case "ForbiddenError":
      return <ErrorText>この操作をする権限がありません</ErrorText>;
    case "ValidationErrors":
      return (
        <ErrorText>
          条件が正しくありません。{" "}
          <TextLink href="/preset-decks">最初のページへ</TextLink>
        </ErrorText>
      );
    case "PresetDeckConnection":
      return (
        <>
          {decks.edges.length === 0 ? (
            <Text>プリセットデッキがありません</Text>
          ) : (
            <TableScrollContainer minWidth={640}>
              <Table>
                <TableThead>
                  <TableTr>
                    <TableTh>名前</TableTh>
                    <TableTh>使用可否</TableTh>
                    <TableTh>公開</TableTh>
                    <TableTh>合計の枚数</TableTh>
                    <TableTh>登録日時</TableTh>
                    <TableTh>更新日時</TableTh>
                  </TableTr>
                </TableThead>
                <TableTbody>
                  {decks.edges.map(({ node }) => (
                    <TableTr key={node.id}>
                      <TableTd>
                        <TextLink href={`/preset-decks/${node.id}`}>
                          {node.name}
                        </TextLink>
                      </TableTd>
                      <TableTd>
                        {AVAILABILITY_LABELS[node.availability]}
                      </TableTd>
                      <TableTd>{PUBLICATION_LABELS[node.publication]}</TableTd>
                      <TableTd>{node.totalCount}</TableTd>
                      <TableTd>
                        {dateTimeFormat.format(new Date(node.registeredAt))}
                      </TableTd>
                      <TableTd>
                        {dateTimeFormat.format(new Date(node.updatedAt))}
                      </TableTd>
                    </TableTr>
                  ))}
                </TableTbody>
              </Table>
            </TableScrollContainer>
          )}
          <Group gap="md">
            <TextLink href={pageURL(name, state)}>最初のページへ</TextLink>
            {decks.pageInfo.hasNextPage && decks.pageInfo.endCursor && (
              <TextLink href={pageURL(name, state, decks.pageInfo.endCursor)}>
                次へ
              </TextLink>
            )}
          </Group>
        </>
      );
  }
}
