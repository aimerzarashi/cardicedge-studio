import type { EffectKind } from "../graphql/graphql.ts";

// 効果の編集の欄のまとまり（効果が多いので、関わりのあるものをまとめて見せる。2026-11-30 オーナー。studio#111）。
// 並びはまとまりの中の効果の順。どの効果もちょうど 1 つのまとまりに入る（app/cards/effect-categories.test.ts で確かめる）
export const EFFECT_CATEGORIES: { label: string; kinds: EffectKind[] }[] = [
  {
    // 性能の「AT・HP」と紛らわしくないよう、戦闘の中で変わる値と呼ぶ
    label: "戦闘の値",
    kinds: [
      "ATTACK_MODIFIER",
      "HIT_POINTS_MODIFIER",
      "ATTACK_OVERRIDE",
      "HIT_POINTS_OVERRIDE",
      "ATTACK_MULTIPLIER",
    ],
  },
  {
    label: "戦闘の決まり",
    kinds: [
      "STRIKE_FIRST",
      "STRIKE_LAST",
      "NULLIFY_RECEIVED_DAMAGE",
      "NULLIFY_OPPONENT_TERRAIN_EFFECT",
    ],
  },
  {
    label: "ボード",
    kinds: ["TOLL_MULTIPLIER", "FORBID_INVASION", "FORBID_MOVEMENT"],
  },
  {
    label: "破壊されたとき",
    kinds: ["RETURN_TO_HAND_ON_DESTRUCTION", "GAIN_MAGIC_ON_DESTRUCTION"],
  },
  { label: "援護", kinds: ["USE_CREATURE_AS_ITEM"] },
];
