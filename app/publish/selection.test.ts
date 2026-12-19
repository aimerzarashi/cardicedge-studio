import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  countSelected,
  masterField,
  masterKey,
  parseMasters,
} from "./selection.ts";

const id = "0199c2a4-0000-7000-8000-000000000001";

describe("parseMasters", () => {
  it("画面が送る値を、種類・ID・revision の組に戻す", () => {
    const master = { kind: "CARD", id, revision: "42" } as const;
    assert.deepEqual(parseMasters([masterField(master)]), [master]);
  });

  it("1 つも選んでいなければ、空の一覧になる", () => {
    assert.deepEqual(parseMasters([]), []);
  });

  for (const [condition, value] of [
    ["知らない種類", `UNKNOWN:${id}:42`],
    ["形の違う ID", "CARD:abc:42"],
    ["数字でない revision", `CARD:${id}:x`],
    ["足りない項目", `CARD:${id}`],
    ["余分な項目", `CARD:${id}:42:1`],
  ]) {
    it(`${condition}が 1 つでもあれば、ほかが正しくても何も返さない`, () => {
      assert.equal(parseMasters([`CARD:${id}:42`, value]), undefined);
    });
  }
});

describe("countSelected", () => {
  const shown = { kind: "CARD", id, publication: "CHANGED" } as const;
  const other = {
    kind: "BOARD",
    id: "0199c2a4-0000-7000-8000-000000000002",
  } as const;
  const selected = new Set([masterKey(shown), masterKey(other)]);

  it("絞り込んでいれば、一覧に無いものを隠れているものとして数える", () => {
    assert.deepEqual(countSelected(selected, [shown], true), {
      visible: 1,
      hidden: 1,
    });
  });

  it("選んだ後に公開済みになって見えているものは、選んでいるとも隠れているとも数えない", () => {
    const published = { ...shown, publication: "PUBLISHED" } as const;
    assert.deepEqual(
      countSelected(new Set([masterKey(shown)]), [published], true),
      { visible: 0, hidden: 0 },
    );
  });

  it("絞り込んでいなければ、一覧から消えたものは数えない", () => {
    assert.deepEqual(countSelected(selected, [shown], false), {
      visible: 1,
      hidden: 0,
    });
  });
});
