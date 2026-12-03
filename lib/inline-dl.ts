// 詳細の画面の項目と値の並び（ds-dl）を、項目と値の組を pairs 個ずつ横に並べる（状態・登録日時・更新日時等を横 1 行に）。
// 縦のスクロールを出さないため（2026-11-30 オーナー。studio#111）。dt と dd の並びは変えないので、項目の探し方（dt の次の dd）は
// そのまま。app/ui.tsx（Client Component のファイル）に置くと、サーバーのページから呼べないため lib に置く。
// noWrap は値を折り返さない（状態・日時のような短い値だけの並び。日時が 2 行に折れて縦が伸びた。2026-12-03 オーナー）。
// 効果のような長い値の並びで折り返さないと、画面の外にはみ出すため、既定では折り返す
export function inlineDl(pairs: number, { noWrap = false } = {}) {
  return {
    gridTemplateColumns: `repeat(${pairs}, max-content minmax(${noWrap ? "max-content" : "0"}, 1fr))`,
    // 横に並べると行が少ないので、上下の余白も詰めて縦を短くする（2026-12-03 オーナー）
    paddingBlock: "var(--space-2)",
  } as const;
}
