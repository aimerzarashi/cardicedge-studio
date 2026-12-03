import {
  Button,
  Group,
  Paper,
  Stack,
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
  NpcDeckCopySourcePresetDecksQuery,
  NpcDeckCopySourcePresetDecksQueryVariables,
} from "@/graphql/graphql";
import { type CoreResult, callCore } from "@/lib/core";
import { first } from "@/lib/search-params";
import { CopyPresetDeckForm } from "../../copy-preset-deck-form";
import { ErrorText, PageShell, SectionTitle, TextLink } from "../../ui";
import { registerNpcDeckFromPresetDeck } from "./actions";
import { RegisterNpcDeckForm } from "./register-npc-deck-form";

const copySourcePresetDecksQuery = graphql(`
  query NpcDeckCopySourcePresetDecks($filter: PresetDeckFilter, $after: String) {
    presetDecks(filter: $filter, after: $after) {
      __typename
      ... on PresetDeckConnection {
        edges {
          node {
            id
            name
            totalCount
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

// コピー元を探す条件は URL に持つ（再読み込み・共有で同じ画面に戻るため）
function pageURL(name: string, after?: string): string {
  const params = new URLSearchParams();
  if (name !== "") {
    params.set("name", name);
  }
  if (after !== undefined) {
    params.set("after", after);
  }
  const query = params.toString();
  return query === "" ? "/npc-decks/new" : `/npc-decks/new?${query}`;
}

export default async function NewNpcDeckPage({
  searchParams,
}: PageProps<"/npc-decks/new">) {
  const params = await searchParams;
  const name = first(params.name) ?? "";
  const after = first(params.after);

  const variables: NpcDeckCopySourcePresetDecksQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
    },
    after,
  };
  const result = await callCore(copySourcePresetDecksQuery, variables);

  return (
    <PageShell
      title="NPC のデッキを登録"
      links={<TextLink href="/npc-decks">NPC のデッキの一覧へ</TextLink>}
    >
      <Stack component="section" gap="xs" aria-labelledby="empty-heading">
        <SectionTitle id="empty-heading">空から作る</SectionTitle>
        <Text>
          名前を決めて登録し、カードは登録した後の詳細の画面で入れます。
        </Text>
        <RegisterNpcDeckForm />
      </Stack>
      <Stack component="section" gap="xs" aria-labelledby="copy-heading">
        <SectionTitle id="copy-heading">
          プリセットデッキからコピーして作る
        </SectionTitle>
        <Text>
          カード・枚数をコピーし、名前を決めて作ります。コピーした後に元を直しても変わりません。
        </Text>
        <Paper p="md">
          <Form action="/npc-decks/new">
            <Group align="flex-end">
              <TextInput label="名前" name="name" defaultValue={name} />
              <Button type="submit" variant="default">
                絞り込む
              </Button>
            </Group>
          </Form>
        </Paper>
        <PresetDecks result={result} name={name} />
      </Stack>
    </PageShell>
  );
}

function PresetDecks({
  result,
  name,
}: {
  result: CoreResult<NpcDeckCopySourcePresetDecksQuery>;
  name: string;
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href={pageURL(name)}>再読み込み</TextLink>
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
          <TextLink href="/npc-decks/new">条件を外す</TextLink>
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
                    <TableTh>合計の枚数</TableTh>
                    <TableTh>操作</TableTh>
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
                      <TableTd>{node.totalCount}</TableTd>
                      <TableTd>
                        <CopyPresetDeckForm
                          action={registerNpcDeckFromPresetDeck}
                          basePath="/npc-decks"
                          presetDeckId={node.id}
                          name={node.name}
                        />
                      </TableTd>
                    </TableTr>
                  ))}
                </TableTbody>
              </Table>
            </TableScrollContainer>
          )}
          <Group gap="md">
            <TextLink href={pageURL(name)}>最初のページへ</TextLink>
            {decks.pageInfo.hasNextPage && decks.pageInfo.endCursor && (
              <TextLink href={pageURL(name, decks.pageInfo.endCursor)}>
                次へ
              </TextLink>
            )}
          </Group>
        </>
      );
  }
}
