import { Text } from "@mantine/core";
import { PageShell, TextLink } from "../../ui";
import { RegisterNpcMindsetForm } from "./register-npc-mindset-form";

export default function NewNpcMindsetPage() {
  return (
    <PageShell
      title="NPC の思考パターンを登録"
      links={
        <TextLink href="/npc-mindsets">NPC の思考パターンの一覧へ</TextLink>
      }
    >
      <Text>名前を決めて登録し、重みは登録した後の詳細の画面で入れます。</Text>
      <RegisterNpcMindsetForm />
    </PageShell>
  );
}
