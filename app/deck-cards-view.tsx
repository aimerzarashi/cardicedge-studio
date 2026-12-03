import { Paper, SimpleGrid, Text } from "@mantine/core";
import type { CardCountRow } from "./card-counts-form";
import { TextLink } from "./ui";

// デッキに入れたカードの表示（詳細の画面。変えるのは「入れたカードを編集する」のダイアログ）。札を何枚か横に並べて場所を
// 取らない（1 行に 1 枚だと縦に長かった。2026-11-30 オーナー。studio#111）。40 種類のデッキでも詳細のページを縦にスクロール
// させないよう、広い画面では 6 枚ずつ並べ、札の余白も詰める（2026-12-03 オーナー）。プリセットデッキ・配布デッキ・NPC のデッキで共通
export function DeckCardsView({
  rows,
  empty,
}: {
  rows: CardCountRow[];
  empty: string;
}) {
  if (rows.length === 0) {
    return <Text>{empty}</Text>;
  }
  return (
    <SimpleGrid
      cols={{ base: 2, sm: 4, md: 6 }}
      spacing={6}
      verticalSpacing={6}
      data-testid="deck-cards"
    >
      {rows.map((row) => (
        <Paper key={row.cardId} px="xs" py={4} data-card={row.cardId}>
          <Text truncate="end" fz="sm" title={row.name}>
            <TextLink href={`/cards/${row.cardId}`}>{row.name}</TextLink>
          </Text>
          <Text fz="xs" c="dimmed">
            {row.typeLabel}・{row.count} 枚
          </Text>
        </Paper>
      ))}
    </SimpleGrid>
  );
}
