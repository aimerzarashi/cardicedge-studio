import { PageShell, TextLink } from "../../ui";
import { RegisterCreatureForm } from "./register-creature-form";

export default function NewCreaturePage() {
  return (
    <PageShell
      title="Creature を登録"
      links={<TextLink href="/cards">カードの一覧へ</TextLink>}
    >
      <RegisterCreatureForm />
    </PageShell>
  );
}
