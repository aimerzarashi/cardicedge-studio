import type { Availability, Publication } from "@/graphql/graphql";
import { boardPublishProblemMessage } from "../messages.ts";
import type { Mark, Position } from "./board-layout.ts";

// ボードを公開できない理由（core の BoardPublishProblem を実装する型の形）。
// 判定は core で、ここでは見せ方だけを持つ。座標は core と同じ 0 始まり。
// 一覧の部品（publish-problems.tsx）と分けたのは、JSX を含む .tsx は node --test で読めず、単体テストにできないため
export type BoardPublishProblem =
  | { __typename: "BaseCountProblem"; positions: Position[] }
  | { __typename: "NoCheckpointProblem" }
  | { __typename: "UnreachableTilesProblem"; positions: Position[] }
  | { __typename: "UnpairedTilesProblem"; positions: Position[] }
  | { __typename: "BoardSizeOutOfRangeProblem" };

// core は使用不可のボードの条件を確かめずに公開する（使用不可にしたことを game に伝えるため）ので、理由を見せる意味が無い。
// 公開済み（変更なし）のボードは、公開するものが無い
export function checksPublishing(board: {
  availability: Availability;
  publication: Publication;
}): boolean {
  return (
    board.availability === "AVAILABLE" && board.publication !== "PUBLISHED"
  );
}

export function positionsOf(problem: BoardPublishProblem): Position[] {
  return "positions" in problem ? problem.positions : [];
}

// 盤面に付ける印（座標のある理由だけ）。印の見せ方は格子の部品が決める
export function problemMarks(problems: BoardPublishProblem[]): Mark[] {
  const marks: Mark[] = [];
  for (const problem of problems) {
    const label = boardPublishProblemMessage(problem);
    if (problem.__typename === "BaseCountProblem") {
      marks.push(
        ...problem.positions.map((p) => ({
          ...p,
          kind: "base" as const,
          label,
        })),
      );
    } else if (problem.__typename === "UnreachableTilesProblem") {
      marks.push(
        ...problem.positions.map((p) => ({
          ...p,
          kind: "unreachable" as const,
          label,
        })),
      );
    } else if (problem.__typename === "UnpairedTilesProblem") {
      marks.push(
        ...problem.positions.map((p) => ({
          ...p,
          kind: "unpaired" as const,
          label,
        })),
      );
    }
  }
  return marks;
}
