"use client";

import {
  Anchor,
  type AnchorProps,
  Button,
  type ButtonProps,
  Container,
  Group,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import Link from "next/link";
import type { ComponentProps, ReactNode } from "react";

// ページの枠。見出しのすぐ下に、ほかの画面へ移るリンクを置く（中身が伸びても位置が変わらないため。studio#67）。
// game の app/ui.tsx と同じ形
export function PageShell({
  title,
  titleTestId,
  links,
  size = "lg",
  children,
}: {
  title: ReactNode;
  titleTestId?: string;
  links?: ReactNode;
  size?: "xs" | "sm" | "md" | "lg" | "xl";
  children?: ReactNode;
}) {
  return (
    <Container component="main" size={size} py="xl" w="100%">
      <Stack gap="lg">
        <Title order={1} data-testid={titleTestId}>
          {title}
        </Title>
        {links && <Group gap="md">{links}</Group>}
        {children}
      </Stack>
    </Container>
  );
}

// 主役の操作（公開する等）は honey の塗り、取り消せない操作（使用不可にする等）は danger の塗りに paper-raised の文字（ds.css の ds-btn-danger）
export const BUTTON_TONES = {
  primary: { variant: "filled" },
  danger: { variant: "filled", color: "danger", className: "ds-btn-danger" },
} as const;
export type ButtonTone = keyof typeof BUTTON_TONES;

// next/link の移り方のまま、テーマの Button の見た目にする。
// Server Component から `component={Link}` を渡すと関数を Client Component に渡すことになり誤りになるため、ここで包む
export function LinkButton(
  props: ButtonProps & Omit<ComponentProps<typeof Link>, "color" | "style">,
) {
  return <Button component={Link} variant="default" {...props} />;
}

// next/link の移り方のまま、テーマの Anchor の見た目にする（理由は LinkButton と同じ）
export function TextLink(
  props: AnchorProps & Omit<ComponentProps<typeof Link>, "color" | "style">,
) {
  return <Anchor component={Link} {...props} />;
}

// 想定内の誤り（role="alert"）。danger は文字にだけ使う（デザインシステムの「色」）
export function ErrorText({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <Text id={id} role="alert" c="var(--danger)" fw={700}>
      {children}
    </Text>
  );
}

// 知らせ（role="status"）
export function StatusText({ children }: { children: ReactNode }) {
  return (
    <Text role="status" fw={700}>
      {children}
    </Text>
  );
}

// 区切りの見出し（heading-2）
export function SectionTitle({
  id,
  children,
}: {
  id?: string;
  children: ReactNode;
}) {
  return (
    <Title order={2} id={id}>
      {children}
    </Title>
  );
}
