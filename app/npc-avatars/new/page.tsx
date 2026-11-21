import { PageShell, TextLink } from "../../ui";
import { RegisterNpcAvatarForm } from "./register-npc-avatar-form";

export default function NewNpcAvatarPage() {
  return (
    <PageShell
      title="NPC のアバターを登録"
      links={<TextLink href="/npc-avatars">NPC のアバターの一覧へ</TextLink>}
    >
      <RegisterNpcAvatarForm />
    </PageShell>
  );
}
