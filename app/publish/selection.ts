import type { MasterKind, Publication } from "@/graphql/graphql";
import { isMasterKind } from "../../lib/master-kind.ts";

export type SelectedMaster = {
  kind: MasterKind;
  id: string;
  revision: string;
};

// 行の鍵。公開用の ID は種類をまたいで一意だが、core の入力と同じく種類と組にする
export function masterKey(master: { kind: MasterKind; id: string }): string {
  return `${master.kind}:${master.id}`;
}

// 選んだ行を、画面で見た revision と一緒にフォームの 1 つの値で送る（別々の隠し項目にすると、選んだ行だけの組にできないため）
export function masterField(master: SelectedMaster): string {
  return `${masterKey(master)}:${master.revision}`;
}

// 形の違う値が 1 つでもあれば undefined（一部だけを公開しない）
export function parseMasters(
  values: FormDataEntryValue[],
): SelectedMaster[] | undefined {
  const masters: SelectedMaster[] = [];
  for (const value of values) {
    if (typeof value !== "string") {
      return undefined;
    }
    const [kind, id, revision, ...rest] = value.split(":");
    if (
      !isMasterKind(kind) ||
      !/^[0-9a-f-]{36}$/i.test(id ?? "") ||
      !/^\d+$/.test(revision ?? "") ||
      rest.length > 0
    ) {
      return undefined;
    }
    masters.push({ kind, id, revision });
  }
  return masters;
}

// 公開済みのものは、公開し直しても同じ内容の Snapshot が増えるだけなので選べない
export function isPublishable(candidate: {
  publication: Publication;
}): boolean {
  return candidate.publication !== "PUBLISHED";
}

// 選んだものを、一覧に見えているものと、絞り込みで隠れているものに分けて数える。公開するのは見えているものだけ。
// 絞り込んでいないのに一覧に無いものは、ほかの画面で公開・削除されたものなので、隠れているとは数えない。
// 選んだ後にほかの画面で公開され、公開済みとして見えているものは、どちらにも数えない
export function countSelected(
  selected: ReadonlySet<string>,
  candidates: { kind: MasterKind; id: string; publication: Publication }[],
  filtered: boolean,
): { visible: number; hidden: number } {
  const shown = candidates.filter((candidate) =>
    selected.has(masterKey(candidate)),
  );
  return {
    visible: shown.filter(isPublishable).length,
    hidden: filtered ? selected.size - shown.length : 0,
  };
}
