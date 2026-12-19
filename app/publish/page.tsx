import { Text } from "@mantine/core";
import { callCore } from "@/lib/core";
import { ErrorText, PageShell, TextLink } from "../ui";
import { publishCandidatesQuery } from "./operations";
import { PublishForm } from "./publish-form";

// 公開の操作はこの画面だけに置く。公開には順番があり（デッキの前に中のカード）、リソースごとの画面では渡り歩くことになるため
// （2026-12-19 オーナー。studio#119）
export default async function PublishPage() {
  const result = await callCore(publishCandidatesQuery);
  if (!result.ok) {
    return (
      <PageShell title="公開">
        <ErrorText>
          core に接続できません。時間をおいて再読み込みしてください。{" "}
          <TextLink href="/publish">再読み込み</TextLink>
        </ErrorText>
      </PageShell>
    );
  }
  const candidates = result.data.publishCandidates;
  switch (candidates.__typename) {
    case "ForbiddenError":
      return (
        <PageShell title="公開">
          <ErrorText>この操作をする権限がありません</ErrorText>
        </PageShell>
      );
    case "PublishCandidates":
      return (
        <PageShell title="公開">
          <Text>
            未公開か、最後に公開した後に変えたものの一覧です。一緒に選んだものは、使われる側から順に公開します
          </Text>
          <PublishForm candidates={candidates.candidates} />
        </PageShell>
      );
  }
}
