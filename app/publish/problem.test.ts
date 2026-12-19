import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type PublishProblem, publishProblemMessage } from "./problem.ts";

describe("publishProblemMessage", () => {
  const cases: [string, PublishProblem, string][] = [
    [
      "スペルに効果が無い",
      { __typename: "SpellEffectMissingProblem" },
      "効果がありません。効果を選んでください",
    ],
    [
      "デッキの合計が違う",
      {
        __typename: "DeckTotalCardCountMismatchedProblem",
        totalCount: 36,
        requiredCount: 40,
      },
      "カードが 36 枚です。40 枚にしてください",
    ],
    [
      "同じカードが多すぎる",
      {
        __typename: "DeckCardDuplicatesExceededProblem",
        cards: [{ name: "ノーム" }, { name: "ドラゴン" }],
        maxCount: 4,
      },
      "同じカードは 4 枚までです。多すぎるカード：「ノーム」「ドラゴン」",
    ],
    [
      "割り当てが無い",
      { __typename: "AssignmentMissingProblem", kind: "NPC_DECK" },
      "NPC のデッキがありません。1 つ以上割り当ててください",
    ],
    [
      "使用不可のものが入っている",
      {
        __typename: "ReferencesUnavailableProblem",
        references: [{ kind: "CARD", name: "ノーム" }],
      },
      "使用不可のものが入っています：「ノーム」",
    ],
    [
      "未公開のものが入っている",
      {
        __typename: "ReferencesUnpublishedProblem",
        references: [{ kind: "BOARD", name: "草原" }],
      },
      "未公開のものが入っています：「草原」。先に公開するか、一緒に選んで公開してください",
    ],
    [
      "ボードの理由",
      { __typename: "BaseCountProblem", positions: [] },
      "拠点がありません。ちょうど 1 つ置いてください",
    ],
  ];
  for (const [condition, problem, message] of cases) {
    it(`${condition}ときは、直し方がわかる文言になる`, () => {
      assert.equal(publishProblemMessage(problem), message);
    });
  }
});
