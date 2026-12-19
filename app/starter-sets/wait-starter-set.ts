import "server-only";
import { revisionReached } from "@/app/revision";
import { starterSetRevisionQuery } from "@/app/starter-sets/operations";
import { callCore } from "@/lib/core";

// app/preset-decks/wait-preset-deck.ts と同じ。投影の遅れは数 ms のため、ふつうは 1〜2 回で届く。届かないのは投影が止まっているときなので、長くは待たない
const TIMEOUT_MS = 3_000;
const INTERVAL_MS = 50;

// core の操作の結果は revision だけを返し、詳細は投影から読む。操作の直後に読むと反映前の中身と revision が返り、
// その revision のまま次の操作をすると「先に変えられた」になるため、詳細が操作の結果の revision に届くまで読み直す。
// 登録の直後は、届くまで詳細が「見つからない」になる
export async function waitStarterSet(
  id: string,
  revision: string,
): Promise<"reached" | "timeout"> {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    const result = await callCore(starterSetRevisionQuery, { id });
    if (
      result.ok &&
      result.data.starterSet.__typename === "StarterSet" &&
      revisionReached(result.data.starterSet.revision, revision)
    ) {
      return "reached";
    }
    await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
  }
  return "timeout";
}
