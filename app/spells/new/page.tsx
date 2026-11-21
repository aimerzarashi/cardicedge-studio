import { PageShell, TextLink } from "../../ui";
import { RegisterSpellForm } from "./register-spell-form";

export default function NewSpellPage() {
  return (
    <PageShell
      title="Spell を登録"
      links={<TextLink href="/cards">カードの一覧へ</TextLink>}
    >
      <RegisterSpellForm />
    </PageShell>
  );
}
