import {
  Button,
  Checkbox,
  Fieldset,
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
  CardType,
  GrantDeckCandidateCardsQuery,
  GrantDeckCandidateCardsQueryVariables,
} from "@/graphql/graphql";
import { CARD_TYPE_LABELS, CARD_TYPES, isCardType } from "@/lib/card-type";
import { type CoreResult, callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { all, first } from "@/lib/search-params";
import { STATUS_LABELS } from "@/lib/status";
import { type CardCountRow, CardCountsForm } from "../../card-counts-form";
import { DeleteDeck } from "../../delete-deck";
import { RenameDeckForm } from "../../rename-deck-form";
import { StatusButton } from "../../status-button";
import { ErrorText, PageShell, SectionTitle, TextLink } from "../../ui";
import {
  deleteGrantDeck,
  publishGrantDeck,
  renameGrantDeck,
  retireGrantDeck,
  setGrantDeckCardCounts,
} from "./actions";

const grantDeckQuery = graphql(`
  query GrantDeck($id: UUID!) {
    grantDeck(id: $id) {
      __typename
      ... on GrantDeck {
        id
        name
        cards {
          count
          card {
            __typename
            id
            name
          }
        }
        status
        totalCount
        revision
        registeredAt
        updatedAt
      }
    }
  }
`);

const deckCandidateCardsQuery = graphql(`
  query GrantDeckCandidateCards($filter: CardFilter, $after: String) {
    cards(filter: $filter, after: $after) {
      __typename
      ... on CardConnection {
        edges {
          node {
            __typename
            id
            name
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

// 形の違う ID を core に渡すと GraphQL の誤りになり、想定外として扱われるため、形だけを確かめる
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// カードを探す条件は URL に持つ（再読み込み・共有で同じ画面に戻るため）
function pageURL(
  id: string,
  name: string,
  types: CardType[],
  after?: string,
): string {
  const params = new URLSearchParams();
  if (name !== "") {
    params.set("name", name);
  }
  for (const type of types) {
    params.append("type", type);
  }
  if (after !== undefined) {
    params.set("after", after);
  }
  const query = params.toString();
  return query === "" ? `/grant-decks/${id}` : `/grant-decks/${id}?${query}`;
}

function NotFound() {
  return (
    <PageShell
      title="配布デッキ"
      links={<TextLink href="/grant-decks">配布デッキの一覧へ</TextLink>}
    >
      <ErrorText>この配布デッキは見つかりません</ErrorText>
    </PageShell>
  );
}

export default async function GrantDeckPage({
  params,
  searchParams,
}: PageProps<"/grant-decks/[id]">) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return <NotFound />;
  }
  const search = await searchParams;
  const name = first(search.name) ?? "";
  // 形だけを確かめる（知らない値を core に渡すと GraphQL の誤りになり、想定外として扱われるため）
  const types = all(search.type).filter(isCardType);
  const after = first(search.after);

  const variables: GrantDeckCandidateCardsQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      // 1 つも選ばなければすべての種類（core は空のリストを入力の誤りにするため送らない）
      ...(types.length > 0 && { types }),
      // 準備中・使用不可のカードは入れられない（core が誤りにする）ため、選べるのは公開中だけ
      statuses: ["PUBLISHED"],
    },
    after,
  };
  const [deckResult, candidates] = await Promise.all([
    callCore(grantDeckQuery, { id }),
    callCore(deckCandidateCardsQuery, variables),
  ]);

  if (!deckResult.ok) {
    return (
      <PageShell title="配布デッキ">
        <ErrorText>
          core に接続できません。時間をおいて再読み込みしてください。{" "}
          <TextLink href={pageURL(id, name, types, after)}>再読み込み</TextLink>
        </ErrorText>
      </PageShell>
    );
  }
  const deck = deckResult.data.grantDeck;
  switch (deck.__typename) {
    case "ForbiddenError":
      return (
        <PageShell title="配布デッキ">
          <ErrorText>この操作をする権限がありません</ErrorText>
        </PageShell>
      );
    case "GrantDeckNotFoundError":
      return <NotFound />;
    case "GrantDeck":
      break;
  }

  const counts = new Map(deck.cards.map(({ card, count }) => [card.id, count]));
  const deckRows: CardCountRow[] = deck.cards.map(({ card, count }) => ({
    cardId: card.id,
    name: card.name,
    typeLabel: CARD_TYPE_LABELS[card.__typename],
    count,
  }));

  return (
    <PageShell
      title={deck.name}
      links={<TextLink href="/grant-decks">配布デッキの一覧へ</TextLink>}
    >
      <dl className="ds-dl">
        <dt>状態</dt>
        <dd>{STATUS_LABELS[deck.status]}</dd>
        <dt>合計の枚数</dt>
        <dd>{deck.totalCount}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(deck.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(deck.updatedAt))}</dd>
      </dl>

      <Stack component="section" gap="xs" aria-labelledby="status-heading">
        <SectionTitle id="status-heading">公開</SectionTitle>
        {deck.status === "PUBLISHED" ? (
          <StatusButton
            action={retireGrantDeck}
            label="使用不可にする"
            tone="danger"
            id={deck.id}
            revision={deck.revision}
          />
        ) : (
          <StatusButton
            action={publishGrantDeck}
            label="公開する"
            id={deck.id}
            revision={deck.revision}
          />
        )}
      </Stack>

      {deck.status === "DRAFT" ? (
        <>
          <Stack component="section" gap="xs" aria-labelledby="rename-heading">
            <SectionTitle id="rename-heading">名前の変更</SectionTitle>
            <RenameDeckForm
              action={renameGrantDeck}
              id={deck.id}
              revision={deck.revision}
              name={deck.name}
            />
          </Stack>

          <Stack
            component="section"
            gap="xs"
            aria-labelledby="deck-cards-heading"
          >
            <SectionTitle id="deck-cards-heading">入れたカード</SectionTitle>
            {deckRows.length === 0 ? (
              <Text>
                カードが入っていません。下の「カードを探す」から入れてください
              </Text>
            ) : (
              <CardCountsForm
                action={setGrantDeckCardCounts}
                id={deck.id}
                revision={deck.revision}
                rows={deckRows}
              />
            )}
          </Stack>

          <Stack
            component="section"
            gap="xs"
            aria-labelledby="candidates-heading"
          >
            <SectionTitle id="candidates-heading">カードを探す</SectionTitle>
            <Paper p="md">
              <Form action={`/grant-decks/${deck.id}`}>
                <Stack gap="xs" align="flex-start">
                  <TextInput label="名前" name="name" defaultValue={name} />
                  <Fieldset legend="種類" variant="unstyled">
                    <Group gap="md">
                      {CARD_TYPES.map((type) => (
                        <Checkbox
                          key={type.value}
                          name="type"
                          value={type.value}
                          label={type.label}
                          defaultChecked={types.includes(type.value)}
                        />
                      ))}
                    </Group>
                  </Fieldset>
                  <Button type="submit" variant="default">
                    絞り込む
                  </Button>
                </Stack>
              </Form>
            </Paper>
            <Candidates
              result={candidates}
              deckId={deck.id}
              revision={deck.revision}
              counts={counts}
              name={name}
              types={types}
            />
          </Stack>

          <Stack component="section" gap="xs" aria-labelledby="delete-heading">
            <SectionTitle id="delete-heading">削除</SectionTitle>
            <DeleteDeck
              action={deleteGrantDeck}
              id={deck.id}
              revision={deck.revision}
              name={deck.name}
            />
          </Stack>
        </>
      ) : (
        <Stack
          component="section"
          gap="xs"
          aria-labelledby="deck-cards-heading"
        >
          <SectionTitle id="deck-cards-heading">入れたカード</SectionTitle>
          <Text>公開中・使用不可の配布デッキは変えられません</Text>
          {deckRows.length === 0 ? (
            <Text>カードが入っていません</Text>
          ) : (
            <TableScrollContainer minWidth={640}>
              <Table>
                <TableThead>
                  <TableTr>
                    <TableTh>カード名</TableTh>
                    <TableTh>種類</TableTh>
                    <TableTh>枚数</TableTh>
                  </TableTr>
                </TableThead>
                <TableTbody>
                  {deckRows.map((row) => (
                    <TableTr key={row.cardId}>
                      <TableTd>
                        <TextLink href={`/cards/${row.cardId}`}>
                          {row.name}
                        </TextLink>
                      </TableTd>
                      <TableTd>{row.typeLabel}</TableTd>
                      <TableTd>{row.count}</TableTd>
                    </TableTr>
                  ))}
                </TableTbody>
              </Table>
            </TableScrollContainer>
          )}
        </Stack>
      )}
    </PageShell>
  );
}

function Candidates({
  result,
  deckId,
  revision,
  counts,
  name,
  types,
}: {
  result: CoreResult<GrantDeckCandidateCardsQuery>;
  deckId: string;
  revision: number;
  counts: Map<string, number>;
  name: string;
  types: CardType[];
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href={pageURL(deckId, name, types)}>再読み込み</TextLink>
      </ErrorText>
    );
  }
  const cards = result.data.cards;
  switch (cards.__typename) {
    case "ForbiddenError":
      return <ErrorText>この操作をする権限がありません</ErrorText>;
    case "ValidationErrors":
      return (
        <ErrorText>
          条件が正しくありません。{" "}
          <TextLink href={`/grant-decks/${deckId}`}>条件を外す</TextLink>
        </ErrorText>
      );
    case "CardConnection":
      return (
        <>
          {cards.edges.length === 0 ? (
            <Text>カードがありません</Text>
          ) : (
            <CardCountsForm
              action={setGrantDeckCardCounts}
              id={deckId}
              revision={revision}
              rows={cards.edges.map(({ node }) => ({
                cardId: node.id,
                name: node.name,
                typeLabel: CARD_TYPE_LABELS[node.__typename],
                count: counts.get(node.id) ?? 0,
              }))}
            />
          )}
          <Group gap="md" mt="xs">
            <TextLink href={pageURL(deckId, name, types)}>
              最初のページへ
            </TextLink>
            {cards.pageInfo.hasNextPage && cards.pageInfo.endCursor && (
              <TextLink
                href={pageURL(deckId, name, types, cards.pageInfo.endCursor)}
              >
                次へ
              </TextLink>
            )}
          </Group>
        </>
      );
  }
}
