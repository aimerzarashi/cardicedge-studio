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
  NpcAvatarsQuery,
  NpcAvatarsQueryVariables,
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

const npcAvatarsQuery = graphql(`
  query NpcAvatars($filter: NpcAvatarFilter, $after: String) {
    npcAvatars(filter: $filter, after: $after) {
      __typename
      ... on NpcAvatarConnection {
        edges {
          node {
            id
            name
            availability
            publication
            decks {
              id
              name
            }
            mindsets {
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
  return query === "" ? "/npc-avatars" : `/npc-avatars?${query}`;
}

export default async function NpcAvatarsPage({
  searchParams,
}: PageProps<"/npc-avatars">) {
  const params = await searchParams;
  const name = first(params.name) ?? "";
  // 形だけを確かめる（知らない値を core に渡すと GraphQL の誤りになり、想定外として扱われるため）
  const state: StateFilter = {
    availabilities: all(params.availability).filter(isAvailability),
    publications: all(params.publication).filter(isPublication),
  };
  const after = first(params.after);

  const variables: NpcAvatarsQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      ...stateFilterInput(state),
    },
    after,
  };
  const result = await callCore(npcAvatarsQuery, variables);

  return (
    <PageShell
      title="NPC のアバターの一覧"
      links={
        <LinkButton href="/npc-avatars/new" size="xs">
          NPC のアバターを登録
        </LinkButton>
      }
    >
      <Paper p="md">
        <Form action="/npc-avatars">
          <Group align="flex-end">
            <TextInput label="名前" name="name" defaultValue={name} />
            <MasterStateFilter filter={state} />
            <Button type="submit" variant="default">
              絞り込む
            </Button>
          </Group>
        </Form>
      </Paper>
      <NpcAvatarsResult result={result} name={name} state={state} />
    </PageShell>
  );
}

function NpcAvatarsResult({
  result,
  name,
  state,
}: {
  result: CoreResult<NpcAvatarsQuery>;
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
  const avatars = result.data.npcAvatars;
  switch (avatars.__typename) {
    case "ForbiddenError":
      return <ErrorText>この操作をする権限がありません</ErrorText>;
    case "ValidationErrors":
      return (
        <ErrorText>
          条件が正しくありません。{" "}
          <TextLink href="/npc-avatars">最初のページへ</TextLink>
        </ErrorText>
      );
    case "NpcAvatarConnection":
      return (
        <>
          {avatars.edges.length === 0 ? (
            <Text>NPC のアバターがありません</Text>
          ) : (
            <TableScrollContainer minWidth={640}>
              <Table>
                <TableThead>
                  <TableTr>
                    <TableTh>名前</TableTh>
                    <TableTh>使用可否</TableTh>
                    <TableTh>公開</TableTh>
                    <TableTh>使うデッキ</TableTh>
                    <TableTh>使う思考パターン</TableTh>
                    <TableTh>登録日時</TableTh>
                    <TableTh>更新日時</TableTh>
                  </TableTr>
                </TableThead>
                <TableTbody>
                  {avatars.edges.map(({ node }) => (
                    <TableTr key={node.id}>
                      <TableTd>
                        <TextLink href={`/npc-avatars/${node.id}`}>
                          {node.name}
                        </TextLink>
                      </TableTd>
                      <TableTd>
                        {AVAILABILITY_LABELS[node.availability]}
                      </TableTd>
                      <TableTd>{PUBLICATION_LABELS[node.publication]}</TableTd>
                      <TableTd>
                        {node.decks.length === 0
                          ? "なし"
                          : node.decks.map((deck, index) => (
                              <Fragment key={deck.id}>
                                {index > 0 && "、"}
                                <TextLink href={`/npc-decks/${deck.id}`}>
                                  {deck.name}
                                </TextLink>
                              </Fragment>
                            ))}
                      </TableTd>
                      <TableTd>
                        {node.mindsets.length === 0
                          ? "なし"
                          : node.mindsets.map((mindset, index) => (
                              <Fragment key={mindset.id}>
                                {index > 0 && "、"}
                                <TextLink href={`/npc-mindsets/${mindset.id}`}>
                                  {mindset.name}
                                </TextLink>
                              </Fragment>
                            ))}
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
            {avatars.pageInfo.hasNextPage && avatars.pageInfo.endCursor && (
              <>
                {" "}
                <TextLink
                  href={pageURL(name, state, avatars.pageInfo.endCursor)}
                >
                  次へ
                </TextLink>
              </>
            )}
          </Text>
        </>
      );
  }
}
