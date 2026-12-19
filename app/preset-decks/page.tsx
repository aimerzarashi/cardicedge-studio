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
  PresetDecksQuery,
  PresetDecksQueryVariables,
} from "@/graphql/graphql";
import { type CoreResult, callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { all, first } from "@/lib/search-params";
import { isStatus, STATUS_LABELS, STATUSES } from "@/lib/status";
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
            status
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
  return query === "" ? "/preset-decks" : `/preset-decks?${query}`;
}

export default async function PresetDecksPage({
  searchParams,
}: PageProps<"/preset-decks">) {
  const params = await searchParams;
  const name = first(params.name) ?? "";
  // 形だけを確かめる（知らない値を core に渡すと GraphQL の誤りになり、想定外として扱われるため）
  const statuses = all(params.status).filter(isStatus);
  const after = first(params.after);

  const variables: PresetDecksQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      // 1 つも選ばなければすべての状態（core は空のリストを入力の誤りにするため送らない）
      ...(statuses.length > 0 && { statuses }),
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
      <PresetDecksResult result={result} name={name} statuses={statuses} />
    </PageShell>
  );
}

function PresetDecksResult({
  result,
  name,
  statuses,
}: {
  result: CoreResult<PresetDecksQuery>;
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
                    <TableTh>状態</TableTh>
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
                      <TableTd>{STATUS_LABELS[node.status]}</TableTd>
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
            <TextLink href={pageURL(name, statuses)}>最初のページへ</TextLink>
            {decks.pageInfo.hasNextPage && decks.pageInfo.endCursor && (
              <TextLink
                href={pageURL(name, statuses, decks.pageInfo.endCursor)}
              >
                次へ
              </TextLink>
            )}
          </Group>
        </>
      );
  }
}
