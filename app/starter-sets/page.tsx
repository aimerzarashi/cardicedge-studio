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
import { Fragment } from "react";
import { graphql } from "@/graphql";
import type {
  StarterSetsQuery,
  StarterSetsQueryVariables,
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

const starterSetsQuery = graphql(`
  query StarterSets($filter: StarterSetFilter, $after: String) {
    starterSets(filter: $filter, after: $after) {
      __typename
      ... on StarterSetConnection {
        edges {
          node {
            id
            name
            availability
            publication
            unlockPresetDecks {
              id
              name
            }
            unlockBoards {
              id
              name
            }
            unlockNpcAvatars {
              id
              name
            }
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
  return query === "" ? "/starter-sets" : `/starter-sets?${query}`;
}

export default async function StarterSetsPage({
  searchParams,
}: PageProps<"/starter-sets">) {
  const params = await searchParams;
  const name = first(params.name) ?? "";
  // 形だけを確かめる（知らない値を core に渡すと GraphQL の誤りになり、想定外として扱われるため）
  const state: StateFilter = {
    availabilities: all(params.availability).filter(isAvailability),
    publications: all(params.publication).filter(isPublication),
  };
  const after = first(params.after);

  const variables: StarterSetsQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      ...stateFilterInput(state),
    },
    after,
  };
  const result = await callCore(starterSetsQuery, variables);

  return (
    <PageShell
      title="スターターセットの一覧"
      links={
        <LinkButton href="/starter-sets/new" size="xs">
          スターターセットを登録
        </LinkButton>
      }
    >
      <Paper p="md">
        <Form action="/starter-sets">
          <Group align="flex-end">
            <TextInput label="名前" name="name" defaultValue={name} />
            <MasterStateFilter filter={state} />
            <Button type="submit" variant="default">
              絞り込む
            </Button>
          </Group>
        </Form>
      </Paper>
      <StarterSetsResult result={result} name={name} state={state} />
    </PageShell>
  );
}

function NameLinks({
  items,
  base,
}: {
  items: { id: string; name: string }[];
  base: string;
}) {
  if (items.length === 0) {
    return "なし";
  }
  return items.map((item, index) => (
    <Fragment key={item.id}>
      {index > 0 && "、"}
      <TextLink href={`${base}/${item.id}`}>{item.name}</TextLink>
    </Fragment>
  ));
}

function StarterSetsResult({
  result,
  name,
  state,
}: {
  result: CoreResult<StarterSetsQuery>;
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
  const sets = result.data.starterSets;
  switch (sets.__typename) {
    case "ForbiddenError":
      return <ErrorText>この操作をする権限がありません</ErrorText>;
    case "ValidationErrors":
      return (
        <ErrorText>
          条件が正しくありません。{" "}
          <TextLink href="/starter-sets">最初のページへ</TextLink>
        </ErrorText>
      );
    case "StarterSetConnection":
      return (
        <>
          {sets.edges.length === 0 ? (
            <Text>スターターセットがありません</Text>
          ) : (
            <TableScrollContainer minWidth={640}>
              <Table>
                <TableThead>
                  <TableTr>
                    <TableTh>名前</TableTh>
                    <TableTh>使用可否</TableTh>
                    <TableTh>公開</TableTh>
                    <TableTh>解放するプリセットデッキ</TableTh>
                    <TableTh>解放するボード</TableTh>
                    <TableTh>解放する NPC</TableTh>
                    <TableTh>登録日時</TableTh>
                    <TableTh>更新日時</TableTh>
                  </TableTr>
                </TableThead>
                <TableTbody>
                  {sets.edges.map(({ node }) => (
                    <TableTr key={node.id}>
                      <TableTd>
                        <TextLink href={`/starter-sets/${node.id}`}>
                          {node.name}
                        </TextLink>
                      </TableTd>
                      <TableTd>
                        {AVAILABILITY_LABELS[node.availability]}
                      </TableTd>
                      <TableTd>{PUBLICATION_LABELS[node.publication]}</TableTd>
                      <TableTd>
                        <NameLinks
                          items={node.unlockPresetDecks}
                          base="/preset-decks"
                        />
                      </TableTd>
                      <TableTd>
                        <NameLinks items={node.unlockBoards} base="/boards" />
                      </TableTd>
                      <TableTd>
                        <NameLinks
                          items={node.unlockNpcAvatars}
                          base="/npc-avatars"
                        />
                      </TableTd>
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
          <Text>
            <TextLink href={pageURL(name, state)}>最初のページへ</TextLink>
            {sets.pageInfo.hasNextPage && sets.pageInfo.endCursor && (
              <>
                {" "}
                <TextLink href={pageURL(name, state, sets.pageInfo.endCursor)}>
                  次へ
                </TextLink>
              </>
            )}
          </Text>
        </>
      );
  }
}
