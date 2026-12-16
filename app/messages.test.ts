import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  boardPublishProblemMessage,
  boardRuleErrorMessage,
  cardErrorMessage,
  elementsErrorMessage,
  NAME_ALREADY_IN_USE,
  nameErrorMessage,
  npcAvatarMindsetErrorMessage,
  RULE_LABELS,
  ruleStep,
  spellEffectLabel,
  spellEffectValue,
  starterSetItemErrorMessage,
  starterSetLimitReachedMessage,
  statsErrorMessage,
  weightErrorMessage,
} from "./messages.ts";

describe("nameErrorMessage", () => {
  it("名前が空白だけのときは、名前の入力を促す", () => {
    assert.equal(
      nameErrorMessage([{ __typename: "FieldRequired" }]),
      "名前を入力してください",
    );
  });

  it("長すぎるときは、core が返した上限を文言に入れる", () => {
    assert.equal(
      nameErrorMessage([{ __typename: "FieldTooLong", max: 50 }]),
      "名前は 50 文字以内で入力してください",
    );
  });

  it("誤りが複数あるときは「。」でつなぐ", () => {
    assert.equal(
      nameErrorMessage([
        { __typename: "FieldRequired" },
        { __typename: "FieldTooLong", max: 50 },
      ]),
      "名前を入力してください。名前は 50 文字以内で入力してください",
    );
  });
});

describe("NAME_ALREADY_IN_USE", () => {
  it("全角・半角や大文字・小文字の違いも同じ名前とみなすことを伝える", () => {
    assert.match(NAME_ALREADY_IN_USE, /^この名前はすでに使われています/);
    assert.match(NAME_ALREADY_IN_USE, /全角・半角や大文字・小文字の違い/);
  });
});

describe("boardPublishProblemMessage（公開できない理由の文言）", () => {
  const at = (n: number) =>
    Array.from({ length: n }, (_, i) => ({ x: i, y: 0 }));

  it("拠点が 0 のときは、ちょうど 1 つ置くよう伝える", () => {
    assert.equal(
      boardPublishProblemMessage({
        __typename: "BaseCountProblem",
        positions: [],
      }),
      "拠点がありません。ちょうど 1 つ置いてください",
    );
  });

  it("拠点が複数のときは、数を言ってちょうど 1 つにするよう伝える", () => {
    assert.equal(
      boardPublishProblemMessage({
        __typename: "BaseCountProblem",
        positions: at(2),
      }),
      "拠点が 2 つあります。ちょうど 1 つにしてください",
    );
  });

  it("チェックポイントが無いときは、1 つ以上置くよう伝える", () => {
    assert.equal(
      boardPublishProblemMessage({ __typename: "NoCheckpointProblem" }),
      "チェックポイントがありません。1 つ以上置いてください",
    );
  });

  it("行けないマスは、座標の羅列でなく数で言う", () => {
    const message = boardPublishProblemMessage({
      __typename: "UnreachableTilesProblem",
      positions: at(2),
    });

    assert.equal(message, "拠点から行けないマスが 2 つあります");
    assert.doesNotMatch(message, /\(\d+, \d+\)/);
  });

  it("相手のいない転送円・橋は、数を言って対にするか消すよう伝える", () => {
    assert.equal(
      boardPublishProblemMessage({
        __typename: "UnpairedTilesProblem",
        positions: at(1),
      }),
      "相手のいない転送円・橋が 1 つあります。対にするか、消してください",
    );
  });
});

describe("boardRuleErrorMessage", () => {
  it("下限を割ったときは、core が返した下限を文言に入れる", () => {
    assert.equal(
      boardRuleErrorMessage({
        __typename: "FieldTooSmall",
        field: "roundLimit",
        min: 1,
      }),
      "ラウンドの上限は 1 以上にしてください",
    );
  });

  it("目標の魔力が開始時の魔力以下のときは、比べる相手の項目名から文言を作る", () => {
    assert.equal(
      boardRuleErrorMessage({
        __typename: "FieldNotGreaterThan",
        field: "targetMagic",
        than: "startingMagic",
      }),
      "目標の魔力は開始時の魔力より大きくしてください",
    );
  });

  it("サイコロの目の最大が最小以下のときは、比べる相手の項目名から文言を作る", () => {
    assert.equal(
      boardRuleErrorMessage({
        __typename: "FieldNotGreaterThan",
        field: "diceMax",
        than: "diceMin",
      }),
      "サイコロの目（最大）はサイコロの目（最小）より大きくしてください",
    );
  });

  it("知らない型のときは、項目の入力が正しくないことを伝える", () => {
    assert.equal(
      boardRuleErrorMessage({ __typename: "Other", field: "diceMin" }),
      "サイコロの目（最小）の入力が正しくありません",
    );
  });
});

describe("ruleStep", () => {
  it("魔力は 100 刻み、ラウンドの上限とサイコロの目は 1 刻みにする", () => {
    assert.deepEqual(
      Object.fromEntries(
        (Object.keys(RULE_LABELS) as (keyof typeof RULE_LABELS)[]).map(
          (field) => [field, ruleStep(field)],
        ),
      ),
      {
        targetMagic: 100,
        startingMagic: 100,
        lapBonus: 100,
        checkpointBonus: 100,
        roundLimit: 1,
        diceMin: 1,
        diceMax: 1,
        baseLandValue: 1,
        lapBonusPerTerritory: 10,
      },
    );
  });
});

describe("スターターセットの文言", () => {
  it("公開中の上限は、core が返した数を文言に入れる", () => {
    assert.equal(
      starterSetLimitReachedMessage(1),
      "公開中のスターターセットは 1 個までです。今のものを使用不可にすると公開できます",
    );
  });

  it("指定するものの呼び方を、誤りの文言に入れる", () => {
    assert.equal(
      starterSetItemErrorMessage(
        [{ __typename: "FieldUnavailable" }],
        "ボード",
      ),
      "公開中でないボードは割り当てられません",
    );
    assert.equal(
      starterSetItemErrorMessage(
        [{ __typename: "FieldDuplicated" }, { __typename: "FieldNotFound" }],
        "デッキ",
      ),
      "同じデッキが 2 回入っています。このデッキは見つかりません",
    );
    assert.equal(
      starterSetItemErrorMessage([{ __typename: "FieldDuplicated" }], "NPC"),
      "同じ NPC が 2 回入っています",
    );
  });
});

describe("クリーチャーの性能の文言", () => {
  it("属性を 1 つも選ばないと、選ぶよう促す", () => {
    assert.equal(
      elementsErrorMessage({ __typename: "FieldRequired", field: "elements" }),
      "属性を 1 つ以上選んでください",
    );
  });

  it("属性の組み合わせの誤りは、組み合わせにできないと伝える", () => {
    assert.equal(
      elementsErrorMessage({
        __typename: "FieldInvalidFormat",
        field: "elements",
      }),
      "この属性の組み合わせにはできません",
    );
  });

  it("攻撃力と体力の下限の誤りは、core が返した field と下限で項目ごとに出す", () => {
    assert.equal(
      statsErrorMessage({
        __typename: "FieldTooSmall",
        field: "attack",
        min: 0,
      }),
      "ATは 0 以上にしてください",
    );
    assert.equal(
      statsErrorMessage({
        __typename: "FieldTooSmall",
        field: "hitPoints",
        min: 1,
      }),
      "HPは 1 以上にしてください",
    );
  });
});

describe("スペルの効果の文言", () => {
  it("効果の種類ごとに、core が返した値で言う", () => {
    assert.equal(
      spellEffectLabel({ __typename: "DrawCardsSpellEffect", count: 2 }),
      "カードを 2 枚引く",
    );
  });

  it("効果なし（null）は「なし」と出す", () => {
    assert.equal(spellEffectLabel(null), "なし");
  });

  it("魔力を得る・サイコロを複数振るも、core が返した値で言う", () => {
    assert.equal(
      spellEffectLabel({ __typename: "GainMagicSpellEffect", perLap: 100 }),
      "（周回数 + 1）× 100 の魔力を得る",
    );
    assert.equal(
      spellEffectLabel({
        __typename: "MultipleDiceSpellEffect",
        count: 2,
        turns: 1,
      }),
      "対象のサイコロを 2 個同時に振る（1 ターン）",
    );
  });

  it("フォームに入れる種類と値を、core が返した型から読む", () => {
    assert.deepEqual(spellEffectValue(null), {
      kind: "none",
      value: null,
      turns: null,
    });
    assert.deepEqual(
      spellEffectValue({ __typename: "GainMagicSpellEffect", perLap: 100 }),
      { kind: "gainMagic", value: 100, turns: null },
    );
    assert.deepEqual(
      spellEffectValue({
        __typename: "MultipleDiceSpellEffect",
        count: 2,
        turns: 3,
      }),
      { kind: "multipleDice", value: 2, turns: 3 },
    );
    assert.deepEqual(
      spellEffectValue({
        __typename: "FixedDiceSpellEffect",
        value: 6,
        turns: 1,
      }),
      { kind: "fixedDice", value: 6, turns: 1 },
    );
    assert.equal(
      spellEffectLabel({
        __typename: "FixedDiceSpellEffect",
        value: 6,
        turns: 1,
      }),
      "対象のサイコロの目を 6 に固定する（1 ターン）",
    );
    assert.deepEqual(
      spellEffectValue({ __typename: "DamageSpellEffect", amount: 20 }),
      { kind: "damage", value: 20, turns: null },
    );
    assert.equal(
      spellEffectLabel({ __typename: "DamageSpellEffect", amount: 20 }),
      "対象のクリーチャーに 20 ダメージ",
    );
  });

  it("引く枚数の下限の誤りは、core が返した field と下限で出す", () => {
    assert.equal(
      statsErrorMessage({
        __typename: "FieldTooSmall",
        field: "effect.drawCards.count",
        min: 1,
      }),
      "引く枚数は 1 以上にしてください",
    );
  });
});

describe("weightErrorMessage", () => {
  it("範囲外のときは、core が返した範囲を文言に入れる", () => {
    assert.equal(
      weightErrorMessage({ __typename: "FieldOutOfRange", min: 0, max: 100 }),
      "重みは 0〜100 の整数にしてください",
    );
  });
});

describe("cardErrorMessage", () => {
  it("公開中でないカードは、新しく入れられないと知らせる", () => {
    assert.equal(
      cardErrorMessage({ __typename: "FieldUnavailable" }),
      "公開中でないカードは新しく入れられません",
    );
  });
});

describe("npcAvatarMindsetErrorMessage", () => {
  it("公開中でない思考パターンは、割り当てられないと知らせる", () => {
    assert.equal(
      npcAvatarMindsetErrorMessage([{ __typename: "FieldUnavailable" }]),
      "公開中でない思考パターンは割り当てられません",
    );
  });
});
