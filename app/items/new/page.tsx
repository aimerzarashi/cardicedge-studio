import { PageShell, TextLink } from "../../ui";
import { RegisterItemForm } from "./register-item-form";

export default function NewItemPage() {
  return (
    <PageShell
      title="Item を登録"
      links={<TextLink href="/cards">カードの一覧へ</TextLink>}
    >
      <RegisterItemForm />
    </PageShell>
  );
}
