import { Text } from "@mantine/core";
import { PageShell, TextLink } from "../../ui";
import { RegisterGrantDeckForm } from "./register-grant-deck-form";

export default function NewGrantDeckPage() {
  return (
    <PageShell
      title="配布デッキを登録"
      size="sm"
      links={<TextLink href="/grant-decks">配布デッキの一覧へ</TextLink>}
    >
      <Text>
        名前を決めて登録し、カードは登録した後の詳細の画面で入れます。
      </Text>
      <RegisterGrantDeckForm />
    </PageShell>
  );
}
