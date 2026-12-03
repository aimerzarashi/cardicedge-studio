"use client";

import { Button, Group, Modal, Stack } from "@mantine/core";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  createContext,
  type ReactNode,
  useContext,
  useEffect,
  useState,
} from "react";

// 編集の画面を、今の設定の表示とカテゴリごとの編集ダイアログに分ける（2026-11-30 オーナー。game#130 の形を広げた。studio#111）。
// game の app/rooms/[id]/edit-dialog.tsx と同じ形で、studio では URL で開くダイアログも持つ

// 中のフォームが保存できたときに呼ぶ（閉じる）。続けて決めるダイアログは閉じないので null
const SavedContext = createContext<(() => void) | null>(null);

// 開いている間、背景のスクロールは止めるが、スクロールバーは消さない。消すと body に overflow: hidden とスクロールバーの幅の
// margin を足し、背景が横にずれた（game#130）
const KEEP_SCROLLBAR = { removeScrollBar: false };

function DialogBody({
  closesOnSave,
  close,
  children,
}: {
  closesOnSave: boolean;
  close: () => void;
  children: ReactNode;
}) {
  return (
    <SavedContext value={closesOnSave ? close : null}>
      <Stack>
        {children}
        <Group justify="flex-end">
          <Button variant="default" onClick={close}>
            {closesOnSave ? "やめる" : "閉じる"}
          </Button>
        </Group>
      </Stack>
    </SavedContext>
  );
}

// ボタンで開くダイアログ。閉じると中を外すので、やめたときの入力は残らない
export function EditDialog({
  label,
  title,
  closesOnSave = true,
  size = "md",
  fullScreen = false,
  children,
}: {
  label: string;
  title: string;
  // 画面いっぱいに開く（ボードのレイアウトのように、広い編集の部品を出すとき）
  fullScreen?: boolean;
  // 保存したら閉じるか。続けて決める（複数の保存がある）ダイアログは閉じない
  closesOnSave?: boolean;
  // 中の欄を横に並べて、縦のスクロールを出さない幅にする
  size?: number | string;
  children: ReactNode;
}) {
  const [opened, setOpened] = useState(false);
  const close = () => setOpened(false);
  return (
    <>
      <Button size="xs" variant="default" onClick={() => setOpened(true)}>
        {label}
      </Button>
      <Modal
        opened={opened}
        onClose={close}
        title={title}
        size={size}
        fullScreen={fullScreen}
        // 下の「閉じる」「やめる」と名前で見分けられるようにする
        closeButtonProps={{ "aria-label": "ダイアログを閉じる" }}
        removeScrollProps={KEEP_SCROLLBAR}
      >
        <DialogBody closesOnSave={closesOnSave} close={close}>
          {children}
        </DialogBody>
      </Modal>
    </>
  );
}

// URL で開くダイアログ（?edit=<名前>）。中で探す・ページを送る編集（デッキの入れたカード等）は、絞り込みとページを URL に持つ
// 決まりなので、開いていることも URL に持ち、サーバーで作った中身をそのまま出す。読み直しても同じ状態に戻る。閉じると
// 編集の URL の値（edit・絞り込み・ページ）をすべて外す
export function UrlEditDialog({
  name,
  label,
  title,
  opened,
  closesOnSave = false,
  size = "100%",
  children,
}: {
  name: string;
  label: string;
  title: string;
  // サーバーが URL の edit から決める
  opened: boolean;
  closesOnSave?: boolean;
  size?: number | string;
  children: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const close = () => router.replace(pathname, { scroll: false });
  return (
    <>
      <Button
        component={Link}
        href={`${pathname}?edit=${name}`}
        scroll={false}
        size="xs"
        variant="default"
      >
        {label}
      </Button>
      <Modal
        opened={opened}
        onClose={close}
        title={title}
        size={size}
        closeButtonProps={{ "aria-label": "ダイアログを閉じる" }}
        removeScrollProps={KEEP_SCROLLBAR}
      >
        <DialogBody closesOnSave={closesOnSave} close={close}>
          {children}
        </DialogBody>
      </Modal>
    </>
  );
}

// 送った後の結果に誤りが無ければ、保存できたとしてダイアログを閉じる（ダイアログの外では何もしない）。studio の Server Action は、
// 成功では誤りの項目を持たない結果を返す（誤りは error か、項目ごとの xxxError・行ごとの xxxErrors）。初めの値は送る前なので見ない
export function useCloseOnSaved<State extends object>(
  state: State,
  initial: State,
) {
  const close = useContext(SavedContext);
  useEffect(() => {
    if (state === initial || !close) return;
    const failed = Object.entries(state).some(
      ([key, value]) =>
        /errors?$/i.test(key) &&
        (typeof value === "object" && value !== null
          ? Object.keys(value).length > 0
          : Boolean(value)),
    );
    if (!failed) close();
  }, [state, initial, close]);
}
