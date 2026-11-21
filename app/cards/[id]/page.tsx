import { Stack } from "@mantine/core";
import { graphql } from "@/graphql";
import { CARD_TYPE_LABELS } from "@/lib/card-type";
import { callCore } from "@/lib/core";
import {
  elementsLabel,
  placementRestrictionsLabel,
} from "@/lib/creature-element";
import { effectsLabel, effectView } from "@/lib/effect";
import { dateTimeFormat } from "@/lib/format";
import {
  ITEM_CATEGORY_LABELS,
  itemRestrictionsLabel,
} from "@/lib/item-category";
import { RARITY_LABELS } from "@/lib/rarity";
import { STATUS_LABELS } from "@/lib/status";
import { spellEffectLabel, spellEffectValue } from "../../messages";
import { ErrorText, PageShell, SectionTitle, TextLink } from "../../ui";
import { publishCard, retireCard } from "../actions";
import { CardStatusButton } from "../card-status-button";
import {
  changeCardCost,
  changeCardRarity,
  changeCreatureEffects,
  changeCreatureElements,
  changeCreatureItemRestrictions,
  changeCreaturePlacementRestrictions,
  changeCreatureStats,
  changeItemCategory,
  changeItemEffects,
  changeSpellEffect,
} from "./actions";
import {
  CategoryForm,
  CostForm,
  EffectForm,
  EffectsForm,
  ElementsForm,
  ItemRestrictionsForm,
  PlacementRestrictionsForm,
  RarityForm,
  StatsForm,
} from "./spec-form";

const cardQuery = graphql(`
  query Card($id: UUID!) {
    card(id: $id) {
      __typename
      ... on Card {
        id
        name
        status
        cost
        rarity
        revision
        registeredAt
        updatedAt
      }
      ... on Creature {
        elements
        attack
        hitPoints
        itemRestrictions
        placementRestrictions
        allowedEffectKinds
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
        allowedEffectKinds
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
`);

// 形の違う ID を core に渡すと GraphQL の誤りになり、想定外として扱われるため、形だけを確かめる
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const BACK_LINK = <TextLink href="/cards">カードの一覧へ</TextLink>;

function NotFound() {
  return (
    <PageShell title="カード" links={BACK_LINK}>
      <ErrorText>このカードは見つかりません</ErrorText>
    </PageShell>
  );
}

export default async function CardPage({ params }: PageProps<"/cards/[id]">) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return <NotFound />;
  }

  const result = await callCore(cardQuery, { id });
  if (!result.ok) {
    return (
      <PageShell title="カード" links={BACK_LINK}>
        <ErrorText>
          core に接続できません。時間をおいて再読み込みしてください。{" "}
          <TextLink href={`/cards/${id}`}>再読み込み</TextLink>
        </ErrorText>
      </PageShell>
    );
  }
  const card = result.data.card;
  switch (card.__typename) {
    case "ForbiddenError":
      return (
        <PageShell title="カード">
          <ErrorText>この操作をする権限がありません</ErrorText>
        </PageShell>
      );
    case "CardNotFoundError":
      return <NotFound />;
  }
  // 性能を変えられるのは準備中だけ（公開中・使用不可は表示だけ）
  const editable = card.status === "DRAFT";
  return (
    <PageShell title={card.name} links={BACK_LINK}>
      <dl className="ds-dl">
        <dt>種類</dt>
        <dd>{CARD_TYPE_LABELS[card.__typename]}</dd>
        <dt>状態</dt>
        <dd>{STATUS_LABELS[card.status]}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(card.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(card.updatedAt))}</dd>
      </dl>
      <Stack component="section" gap="md" aria-labelledby="status-heading">
        <SectionTitle id="status-heading">公開</SectionTitle>
        {card.status === "PUBLISHED" ? (
          <CardStatusButton
            action={retireCard}
            label="使用不可にする"
            id={card.id}
            revision={card.revision}
            name={card.name}
            tone="danger"
          />
        ) : (
          <CardStatusButton
            action={publishCard}
            label="公開する"
            id={card.id}
            revision={card.revision}
            name={card.name}
          />
        )}
      </Stack>

      <Stack component="section" gap="md" aria-labelledby="spec-heading">
        <SectionTitle id="spec-heading">性能</SectionTitle>
        {editable ? (
          <>
            <CostForm
              action={changeCardCost}
              id={card.id}
              revision={card.revision}
              cost={card.cost}
            />
            <RarityForm
              action={changeCardRarity}
              id={card.id}
              revision={card.revision}
              rarity={card.rarity}
            />
            {card.__typename === "Creature" && (
              <>
                <ElementsForm
                  action={changeCreatureElements}
                  id={card.id}
                  revision={card.revision}
                  elements={card.elements}
                />
                <StatsForm
                  action={changeCreatureStats}
                  id={card.id}
                  revision={card.revision}
                  attack={card.attack}
                  hitPoints={card.hitPoints}
                />
                <ItemRestrictionsForm
                  action={changeCreatureItemRestrictions}
                  id={card.id}
                  revision={card.revision}
                  itemRestrictions={card.itemRestrictions}
                />
                <PlacementRestrictionsForm
                  action={changeCreaturePlacementRestrictions}
                  id={card.id}
                  revision={card.revision}
                  placementRestrictions={card.placementRestrictions}
                />
                <EffectsForm
                  action={changeCreatureEffects}
                  id={card.id}
                  revision={card.revision}
                  allowedKinds={card.allowedEffectKinds}
                  effects={card.effects.map(effectView)}
                />
              </>
            )}
            {card.__typename === "Item" && (
              <>
                <CategoryForm
                  action={changeItemCategory}
                  id={card.id}
                  revision={card.revision}
                  category={card.category}
                />
                <EffectsForm
                  action={changeItemEffects}
                  id={card.id}
                  revision={card.revision}
                  allowedKinds={card.allowedEffectKinds}
                  effects={card.effects.map(effectView)}
                />
              </>
            )}
            {card.__typename === "Spell" && (
              <EffectForm
                action={changeSpellEffect}
                id={card.id}
                revision={card.revision}
                effect={spellEffectValue(card.effect)}
              />
            )}
          </>
        ) : (
          <dl className="ds-dl">
            <dt>コスト</dt>
            <dd>{card.cost}</dd>
            <dt>希少度</dt>
            <dd>{RARITY_LABELS[card.rarity]}</dd>
            {card.__typename === "Creature" && (
              <>
                <dt>属性</dt>
                <dd>{elementsLabel(card.elements)}</dd>
                <dt>AT</dt>
                <dd>{card.attack}</dd>
                <dt>HP</dt>
                <dd>{card.hitPoints}</dd>
                <dt>アイテム制限</dt>
                <dd>{itemRestrictionsLabel(card.itemRestrictions)}</dd>
                <dt>配置制限</dt>
                <dd>
                  {placementRestrictionsLabel(card.placementRestrictions)}
                </dd>
                <dt>効果</dt>
                <dd>{effectsLabel(card.effects.map(effectView))}</dd>
              </>
            )}
            {card.__typename === "Item" && (
              <>
                <dt>分類</dt>
                <dd>{ITEM_CATEGORY_LABELS[card.category]}</dd>
                <dt>効果</dt>
                <dd>{effectsLabel(card.effects.map(effectView))}</dd>
              </>
            )}
            {card.__typename === "Spell" && (
              <>
                <dt>効果</dt>
                <dd>{spellEffectLabel(card.effect)}</dd>
              </>
            )}
          </dl>
        )}
      </Stack>
    </PageShell>
  );
}
