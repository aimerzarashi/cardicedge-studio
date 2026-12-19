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
  PresetDeckCandidateCardsQuery,
  PresetDeckCandidateCardsQueryVariables,
} from "@/graphql/graphql";
import { CARD_TYPE_LABELS, CARD_TYPES, isCardType } from "@/lib/card-type";
import { type CoreResult, callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { inlineDl } from "@/lib/inline-dl";
import { AVAILABILITY_LABELS, PUBLICATION_LABELS } from "@/lib/master-state";
import { all, first } from "@/lib/search-params";
import { AvailabilityButton } from "../../availability-button";
import { type CardCountRow, CardCountsForm } from "../../card-counts-form";
import { DeckCardsView } from "../../deck-cards-view";
import { DeleteDeck } from "../../delete-deck";
import { EditDialog, UrlEditDialog } from "../../edit-dialog";
import { RenameDeckForm } from "../../rename-deck-form";
import { ErrorText, PageShell, SectionTitle, TextLink } from "../../ui";
import {
  changePresetDeckAvailability,
  deletePresetDeck,
  renamePresetDeck,
  setPresetDeckCardCounts,
} from "./actions";

const presetDeckQuery = graphql(`
  query PresetDeck($id: UUID!) {
    presetDeck(id: $id) {
      __typename
      ... on PresetDeck {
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
        availability
        publication
        totalCount
        revision
        registeredAt
        updatedAt
      }
    }
  }
`);

const deckCandidateCardsQuery = graphql(`
  query PresetDeckCandidateCards($filter: CardFilter, $first: Int, $after: String) {
    cards(filter: $filter, first: $first, after: $after) {
      __typename
      ... on CardConnection {
        edges {
          node {
            __typename
            id
            name
            publication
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
  return `/preset-decks/${id}?${params.toString()}`;
}

function NotFound() {
  return (
    <PageShell
      title="プリセットデッキ"
      links={<TextLink href="/preset-decks">プリセットデッキの一覧へ</TextLink>}
    >
      <ErrorText>このプリセットデッキは見つかりません</ErrorText>
    </PageShell>
  );
}

export default async function PresetDeckPage({
  params,
  searchParams,
}: PageProps<"/preset-decks/[id]">) {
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

  const variables: PresetDeckCandidateCardsQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      // 1 つも選ばなければすべての種類（core は空のリストを入力の誤りにするため送らない）
      ...(types.length > 0 && { types }),
      // 新しく入れられるのは使用可のカードだけで（未公開でもよい。core#231）、入れられないカードを候補に出さないため
      availabilities: ["AVAILABLE"],
    },
    // 1 ページは 3 列 × 4 段（ダイアログを縦にスクロールさせない。見せ方の都合の値。2026-11-30 オーナー。studio#111）
    first: 12,
    after,
  };
  const [deckResult, candidates] = await Promise.all([
    callCore(presetDeckQuery, { id }),
    callCore(deckCandidateCardsQuery, variables),
  ]);

  if (!deckResult.ok) {
    return (
      <PageShell title="プリセットデッキ">
        <ErrorText>
          core に接続できません。時間をおいて再読み込みしてください。{" "}
          <TextLink href={pageURL(id, name, types, after)}>再読み込み</TextLink>
        </ErrorText>
      </PageShell>
    );
  }
  const deck = deckResult.data.presetDeck;
  switch (deck.__typename) {
    case "ForbiddenError":
      return (
        <PageShell title="プリセットデッキ">
          <ErrorText>この操作をする権限がありません</ErrorText>
        </PageShell>
      );
    case "PresetDeckNotFoundError":
      return <NotFound />;
    case "PresetDeck":
      break;
  }

  const counts = new Map(deck.cards.map(({ card, count }) => [card.id, count]));
  const deckRows: CardCountRow[] = deck.cards.map(({ card, count }) => ({
    cardId: card.id,
    name: card.name,
    typeLabel: CARD_TYPE_LABELS[card.__typename],
    count,
  }));

  const isUnpublished = deck.publication === "UNPUBLISHED";
  // 最初は今の設定だけを見せ、名前・入れたカードは「〜を編集する」から開くダイアログで変える（2026-11-30 オーナー。
  // game#130 の形を広げた。studio#111）。名前・入れたカードは状態によらず変えられ、削除だけが未公開に限られる（core#223）。
  // 使用可否・削除は状態の行に置く
  return (
    <PageShell
      title={deck.name}
      titleAside={
        <EditDialog label="名前を編集する" title="名前">
          <RenameDeckForm
            action={renamePresetDeck}
            id={deck.id}
            revision={deck.revision}
            name={deck.name}
          />
        </EditDialog>
      }
      links={<TextLink href="/preset-decks">プリセットデッキの一覧へ</TextLink>}
    >
      <dl className="ds-dl" style={inlineDl(5, { noWrap: true })}>
        <dt>使用可否</dt>
        <dd>{AVAILABILITY_LABELS[deck.availability]}</dd>
        <dt>公開</dt>
        <dd>{PUBLICATION_LABELS[deck.publication]}</dd>
        <dt>合計の枚数</dt>
        <dd>{deck.totalCount}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(deck.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(deck.updatedAt))}</dd>
      </dl>

      <Group gap="md" align="flex-start" role="group" aria-label="状態の操作">
        <AvailabilityButton
          action={changePresetDeckAvailability}
          id={deck.id}
          revision={deck.revision}
          availability={deck.availability}
        />
        {isUnpublished && (
          <DeleteDeck
            action={deletePresetDeck}
            id={deck.id}
            revision={deck.revision}
            name={deck.name}
          />
        )}
      </Group>

      <Stack component="section" gap="xs" aria-labelledby="deck-cards-heading">
        <Group gap="md">
          <SectionTitle id="deck-cards-heading">入れたカード</SectionTitle>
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
                        action={setPresetDeckCardCounts}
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
                  <Form action={`/preset-decks/${deck.id}`}>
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
        </Group>
        <DeckCardsView
          rows={deckRows}
          empty={
            "カードが入っていません。「入れたカードを編集する」から入れてください"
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
  result: CoreResult<PresetDeckCandidateCardsQuery>;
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
          <TextLink href={`/preset-decks/${deckId}`}>条件を外す</TextLink>
        </ErrorText>
      );
    case "CardConnection":
      return (
        <>
          {cards.edges.length === 0 ? (
            <Text>カードがありません</Text>
          ) : (
            <CardCountsForm
              action={setPresetDeckCardCounts}
              id={deckId}
              revision={revision}
              columns={3}
              rows={cards.edges.map(({ node }) => ({
                cardId: node.id,
                name: node.name,
                typeLabel: CARD_TYPE_LABELS[node.__typename],
                unpublished: node.publication === "UNPUBLISHED",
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
