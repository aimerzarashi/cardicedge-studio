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
import { graphql } from "@/graphql";
import type {
  CardStatus,
  NpcMindsetsQuery,
  NpcMindsetsQueryVariables,
} from "@/graphql/graphql";
import { type CoreResult, callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { all, first } from "@/lib/search-params";
import { isStatus, STATUS_LABELS, STATUSES } from "@/lib/status";
import { ErrorText, LinkButton, PageShell, TextLink } from "../ui";

const npcMindsetsQuery = graphql(`
  query NpcMindsets($filter: NpcMindsetFilter, $after: String) {
    npcMindsets(filter: $filter, after: $after) {
      __typename
      ... on NpcMindsetConnection {
        edges {
          node {
            id
            name
            status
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
  return query === "" ? "/npc-mindsets" : `/npc-mindsets?${query}`;
}

export default async function NpcMindsetsPage({
  searchParams,
}: PageProps<"/npc-mindsets">) {
  const params = await searchParams;
  const name = first(params.name) ?? "";
  // 形だけを確かめる（知らない値を core に渡すと GraphQL の誤りになり、想定外として扱われるため）
  const statuses = all(params.status).filter(isStatus);
  const after = first(params.after);

  const variables: NpcMindsetsQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      // 1 つも選ばなければすべての状態（core は空のリストを入力の誤りにするため送らない）
      ...(statuses.length > 0 && { statuses }),
    },
    after,
  };
  const result = await callCore(npcMindsetsQuery, variables);

  return (
    <PageShell
      title="NPC の思考パターンの一覧"
      links={
        <LinkButton href="/npc-mindsets/new" size="xs">
          NPC の思考パターンを登録
        </LinkButton>
      }
    >
      <Paper p="md">
        <Form action="/npc-mindsets">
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
      <NpcMindsetsResult result={result} name={name} statuses={statuses} />
    </PageShell>
  );
}

function NpcMindsetsResult({
  result,
  name,
  statuses,
}: {
  result: CoreResult<NpcMindsetsQuery>;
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
  const mindsets = result.data.npcMindsets;
  switch (mindsets.__typename) {
    case "ForbiddenError":
      return <ErrorText>この操作をする権限がありません</ErrorText>;
    case "ValidationErrors":
      return (
        <ErrorText>
          条件が正しくありません。{" "}
          <TextLink href="/npc-mindsets">最初のページへ</TextLink>
        </ErrorText>
      );
    case "NpcMindsetConnection":
      return (
        <>
          {mindsets.edges.length === 0 ? (
            <Text>NPC の思考パターンがありません</Text>
          ) : (
            <TableScrollContainer minWidth={640}>
              <Table>
                <TableThead>
                  <TableTr>
                    <TableTh>名前</TableTh>
                    <TableTh>状態</TableTh>
                    <TableTh>登録日時</TableTh>
                    <TableTh>更新日時</TableTh>
                  </TableTr>
                </TableThead>
                <TableTbody>
                  {mindsets.edges.map(({ node }) => (
                    <TableTr key={node.id}>
                      <TableTd>
                        <TextLink href={`/npc-mindsets/${node.id}`}>
                          {node.name}
                        </TextLink>
                      </TableTd>
                      <TableTd>{STATUS_LABELS[node.status]}</TableTd>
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
            {mindsets.pageInfo.hasNextPage && mindsets.pageInfo.endCursor && (
              <>
                {" "}
                <TextLink
                  href={pageURL(name, statuses, mindsets.pageInfo.endCursor)}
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
