import { Text } from "@mantine/core";
import type { Publication } from "@/graphql/graphql";
import { PUBLICATION_LABELS } from "@/lib/master-state";

// 候補の名前の隣に添える「未公開」の印。割り当てられるが、割り当てた側を公開する前に公開する必要がある（core#231）
export function UnpublishedMark({ publication }: { publication: Publication }) {
  return (
    publication === "UNPUBLISHED" && (
      <Text span size="sm" c="dimmed">
        {" "}
        {PUBLICATION_LABELS.UNPUBLISHED}
      </Text>
    )
  );
}
