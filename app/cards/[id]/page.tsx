import { Group, Stack } from "@mantine/core";
import { Fragment, type ReactNode } from "react";
import { graphql } from "@/graphql";
import { CARD_TYPE_LABELS } from "@/lib/card-type";
import { callCore } from "@/lib/core";
import {
  elementsLabel,
  placementRestrictionsLabel,
} from "@/lib/creature-element";
import { effectsLabel, effectView } from "@/lib/effect";
import { EFFECT_CATEGORIES } from "@/lib/effect-categories";
import { dateTimeFormat } from "@/lib/format";
import { inlineDl } from "@/lib/inline-dl";
import {
  ITEM_CATEGORY_LABELS,
  itemRestrictionsLabel,
} from "@/lib/item-category";
import { RARITY_LABELS } from "@/lib/rarity";
import { STATUS_LABELS } from "@/lib/status";
import { EditDialog } from "../../edit-dialog";
import { spellEffectLabel, spellEffectValue } from "../../messages";
import { RenameDeckForm } from "../../rename-deck-form";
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
  renameCard,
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
  // 性能は項目と値をいつも見せ、準備中だけ値の隣の「〜を編集する」から、その項目のフォームをダイアログで開く（編集のボタンは対象の
  // 近くに置く。2026-11-30 オーナー。game#130 の形を広げた。studio#111）
  const edit = (label: string, form: ReactNode, size: number | string = "lg") =>
    editable && (
      <EditDialog label={`${label}を編集する`} title={label} size={size}>
        {form}
      </EditDialog>
    );
  const value = (text: ReactNode, editor: ReactNode) => (
    <dd>
      <Group gap="sm" wrap="nowrap">
        <span>{text}</span>
        {editor}
      </Group>
    </dd>
  );
  const effects =
    card.__typename === "Spell" ? [] : card.effects.map(effectView);
  return (
    <PageShell
      title={card.name}
      links={BACK_LINK}
      titleAside={
        // 名前はどの状態でも変えられる（性能と違い、公開中・使用不可でも。core#223）
        <EditDialog label="名前を編集する" title="名前">
          <RenameDeckForm
            action={renameCard}
            id={card.id}
            revision={card.revision}
            name={card.name}
          />
        </EditDialog>
      }
    >
      <dl className="ds-dl" style={inlineDl(4, { noWrap: true })}>
        <dt>種類</dt>
        <dd>{CARD_TYPE_LABELS[card.__typename]}</dd>
        <dt>状態</dt>
        <dd>{STATUS_LABELS[card.status]}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(card.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(card.updatedAt))}</dd>
      </dl>
      <Group gap="md" align="flex-start" role="group" aria-label="状態の操作">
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
      </Group>

      <Stack component="section" gap="md" aria-labelledby="spec-heading">
        <SectionTitle id="spec-heading">性能</SectionTitle>
        <dl className="ds-dl" style={inlineDl(2)}>
          <dt>コスト</dt>
          {value(
            card.cost,
            edit(
              "コスト",
              <CostForm
                action={changeCardCost}
                id={card.id}
                revision={card.revision}
                cost={card.cost}
              />,
            ),
          )}
          <dt>希少度</dt>
          {value(
            RARITY_LABELS[card.rarity],
            edit(
              "希少度",
              <RarityForm
                action={changeCardRarity}
                id={card.id}
                revision={card.revision}
                rarity={card.rarity}
              />,
            ),
          )}
          {card.__typename === "Creature" && (
            <>
              <dt>属性</dt>
              {value(
                elementsLabel(card.elements),
                edit(
                  "属性",
                  <ElementsForm
                    action={changeCreatureElements}
                    id={card.id}
                    revision={card.revision}
                    elements={card.elements}
                  />,
                ),
              )}
              <dt>AT・HP</dt>
              {value(
                `AT ${card.attack}・HP ${card.hitPoints}`,
                edit(
                  "AT・HP",
                  <StatsForm
                    action={changeCreatureStats}
                    id={card.id}
                    revision={card.revision}
                    attack={card.attack}
                    hitPoints={card.hitPoints}
                  />,
                ),
              )}
              <dt>アイテム制限</dt>
              {value(
                itemRestrictionsLabel(card.itemRestrictions),
                edit(
                  "アイテム制限",
                  <ItemRestrictionsForm
                    action={changeCreatureItemRestrictions}
                    id={card.id}
                    revision={card.revision}
                    itemRestrictions={card.itemRestrictions}
                  />,
                ),
              )}
              <dt>配置制限</dt>
              {value(
                placementRestrictionsLabel(card.placementRestrictions),
                edit(
                  "配置制限",
                  <PlacementRestrictionsForm
                    action={changeCreaturePlacementRestrictions}
                    id={card.id}
                    revision={card.revision}
                    placementRestrictions={card.placementRestrictions}
                  />,
                ),
              )}
            </>
          )}
          {card.__typename === "Item" && (
            <>
              <dt>分類</dt>
              {value(
                ITEM_CATEGORY_LABELS[card.category],
                edit(
                  "分類",
                  <CategoryForm
                    action={changeItemCategory}
                    id={card.id}
                    revision={card.revision}
                    category={card.category}
                  />,
                ),
              )}
            </>
          )}
          {card.__typename === "Spell" && (
            <>
              <dt>効果</dt>
              {value(
                spellEffectLabel(card.effect),
                edit(
                  "効果",
                  <EffectForm
                    action={changeSpellEffect}
                    id={card.id}
                    revision={card.revision}
                    effect={spellEffectValue(card.effect)}
                  />,
                  1100,
                ),
              )}
            </>
          )}
        </dl>
      </Stack>

      {card.__typename !== "Spell" && (
        // 効果は項目が多いので、まとまり（lib/effect-categories.ts）ごとに今の効果を見せ、まとまりの隣の「〜の効果を編集する」
        // から、そのまとまりの効果だけをダイアログで変える（2026-11-30 オーナー。studio#111）
        <Stack component="section" gap="md" aria-labelledby="effects-heading">
          <SectionTitle id="effects-heading">効果</SectionTitle>
          <dl className="ds-dl" style={inlineDl(2)}>
            {EFFECT_CATEGORIES.filter(({ kinds }) =>
              kinds.some((kind) => card.allowedEffectKinds.includes(kind)),
            ).map(({ label, kinds }) => (
              <Fragment key={label}>
                <dt>{label}</dt>
                {value(
                  effectsLabel(
                    effects.filter((effect) => kinds.includes(effect.kind)),
                  ),
                  editable && (
                    <EditDialog
                      label={`${label}の効果を編集する`}
                      title={`効果（${label}）`}
                      size={1100}
                    >
                      <EffectsForm
                        action={
                          card.__typename === "Creature"
                            ? changeCreatureEffects
                            : changeItemEffects
                        }
                        id={card.id}
                        revision={card.revision}
                        allowedKinds={card.allowedEffectKinds}
                        effects={effects}
                        category={label}
                      />
                    </EditDialog>
                  ),
                )}
              </Fragment>
            ))}
          </dl>
        </Stack>
      )}
    </PageShell>
  );
}
