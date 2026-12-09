import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readRevision, revisionReached } from "./revision.ts";

describe("revisionReached", () => {
  it("同じか大きければ届いている", () => {
    assert.equal(revisionReached("5", "5"), true);
    assert.equal(revisionReached("6", "5"), true);
  });

  it("小さければ届いていない", () => {
    assert.equal(revisionReached("4", "5"), false);
  });

  it("桁数の違う値を、文字列の並びでなく数の大小で比べる", () => {
    assert.equal(revisionReached("10", "9"), true);
    assert.equal(revisionReached("9", "10"), false);
  });

  it("2^53 を超える値も丸めずに比べる", () => {
    assert.equal(revisionReached("9007199254740993", "9007199254740992"), true);
    assert.equal(
      revisionReached("9007199254740992", "9007199254740993"),
      false,
    );
  });
});

describe("readRevision", () => {
  it("10 進の整数の文字列はそのまま返す", () => {
    assert.equal(readRevision("9007199254740993"), "9007199254740993");
  });

  it("整数の形でなければ undefined", () => {
    assert.equal(readRevision(null), undefined);
    assert.equal(readRevision(""), undefined);
    assert.equal(readRevision("1.5"), undefined);
    assert.equal(readRevision("-1"), undefined);
    assert.equal(readRevision("abc"), undefined);
  });
});
