import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { describe, it } from "node:test";
import { EFFECT_CATEGORIES } from "../../lib/effect-categories.ts";

// studio 用のスキーマにある効果の種類（enum EffectKind）
function schemaEffectKinds(): string[] {
  const schema = readFileSync(
    new URL("../../graphql/schema.graphql", import.meta.url),
    "utf8",
  );
  const body = schema.match(/^enum EffectKind \{([\s\S]*?)^\}/m)?.[1] ?? "";
  return [...body.matchAll(/^\s+([A-Z_]+)\s*$/gm)].map(
    (match) => match[1] ?? "",
  );
}

describe("EFFECT_CATEGORIES", () => {
  it("puts_every_effect_kind_into_exactly_one_category", () => {
    const listed = EFFECT_CATEGORIES.flatMap(({ kinds }) => kinds);
    assert.deepEqual([...listed].sort(), schemaEffectKinds().sort());
  });
});
