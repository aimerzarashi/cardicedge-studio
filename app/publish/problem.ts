import type { MasterKind } from "@/graphql/graphql";
import { MASTER_KINDS } from "../../lib/master-kind.ts";
import type { BoardPublishProblem } from "../boards/publish-problem.ts";
import { boardPublishProblemMessage } from "../messages.ts";

type Reference = { kind: MasterKind; name: string };

// core が公開を断った理由（PublishProblem を実装する型の形）。判定は core で、ここでは文言だけを作る
export type PublishProblem =
  | BoardPublishProblem
  | { __typename: "SpellEffectMissingProblem" }
  | {
      __typename: "DeckTotalCardCountMismatchedProblem";
      totalCount: number;
      requiredCount: number;
    }
  | {
      __typename: "DeckCardDuplicatesExceededProblem";
      cards: { name: string }[];
      maxCount: number;
    }
  | { __typename: "AssignmentMissingProblem"; kind: MasterKind }
  | { __typename: "ReferencesUnavailableProblem"; references: Reference[] }
  | { __typename: "ReferencesUnpublishedProblem"; references: Reference[] };

function names(items: { name: string }[]): string {
  return items.map(({ name }) => `「${name}」`).join("");
}

export function publishProblemMessage(problem: PublishProblem): string {
  switch (problem.__typename) {
    case "SpellEffectMissingProblem":
      return "効果がありません。効果を選んでください";
    case "DeckTotalCardCountMismatchedProblem":
      return `カードが ${problem.totalCount} 枚です。${problem.requiredCount} 枚にしてください`;
    case "DeckCardDuplicatesExceededProblem":
      return `同じカードは ${problem.maxCount} 枚までです。多すぎるカード：${names(problem.cards)}`;
    case "AssignmentMissingProblem":
      return `${MASTER_KINDS[problem.kind].label}がありません。1 つ以上割り当ててください`;
    case "ReferencesUnavailableProblem":
      return `使用不可のものが入っています：${names(problem.references)}`;
    case "ReferencesUnpublishedProblem":
      return `未公開のものが入っています：${names(problem.references)}。先に公開するか、一緒に選んで公開してください`;
    default:
      return boardPublishProblemMessage(problem);
  }
}
