import { Text } from "@mantine/core";
import { PageShell, TextLink } from "../../ui";
import { RegisterPresetDeckForm } from "./register-preset-deck-form";

export default function NewPresetDeckPage() {
  return (
    <PageShell
      title="プリセットデッキを登録"
      size="sm"
      links={<TextLink href="/preset-decks">プリセットデッキの一覧へ</TextLink>}
    >
      <Text>
        名前を決めて登録し、カードは登録した後の詳細の画面で入れます。
      </Text>
      <RegisterPresetDeckForm />
    </PageShell>
  );
}
