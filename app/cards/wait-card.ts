import "server-only";
import { cardRevisionQuery } from "@/app/cards/operations";
import { revisionReached } from "@/app/revision";
import { callCore } from "@/lib/core";

// 投影の遅れは数 ms のため、ふつうは 1〜2 回で届く。届かないのは投影が止まっているときなので、長くは待たない
const TIMEOUT_MS = 3_000;
const INTERVAL_MS = 50;

// app/preset-decks/wait-preset-deck.ts と同じ考え方。操作の結果の revision が詳細（一覧と同じ read model）に届くまで読み直す
export async function waitCard(
  id: string,
  revision: string,
): Promise<"reached" | "timeout"> {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    const result = await callCore(cardRevisionQuery, { id });
    if (
      result.ok &&
      "revision" in result.data.card &&
      revisionReached(result.data.card.revision, revision)
    ) {
      return "reached";
    }
    await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
  }
  return "timeout";
}
