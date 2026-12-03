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
  CardStatus,
  CardsQuery,
  CardsQueryVariables,
  CardType,
} from "@/graphql/graphql";
import { creatureSpecSummary, itemSpecSummary } from "@/lib/card-spec";
import { CARD_TYPE_LABELS, CARD_TYPES, isCardType } from "@/lib/card-type";
import { type CoreResult, callCore } from "@/lib/core";
import { elementsLabel } from "@/lib/creature-element";
import { effectView } from "@/lib/effect";
import { dateTimeFormat } from "@/lib/format";
import { RARITY_LABELS } from "@/lib/rarity";
import { all, first } from "@/lib/search-params";
import { isStatus, STATUS_LABELS, STATUSES } from "@/lib/status";
import { spellEffectLabel } from "../messages";
import { ErrorText, LinkButton, PageShell, TextLink } from "../ui";
import { publishCard, retireCard } from "./actions";
import { CardStatusButton } from "./card-status-button";

const cardsQuery = graphql(`
  query Cards($filter: CardFilter, $after: String) {
    cards(filter: $filter, after: $after) {
      __typename
      ... on CardConnection {
        edges {
          node {
            __typename
            id
            name
            status
            cost
            rarity
            revision
            registeredAt
            updatedAt
            ... on Creature {
              elements
              attack
              hitPoints
              itemRestrictions
              placementRestrictions
              effects {
              __typename
              kind
              ... on AttackModifierEffect {
                value
              }
              ... on HitPointsModifierEffect {
                value
              }
              ... on AttackOverrideEffect {
                minimum
                maximum
              }
              ... on HitPointsOverrideEffect {
                minimum
                maximum
              }
              ... on AttackMultiplierEffect {
                percent
                constraints {
                  kind
                  ... on OpponentCreatureElementConstraint {
                    elements
                  }
                }
              }
              ... on NullifyReceivedDamageEffect {
                constraints {
                  kind
                  ... on OpponentCreatureElementConstraint {
                    elements
                  }
                }
              }
              ... on TollMultiplierEffect {
                percent
              }
              ... on ReturnToHandOnDestructionEffect {
                destructions
              }
              ... on GainMagicOnDestructionEffect {
                destructions
                amount
              }
              ... on UseCreatureAsItemEffect {
                elements
              }
            }
            }
            ... on Item {
              category
              effects {
              __typename
              kind
              ... on AttackModifierEffect {
                value
              }
              ... on HitPointsModifierEffect {
                value
              }
              ... on AttackOverrideEffect {
                minimum
                maximum
              }
              ... on HitPointsOverrideEffect {
                minimum
                maximum
              }
              ... on AttackMultiplierEffect {
                percent
                constraints {
                  kind
                  ... on OpponentCreatureElementConstraint {
                    elements
                  }
                }
              }
              ... on NullifyReceivedDamageEffect {
                constraints {
                  kind
                  ... on OpponentCreatureElementConstraint {
                    elements
                  }
                }
              }
              ... on TollMultiplierEffect {
                percent
              }
              ... on ReturnToHandOnDestructionEffect {
                destructions
              }
              ... on GainMagicOnDestructionEffect {
                destructions
                amount
              }
              ... on UseCreatureAsItemEffect {
                elements
              }
            }
            }
            ... on Spell {
              effect {
                __typename
                ... on DrawCardsSpellEffect {
                  count
                }
                ... on GainMagicSpellEffect {
                  perLap
                }
                ... on MultipleDiceSpellEffect {
                  count
                  turns
                }
                ... on FixedDiceSpellEffect {
                  value
                  turns
                }
                ... on DamageSpellEffect {
                  amount
                }
              }
            }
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
function pageURL(
  name: string,
  types: CardType[],
  statuses: CardStatus[],
  after?: string,
): string {
  const params = new URLSearchParams();
  if (name !== "") {
    params.set("name", name);
  }
  for (const type of types) {
    params.append("type", type);
  }
  for (const status of statuses) {
    params.append("status", status);
  }
  if (after !== undefined) {
    params.set("after", after);
  }
  const query = params.toString();
  return query === "" ? "/cards" : `/cards?${query}`;
}

export default async function CardsPage({ searchParams }: PageProps<"/cards">) {
  const params = await searchParams;
  const name = first(params.name) ?? "";
  // 形だけを確かめる（知らない値を core に渡すと GraphQL の誤りになり、想定外として扱われるため）
  const types = all(params.type).filter(isCardType);
  const statuses = all(params.status).filter(isStatus);
  const after = first(params.after);

  const variables: CardsQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      // 1 つも選ばなければすべての種類（core は空のリストを入力の誤りにするため送らない）
      ...(types.length > 0 && { types }),
      ...(statuses.length > 0 && { statuses }),
    },
    after,
  };
  const result = await callCore(cardsQuery, variables);

  return (
    <PageShell
      title="カードの一覧"
      links={
        <Group gap="sm">
          <LinkButton href="/creatures/new" size="xs">
            Creature を登録
          </LinkButton>
          <LinkButton href="/items/new" size="xs">
            Item を登録
          </LinkButton>
          <LinkButton href="/spells/new" size="xs">
            Spell を登録
          </LinkButton>
        </Group>
      }
    >
      <Paper p="md">
        <Form action="/cards">
          <Stack gap="sm">
            <TextInput label="名前" name="name" defaultValue={name} />
            <Fieldset legend="種類">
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
            <Fieldset legend="状態">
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
            <div>
              <Button type="submit" variant="default">
                絞り込む
              </Button>
            </div>
          </Stack>
        </Form>
      </Paper>
      <CardsResult
        result={result}
        name={name}
        types={types}
        statuses={statuses}
      />
    </PageShell>
  );
}
function CardsResult({
  result,
  name,
  types,
  statuses,
}: {
  result: CoreResult<CardsQuery>;
  name: string;
  types: CardType[];
  statuses: CardStatus[];
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href={pageURL(name, types, statuses)}>再読み込み</TextLink>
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
          <TextLink href="/cards">最初のページへ</TextLink>
        </ErrorText>
      );
    case "CardConnection":
      return (
        <>
          {cards.edges.length === 0 ? (
            <Text>カードがありません</Text>
          ) : (
            <TableScrollContainer minWidth={640}>
              <Table>
                <TableThead>
                  <TableTr>
                    <TableTh>カード名</TableTh>
                    <TableTh>種類</TableTh>
                    <TableTh>状態</TableTh>
                    <TableTh>コスト</TableTh>
                    <TableTh>希少度</TableTh>
                    <TableTh>属性</TableTh>
                    <TableTh>AT</TableTh>
                    <TableTh>HP</TableTh>
                    <TableTh>性能</TableTh>
                    <TableTh>登録日時</TableTh>
                    <TableTh>更新日時</TableTh>
                    <TableTh>操作</TableTh>
                  </TableTr>
                </TableThead>
                <TableTbody>
                  {cards.edges.map(({ node }) => (
                    <TableTr key={node.id}>
                      <TableTd>
                        <TextLink href={`/cards/${node.id}`}>
                          {node.name}
                        </TextLink>
                      </TableTd>
                      <TableTd>{CARD_TYPE_LABELS[node.__typename]}</TableTd>
                      <TableTd>{STATUS_LABELS[node.status]}</TableTd>
                      <TableTd>{node.cost}</TableTd>
                      <TableTd>{RARITY_LABELS[node.rarity]}</TableTd>
                      {node.__typename === "Creature" ? (
                        <>
                          <TableTd>{elementsLabel(node.elements)}</TableTd>
                          <TableTd>{node.attack}</TableTd>
                          <TableTd>{node.hitPoints}</TableTd>
                          <TableTd>
                            {creatureSpecSummary({
                              ...node,
                              effects: node.effects.map(effectView),
                            })}
                          </TableTd>
                        </>
                      ) : (
                        <>
                          <TableTd>—</TableTd>
                          <TableTd>—</TableTd>
                          <TableTd>—</TableTd>
                          <TableTd>
                            {node.__typename === "Item"
                              ? itemSpecSummary({
                                  ...node,
                                  effects: node.effects.map(effectView),
                                })
                              : spellEffectLabel(node.effect)}
                          </TableTd>
                        </>
                      )}
                      <TableTd>
                        {dateTimeFormat.format(new Date(node.registeredAt))}
                      </TableTd>
                      <TableTd>
                        {dateTimeFormat.format(new Date(node.updatedAt))}
                      </TableTd>
                      <TableTd>
                        {node.status === "PUBLISHED" ? (
                          <CardStatusButton
                            action={retireCard}
                            label="使用不可にする"
                            id={node.id}
                            revision={node.revision}
                            name={node.name}
                            tone="danger"
                          />
                        ) : (
                          <CardStatusButton
                            action={publishCard}
                            label="公開する"
                            id={node.id}
                            revision={node.revision}
                            name={node.name}
                          />
                        )}
                      </TableTd>
                    </TableTr>
                  ))}
                </TableTbody>
              </Table>
            </TableScrollContainer>
          )}
          <Group gap="md">
            <TextLink href={pageURL(name, types, statuses)}>
              最初のページへ
            </TextLink>
            {cards.pageInfo.hasNextPage && cards.pageInfo.endCursor && (
              <TextLink
                href={pageURL(name, types, statuses, cards.pageInfo.endCursor)}
              >
                次へ
              </TextLink>
            )}
          </Group>
        </>
      );
  }
}
