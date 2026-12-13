// revision は core の BigInt（対象の最後のイベントの位置。10 進の文字列）。
// number に直さないのは、2^53 を超えると丸まり、届いたかの比べを誤るため。比べるときだけ BigInt にする

// 詳細（read model）の revision が、操作の結果の revision に届いたか
export function revisionReached(current: string, target: string): boolean {
  return BigInt(current) >= BigInt(target);
}

// 隠し項目で送った revision を読む。正誤は core が判定するので、10 進の整数の形だけを確かめる
export function readRevision(
  value: FormDataEntryValue | null,
): string | undefined {
  return typeof value === "string" && /^\d+$/.test(value) ? value : undefined;
}
