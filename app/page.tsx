import { List, ListItem, Text } from "@mantine/core";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { auth } from "@/lib/auth";
import { LogoutButton } from "./logout-button";
import { PageShell, TextLink } from "./ui";

const LINKS = [
  { href: "/cards", label: "カードの一覧" },
  { href: "/creatures/new", label: "Creature を登録" },
  { href: "/items/new", label: "Item を登録" },
  { href: "/spells/new", label: "Spell を登録" },
  { href: "/preset-decks", label: "プリセットデッキの一覧" },
  { href: "/grant-decks", label: "配布デッキの一覧" },
  { href: "/boards", label: "ボードの一覧" },
  { href: "/npc-avatars", label: "NPC のアバターの一覧" },
  { href: "/npc-decks", label: "NPC のデッキの一覧" },
  { href: "/npc-mindsets", label: "NPC の思考パターンの一覧" },
  { href: "/starter-sets", label: "スターターセットの一覧" },
];

export default async function Home() {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) {
    redirect("/login");
  }

  return (
    <PageShell title="studio">
      <Text>
        ログイン中:{" "}
        <span data-testid="operator-email">{session.user.email}</span>
      </Text>
      <List listStyleType="none" spacing="xs">
        {LINKS.map((link) => (
          <ListItem key={link.href}>
            <TextLink href={link.href}>{link.label}</TextLink>
          </ListItem>
        ))}
      </List>
      {/* PageShell の Stack は子を横いっぱいに伸ばすため、ボタンだけの幅にする */}
      <div>
        <LogoutButton />
      </div>
    </PageShell>
  );
}
