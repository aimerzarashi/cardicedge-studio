import type { Page } from "@playwright/test";
import { publishMastersMutation } from "@/app/publish/operations";
import type { MasterKind } from "@/graphql/graphql";
import { callCore, expectSuccess } from "./core";

// 確かめたいことの前準備としてマスタを公開する道具。画面で公開する流れは publish.spec.ts で確かめている。
// 返した revision まで投影が届くのは、呼んだ側が種類ごとの問い合わせで待つ
export async function publishByCore(
  page: Page,
  kind: MasterKind,
  { id, revision }: { id: string; revision: string },
): Promise<string> {
  const data = await callCore(page, publishMastersMutation, {
    input: { masters: [{ kind, id, revision }] },
  });
  expectSuccess(data.publishMasters, "PublishMastersSuccess");
  const [result] = data.publishMasters.results;
  expectSuccess(result.outcome, "MasterPublished");
  return result.outcome.revision;
}
