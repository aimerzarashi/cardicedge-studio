import type { MasterKind } from "@/graphql/graphql";

// マスタの種類の呼び方と、詳細のパスの頭
export const MASTER_KINDS: Record<MasterKind, { label: string; path: string }> =
  {
    CARD: { label: "カード", path: "/cards" },
    PRESET_DECK: { label: "プリセットデッキ", path: "/preset-decks" },
    NPC_DECK: { label: "NPC のデッキ", path: "/npc-decks" },
    BOARD: { label: "ボード", path: "/boards" },
    NPC_MINDSET: { label: "NPC の思考パターン", path: "/npc-mindsets" },
    NPC_AVATAR: { label: "NPC のアバター", path: "/npc-avatars" },
    STARTER_SET: { label: "スターターセット", path: "/starter-sets" },
  };

export function isMasterKind(value: string): value is MasterKind {
  return Object.hasOwn(MASTER_KINDS, value);
}
