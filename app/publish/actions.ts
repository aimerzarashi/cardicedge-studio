"use server";

import { refresh } from "next/cache";
import {
  publishCandidatesQuery,
  publishMastersMutation,
} from "@/app/publish/operations";
import { revisionReached } from "@/app/revision";
import { callCore } from "@/lib/core";
import {
  CORE_UNAVAILABLE,
  FORBIDDEN,
  INVALID_TARGET,
  NOT_REFLECTED,
} from "../messages";
import { publishProblemMessage } from "./problem";
import { masterKey, parseMasters } from "./selection";

export type PublishState = {
  status?: string;
  error?: string;
  // 公開できた行の鍵（選択から外す）
  published?: string[];
  // 公開できなかった行の理由（行の鍵ごと）
  refusals?: Record<string, string[]>;
};

// 投影の遅れは数 ms のため、ふつうは 1〜2 回で届く。届かないのは投影が止まっているときなので、長くは待たない
const TIMEOUT_MS = 3_000;
const INTERVAL_MS = 50;

// 公開したものが一覧から消えるまで読み直す（待たずに出し直すと、公開したものがまだ候補に見える）。
// 消えずに残るのは、公開した後にほかの操作で変わったもの（変更あり）で、そのときは revision が公開より進んでいる
async function waitPublished(
  published: Map<string, string>,
): Promise<"reached" | "timeout"> {
  const deadline = Date.now() + TIMEOUT_MS;
  while (Date.now() < deadline) {
    const result = await callCore(publishCandidatesQuery, {
      filter: null,
    });
    if (
      result.ok &&
      result.data.publishCandidates.__typename === "PublishCandidates" &&
      result.data.publishCandidates.candidates.every((candidate) => {
        const revision = published.get(masterKey(candidate));
        return (
          revision === undefined ||
          revisionReached(candidate.revision, revision)
        );
      })
    ) {
      return "reached";
    }
    await new Promise((resolve) => setTimeout(resolve, INTERVAL_MS));
  }
  return "timeout";
}

export async function publishMasters(
  _previous: PublishState,
  form: FormData,
): Promise<PublishState> {
  const masters = parseMasters(form.getAll("master"));
  if (masters === undefined) {
    return { error: INVALID_TARGET };
  }
  if (masters.length === 0) {
    return { error: "公開するものを選んでください" };
  }

  const result = await callCore(publishMastersMutation, { input: { masters } });
  if (!result.ok) {
    return { error: CORE_UNAVAILABLE };
  }

  const outcome = result.data.publishMasters;
  switch (outcome.__typename) {
    case "ForbiddenError":
      return { error: FORBIDDEN };
    // 画面からは空・重複を送れないため、画面が古いときだけ
    case "ValidationErrors":
      return { error: INVALID_TARGET };
    case "PublishMastersSuccess":
      break;
  }

  const published = new Map<string, string>();
  const refusals: Record<string, string[]> = {};
  let missing = 0;
  for (const { kind, id, outcome: each } of outcome.results) {
    const key = masterKey({ kind, id });
    switch (each.__typename) {
      case "MasterPublished":
        published.set(key, each.revision);
        break;
      case "MasterPublishRefused":
        refusals[key] = each.problems.map(publishProblemMessage);
        break;
      case "RevisionConflictError":
        refusals[key] = [
          "一覧を読んだ後に変わっていたため、公開しませんでした。中身を確かめてから、もう一度公開してください",
        ];
        break;
      // 出し直すと行が無くなり、理由を出す場所が無いため、件数で知らせる
      case "MasterNotFoundError":
        missing += 1;
        break;
    }
  }

  const reached = await waitPublished(published);
  refresh();

  const refused = Object.keys(refusals).length;
  const errors = [
    ...(refused > 0
      ? [`${refused} 件は公開できませんでした。理由は一覧にあります`]
      : []),
    ...(missing > 0
      ? [`${missing} 件は見つかりませんでした（削除されています）`]
      : []),
  ];
  return {
    ...(published.size > 0 && {
      status:
        reached === "reached"
          ? `${published.size} 件を公開しました`
          : NOT_REFLECTED,
    }),
    ...(errors.length > 0 && { error: errors.join("。") }),
    published: [...published.keys()],
    refusals,
  };
}
