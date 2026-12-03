import {
  Button,
  Checkbox,
  Fieldset,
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
  CardStatus,
  NpcAvatarsQuery,
  NpcAvatarsQueryVariables,
} from "@/graphql/graphql";
import { type CoreResult, callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { all, first } from "@/lib/search-params";
import { isStatus, STATUS_LABELS, STATUSES } from "@/lib/status";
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
            status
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
function pageURL(name: string, statuses: CardStatus[], after?: string): string {
  const params = new URLSearchParams();
  if (name !== "") {
    params.set("name", name);
  }
  for (const status of statuses) {
    params.append("status", status);
  }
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
  const statuses = all(params.status).filter(isStatus);
  const after = first(params.after);

  const variables: NpcAvatarsQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      // 1 つも選ばなければすべての状態（core は空のリストを入力の誤りにするため送らない）
      ...(statuses.length > 0 && { statuses }),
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
            <Fieldset legend="状態" variant="unstyled">
              <Group gap="md">
                {STATUSES.map((status) => (
                  <Checkbox
                    key={status.value}
                    name="status"
                    value={status.value}
                    label={status.label}
                    defaultChecked={statuses.includes(status.value)}
                  />
                ))}
              </Group>
            </Fieldset>
            <Button type="submit" variant="default">
              絞り込む
            </Button>
          </Group>
        </Form>
      </Paper>
      <NpcAvatarsResult result={result} name={name} statuses={statuses} />
    </PageShell>
  );
}

function NpcAvatarsResult({
  result,
  name,
  statuses,
}: {
  result: CoreResult<NpcAvatarsQuery>;
  name: string;
  statuses: CardStatus[];
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href={pageURL(name, statuses)}>再読み込み</TextLink>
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
                    <TableTh>状態</TableTh>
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
                      <TableTd>{STATUS_LABELS[node.status]}</TableTd>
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
            <TextLink href={pageURL(name, statuses)}>最初のページへ</TextLink>
            {avatars.pageInfo.hasNextPage && avatars.pageInfo.endCursor && (
              <>
                {" "}
                <TextLink
                  href={pageURL(name, statuses, avatars.pageInfo.endCursor)}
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
