import { Text } from "@mantine/core";
import { PageShell, TextLink } from "../../ui";
import { RegisterNpcDeckForm } from "./register-npc-deck-form";

export default function NewNpcDeckPage() {
  return (
    <PageShell
      title="NPC のデッキを登録"
      size="sm"
      links={<TextLink href="/npc-decks">NPC のデッキの一覧へ</TextLink>}
    >
      <Text>
        名前を決めて登録し、カードは登録した後の詳細の画面で入れます。
      </Text>
      <RegisterNpcDeckForm />
    </PageShell>
  );
}
