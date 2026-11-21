import { PageShell, TextLink } from "../../ui";
import { RegisterStarterSetForm } from "./register-starter-set-form";

export default function NewStarterSetPage() {
  return (
    <PageShell
      title="スターターセットを登録"
      links={<TextLink href="/starter-sets">スターターセットの一覧へ</TextLink>}
    >
      <RegisterStarterSetForm />
    </PageShell>
  );
}
