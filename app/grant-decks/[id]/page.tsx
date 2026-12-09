import {
  Button,
  Checkbox,
  Fieldset,
  Grid,
  GridCol,
  Group,
  ScrollAreaAutosize,
  Stack,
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
import { inlineDl } from "@/lib/inline-dl";
import { all, first } from "@/lib/search-params";
import { STATUS_LABELS } from "@/lib/status";
import { type CardCountRow, CardCountsForm } from "../../card-counts-form";
import { DeckCardsView } from "../../deck-cards-view";
import { DeleteDeck } from "../../delete-deck";
import { EditDialog, UrlEditDialog } from "../../edit-dialog";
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
  query GrantDeckCandidateCards($filter: CardFilter, $first: Int, $after: String) {
    cards(filter: $filter, first: $first, after: $after) {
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
  // 探す欄とページはダイアログ（?edit=cards）の中にあるので、開いたままにする
  const params = new URLSearchParams({ edit: "cards" });
  if (name !== "") {
    params.set("name", name);
  }
  for (const type of types) {
    params.append("type", type);
  }
  if (after !== undefined) {
    params.set("after", after);
  }
  return `/grant-decks/${id}?${params.toString()}`;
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
  // 入れたカードのダイアログが開いているか（探す欄とページを URL に持つため、開いていることも URL に持つ）
  const editing = first(search.edit) === "cards";

  const variables: GrantDeckCandidateCardsQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      // 1 つも選ばなければすべての種類（core は空のリストを入力の誤りにするため送らない）
      ...(types.length > 0 && { types }),
      // 準備中・使用不可のカードは入れられない（core が誤りにする）ため、選べるのは公開中だけ
      statuses: ["PUBLISHED"],
    },
    // 1 ページは 3 列 × 4 段（ダイアログを縦にスクロールさせない。見せ方の都合の値。2026-11-30 オーナー。studio#111）
    first: 12,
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

  const isDraft = deck.status === "DRAFT";
  // 最初は今の設定だけを見せ、名前・入れたカードは準備中だけ「〜を編集する」から開くダイアログで変える（2026-11-30 オーナー。
  // game#130 の形を広げた。studio#111）。公開・使用不可・削除は状態の行に置く
  return (
    <PageShell
      title={deck.name}
      titleAside={
        isDraft && (
          <EditDialog label="名前を編集する" title="名前">
            <RenameDeckForm
              action={renameGrantDeck}
              id={deck.id}
              revision={deck.revision}
              name={deck.name}
            />
          </EditDialog>
        )
      }
      links={<TextLink href="/grant-decks">配布デッキの一覧へ</TextLink>}
    >
      <dl className="ds-dl" style={inlineDl(4, { noWrap: true })}>
        <dt>状態</dt>
        <dd>{STATUS_LABELS[deck.status]}</dd>
        <dt>合計の枚数</dt>
        <dd>{deck.totalCount}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(deck.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(deck.updatedAt))}</dd>
      </dl>

      <Group gap="md" align="flex-start" role="group" aria-label="状態の操作">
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
        {isDraft && (
          <DeleteDeck
            action={deleteGrantDeck}
            id={deck.id}
            revision={deck.revision}
            name={deck.name}
          />
        )}
      </Group>
      {!isDraft && <Text>公開中・使用不可の配布デッキは変えられません</Text>}

      <Stack component="section" gap="xs" aria-labelledby="deck-cards-heading">
        <Group gap="md">
          <SectionTitle id="deck-cards-heading">入れたカード</SectionTitle>
          {isDraft && (
            <UrlEditDialog
              name="cards"
              label="入れたカードを編集する"
              title="入れたカード"
              opened={editing}
            >
              {/* 左に入れたカード、右にカードを探す欄を並べる。どちらも枚数を変えて保存する（保存はそれぞれ） */}
              <Grid gap="xl" align="flex-start">
                <GridCol span={{ base: 12, md: 5 }}>
                  <Stack component="section" gap="xs" aria-label="デッキの中身">
                    <Text fw={700}>入れたカード（{deck.totalCount} 枚）</Text>
                    {/* 種類の多いデッキでもダイアログ全体を縦にスクロールさせず、この欄の中だけをスクロールさせる */}
                    <ScrollAreaAutosize mah="calc(100dvh - 260px)" type="auto">
                      {deckRows.length === 0 ? (
                        <Text>
                          カードが入っていません。右の「カードを探す」から入れてください
                        </Text>
                      ) : (
                        <CardCountsForm
                          action={setGrantDeckCardCounts}
                          id={deck.id}
                          revision={deck.revision}
                          rows={deckRows}
                          columns={2}
                        />
                      )}
                    </ScrollAreaAutosize>
                  </Stack>
                </GridCol>
                <GridCol span={{ base: 12, md: 7 }}>
                  <Stack
                    component="section"
                    gap="xs"
                    aria-labelledby="candidates-heading"
                  >
                    <Text id="candidates-heading" fw={700}>
                      カードを探す
                    </Text>
                    <Form action={`/grant-decks/${deck.id}`}>
                      <input type="hidden" name="edit" value="cards" />
                      {/* 名前・種類・絞り込むを 1 行に並べ、札の場所を空ける */}
                      <Group gap="md" align="flex-end" wrap="nowrap">
                        <TextInput
                          label="名前"
                          name="name"
                          defaultValue={name}
                          w={200}
                        />
                        <Fieldset legend="種類" variant="unstyled">
                          <Group gap="sm" wrap="nowrap">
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
                      </Group>
                    </Form>
                    <Candidates
                      result={candidates}
                      deckId={deck.id}
                      revision={deck.revision}
                      counts={counts}
                      name={name}
                      types={types}
                    />
                  </Stack>
                </GridCol>
              </Grid>
            </UrlEditDialog>
          )}
        </Group>
        <DeckCardsView
          rows={deckRows}
          empty={
            isDraft
              ? "カードが入っていません。「入れたカードを編集する」から入れてください"
              : "カードが入っていません"
          }
        />
      </Stack>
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
  revision: string;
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
              columns={3}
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
