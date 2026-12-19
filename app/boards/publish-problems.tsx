import { Button, List, ListItem, Text } from "@mantine/core";
import { boardPublishProblemMessage } from "../messages";
import type { Position } from "./board-layout";
import { type BoardPublishProblem, positionsOf } from "./publish-problem";

// 公開できない理由の一覧。onSelect を渡すと、座標のある理由は押せる項目（盤面のマスへ動かすため）になる。
// 公開に失敗したときの一覧は盤面と別の部品に出すため onSelect を渡さず、文言だけを出す
export function PublishProblemList({
  problems,
  onSelect,
}: {
  problems: BoardPublishProblem[];
  onSelect?: (positions: Position[]) => void;
}) {
  if (problems.length === 0) {
    return <Text>公開できます</Text>;
  }
  return (
    <List aria-label="公開できない理由" spacing="xs">
      {problems.map((problem) => {
        const positions = positionsOf(problem);
        const message = boardPublishProblemMessage(problem);
        return (
          <ListItem key={problem.__typename}>
            {onSelect && positions.length > 0 ? (
              <Button
                type="button"
                variant="subtle"
                size="compact-sm"
                onClick={() => onSelect(positions)}
              >
                {message}
              </Button>
            ) : (
              message
            )}
          </ListItem>
        );
      })}
    </List>
  );
}
