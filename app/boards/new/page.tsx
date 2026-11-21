import { Text } from "@mantine/core";
import { PageShell, TextLink } from "../../ui";
import { RegisterBoardForm } from "./register-board-form";

export default function NewBoardPage() {
  return (
    <PageShell
      title="ボードを登録"
      size="sm"
      links={<TextLink href="/boards">ボードの一覧へ</TextLink>}
    >
      <Text>
        名前を決めて登録します。大きさは 8×8
        でマスは置かれていません。レイアウトは登録した後に決めます。
      </Text>
      <RegisterBoardForm />
    </PageShell>
  );
}
