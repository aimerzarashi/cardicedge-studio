"use client";

import {
  Button,
  Checkbox,
  Fieldset,
  Group,
  NativeSelect,
  SimpleGrid,
  Stack,
  TextInput,
} from "@mantine/core";
import { useActionState, useEffect, useRef, useState } from "react";
import type {
  BoardTileElement,
  CardRarity,
  CreatureElement,
  EffectKind,
  ItemCategory,
} from "@/graphql/graphql";
import {
  CREATURE_ELEMENT_LABELS,
  CREATURE_ELEMENTS,
  LAND_ELEMENT_LABELS,
  PLACEMENT_RESTRICTION_ELEMENTS,
} from "@/lib/creature-element";
import {
  DESTRUCTION_LABELS,
  DESTRUCTIONS,
  EFFECT_CONSTRAINT_LABELS,
  EFFECT_CREATURE_ELEMENTS_LABELS,
  EFFECT_DESTRUCTION_LABELS,
  EFFECT_FIELDS,
  EFFECT_LABELS,
  type EffectField,
  type EffectView,
} from "@/lib/effect";
import { EFFECT_CATEGORIES } from "@/lib/effect-categories";
import { ITEM_CATEGORIES, ITEM_CATEGORY_LABELS } from "@/lib/item-category";
import { RARITIES, RARITY_LABELS } from "@/lib/rarity";
import type { Kept, Notice } from "../../deck-form";
import { useCloseOnSaved } from "../../edit-dialog";
import { SPELL_EFFECT_KINDS } from "../../messages";
import { ErrorText, StatusText } from "../../ui";

// 性能の項目 1 つを変えるフォームの結果。入力した値と誤りは、入力したときの版に結びつける
export type SpecState = Notice &
  Kept & {
    value?: string;
    fieldError?: string;
  };

// 属性のフォームの結果。誤りのときは選んだ属性を残す
export type ElementsState = Notice &
  Kept & {
    elements?: string[];
    fieldError?: string;
  };

// 攻撃力と体力のフォームの結果。2 つを一緒に送るので、入力した値と誤りは項目ごとに持つ
export type StatsState = Notice &
  Kept & {
    attack?: string;
    hitPoints?: string;
    attackError?: string;
    hitPointsError?: string;
  };

// スペルの効果のフォームの結果。誤りのときは選んだ種類と入力した枚数を残す
export type EffectState = Notice &
  Kept & {
    kind?: string;
    value?: string;
    valueError?: string;
    turns?: string;
    turnsError?: string;
  };

// 効果のフォームの結果。誤りのときは選んだ種類と入力した値を残す。値と誤りは欄の名前（`value.ATTACK_MODIFIER`・
// `opponentElements.ATTACK_MULTIPLIER` 等）で持つ
export type EffectsState = Notice &
  Kept & {
    kinds?: string[];
    fields?: Record<string, string>;
    opponentElements?: Partial<Record<EffectKind, string[]>>;
    destructions?: Partial<Record<EffectKind, string[]>>;
    creatureElements?: Partial<Record<EffectKind, string[]>>;
    fieldErrors?: Record<string, string>;
    effectsError?: string;
  };

const initialState: SpecState = {};

type Action = (previous: SpecState, form: FormData) => Promise<SpecState>;

export function CostForm({
  action,
  id,
  revision,
  cost,
}: {
  action: Action;
  id: string;
  revision: string;
  cost: number;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);
  const kept = state.revision === revision ? state : {};

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {/* 版が変わったら入力欄を作り直し、最新の値を入れる（defaultValue は作った後に変えても入力欄に反映されない） */}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          <TextInput
            label="コスト"
            type="number"
            name="cost"
            required
            defaultValue={kept.value ?? cost}
            error={kept.fieldError}
            errorProps={{ id: "cost-error", role: "alert" }}
          />
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              コストを変える
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}

export function RarityForm({
  action,
  id,
  revision,
  rarity,
}: {
  action: Action;
  id: string;
  revision: string;
  rarity: CardRarity;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          <NativeSelect label="希少度" name="rarity" defaultValue={rarity}>
            {RARITIES.map((value) => (
              <option key={value} value={value}>
                {RARITY_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              希少度を変える
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}

export function ElementsForm({
  action,
  id,
  revision,
  elements,
}: {
  action: (previous: ElementsState, form: FormData) => Promise<ElementsState>;
  id: string;
  revision: string;
  elements: CreatureElement[];
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);
  const kept = state.revision === revision ? state : {};
  const checked: string[] = kept.elements ?? elements;

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          <Fieldset
            legend="属性"
            aria-invalid={kept.fieldError ? true : undefined}
            aria-describedby={kept.fieldError ? "elements-error" : undefined}
          >
            <Stack gap="xs">
              {CREATURE_ELEMENTS.map((value) => (
                <Checkbox
                  key={value}
                  name="elements"
                  value={value}
                  label={CREATURE_ELEMENT_LABELS[value]}
                  defaultChecked={checked.includes(value)}
                />
              ))}
            </Stack>
          </Fieldset>
          {kept.fieldError && (
            <ErrorText id="elements-error">{kept.fieldError}</ErrorText>
          )}
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              属性を変える
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}

// 置けない土地の属性をチェックする。チェックなしは制限なし（2026-11-11 オーナー。core#155）。選び方の誤りは画面の操作では起きない
export function PlacementRestrictionsForm({
  action,
  id,
  revision,
  placementRestrictions,
}: {
  action: (previous: Notice, form: FormData) => Promise<Notice>;
  id: string;
  revision: string;
  placementRestrictions: BoardTileElement[];
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          <Fieldset legend="配置制限（チェックした属性の土地には置けない）">
            <Stack gap="xs">
              {PLACEMENT_RESTRICTION_ELEMENTS.map((value) => (
                <Checkbox
                  key={value}
                  name="placementRestrictions"
                  value={value}
                  label={LAND_ELEMENT_LABELS[value]}
                  defaultChecked={placementRestrictions.includes(value)}
                />
              ))}
            </Stack>
          </Fieldset>
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              配置制限を変える
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}

// 持てない分類をチェックする。チェックなしは制限なし（2026-11-11 オーナー。core#154）。選び方の誤りは画面の操作では起きない
export function ItemRestrictionsForm({
  action,
  id,
  revision,
  itemRestrictions,
}: {
  action: (previous: Notice, form: FormData) => Promise<Notice>;
  id: string;
  revision: string;
  itemRestrictions: ItemCategory[];
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          <Fieldset legend="アイテム制限（チェックした分類は持てない）">
            <Stack gap="xs">
              {ITEM_CATEGORIES.map((value) => (
                <Checkbox
                  key={value}
                  name="itemRestrictions"
                  value={value}
                  label={ITEM_CATEGORY_LABELS[value]}
                  defaultChecked={itemRestrictions.includes(value)}
                />
              ))}
            </Stack>
          </Fieldset>
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              アイテム制限を変える
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}

export function StatsForm({
  action,
  id,
  revision,
  attack,
  hitPoints,
}: {
  action: (previous: StatsState, form: FormData) => Promise<StatsState>;
  id: string;
  revision: string;
  attack: number;
  hitPoints: number;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);
  const kept = state.revision === revision ? state : {};

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          <TextInput
            label="AT"
            type="number"
            name="attack"
            required
            defaultValue={kept.attack ?? attack}
            error={kept.attackError}
            errorProps={{ id: "attack-error", role: "alert" }}
          />
          <TextInput
            label="HP"
            type="number"
            name="hitPoints"
            required
            defaultValue={kept.hitPoints ?? hitPoints}
            error={kept.hitPointsError}
            errorProps={{ id: "hit-points-error", role: "alert" }}
          />
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              AT と HP を変える
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}

// 効果は種類を選んでから値を入れる（core の changeSpellEffect。種類ごとに値の意味が違うため、値の欄は 1 つにして選んだ種類の値として送る）。
// 「なし」を選ぶと値は送らない
export function EffectForm({
  action,
  id,
  revision,
  effect,
}: {
  action: (previous: EffectState, form: FormData) => Promise<EffectState>;
  id: string;
  revision: string;
  // 今の効果の種類と値（効果なしは kind が none。ターン数はターンをまたいで効き続ける効果だけ）
  effect: { kind: string; value: number | null; turns: number | null };
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);
  const kept = state.revision === revision ? state : {};
  const kind = kept.kind ?? effect.kind;

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      {/* 送った後にフォームが元に戻るとき、select は最初に描いたときの既定値に戻る（後から defaultValue を変えても効かない）ため、
          選んだ種類も key に入れて作り直す。入れないと、誤りで断られた後に「なし」のまま送ってしまう */}
      <form key={`${revision}:${kind}`} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          <NativeSelect label="効果" name="kind" defaultValue={kind}>
            <option value="none">なし</option>
            {SPELL_EFFECT_KINDS.map((entry) => (
              <option key={entry.kind} value={entry.kind}>
                {entry.label}（{entry.valueLabel}）
              </option>
            ))}
          </NativeSelect>
          <TextInput
            label="値"
            type="number"
            name="value"
            defaultValue={kept.value ?? effect.value ?? 1}
            error={kept.valueError}
            errorProps={{ id: "value-error", role: "alert" }}
          />
          <TextInput
            label="効き続けるターン数（サイコロを複数振る・サイコロの目を固定するだけ）"
            type="number"
            name="turns"
            defaultValue={kept.turns ?? effect.turns ?? 1}
            error={kept.turnsError}
            errorProps={{ id: "turns-error", role: "alert" }}
          />
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              効果を変える
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}

export function CategoryForm({
  action,
  id,
  revision,
  category,
}: {
  action: Action;
  id: string;
  revision: string;
  category: ItemCategory;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <form key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          <NativeSelect label="分類" name="category" defaultValue={category}>
            {ITEM_CATEGORIES.map((value) => (
              <option key={value} value={value}>
                {ITEM_CATEGORY_LABELS[value]}
              </option>
            ))}
          </NativeSelect>
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              分類を変える
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}

// 効果は持てる種類（core の allowedEffectKinds。アイテムは今の分類で、クリーチャーはクリーチャーで持てるもの）のチェックボックスと、
// 種類ごとの値の欄。アイテムとクリーチャーで同じ部品を使う（効果の型を共有しているため。core#178）。1 つの種類は 1 つまで入れる
// （core は同じ種類を重ねて持てるが、見本に重ねるカードが無いため画面では選ばない。重ねるカードを作るときに見直す）
export function EffectsForm({
  action,
  id,
  revision,
  allowedKinds,
  effects,
  category,
}: {
  action: (previous: EffectsState, form: FormData) => Promise<EffectsState>;
  id: string;
  revision: string;
  allowedKinds: EffectKind[];
  effects: EffectView[];
  // 編集するまとまり（lib/effect-categories.ts の label）。ほかのまとまりの今の効果は、見えない欄でそのまま送る（core は効果の
  // 並びをまるごと受け取るため）
  category: string;
}) {
  const [state, formAction, isPending] = useActionState(action, initialState);
  useCloseOnSaved(state, initialState);
  const kept = state.revision === revision ? state : {};
  const kinds: string[] = kept.kinds ?? effects.map(({ kind }) => kind);
  const categoryKinds = (
    EFFECT_CATEGORIES.find(({ label }) => label === category)?.kinds ?? []
  ).filter((kind) => allowedKinds.includes(kind));
  // チェックを入れている効果（欄を入力できるようにする）と、外した回数（欄を作り直して初めの値に戻す）。チェックボックスは
  // 制御しない（ハイドレーションの前に押した値を戻さないため）ので、ハイドレーションの後に実際のチェックを読み直す
  const formRef = useRef<HTMLFormElement>(null);
  const [checked, setChecked] = useState(() => new Set(kinds));
  const [resets, setResets] = useState<Record<string, number>>({});
  useEffect(() => {
    const boxes = formRef.current?.querySelectorAll<HTMLInputElement>(
      'input[name="effects"]',
    );
    if (!boxes) return;
    setChecked(
      new Set([...boxes].filter((box) => box.checked).map((box) => box.value)),
    );
  }, []);
  const toggle = (kind: EffectKind, on: boolean) => {
    setChecked((current) => {
      const next = new Set(current);
      if (on) next.add(kind);
      else next.delete(kind);
      return next;
    });
    if (!on) {
      setResets((current) => ({
        ...current,
        [kind]: (current[kind] ?? 0) + 1,
      }));
    }
  };
  const current = (kind: EffectKind) =>
    effects.find((effect) => effect.kind === kind);
  const enteredValue = (
    kind: EffectKind,
    field: EffectField,
    initial: number,
  ) =>
    kept.fields?.[`${field}.${kind}`] ??
    String(current(kind)?.[field] ?? initial);
  const opponentElements = (kind: EffectKind): string[] =>
    kept.opponentElements?.[kind] ?? current(kind)?.opponentElements ?? [];
  const destructions = (kind: EffectKind): string[] =>
    kept.destructions?.[kind] ?? current(kind)?.destructions ?? [];
  // 持っていない援護は、指定の無い援護（すべての属性）を選んだ状態で出す
  const creatureElements = (kind: EffectKind): string[] =>
    kept.creatureElements?.[kind] ??
    current(kind)?.creatureElements ??
    CREATURE_ELEMENTS;
  // 値の欄の誤りは欄の下に出すので、まとめて出すのは制約・破壊などのチェックボックスの欄の誤りだけ
  const valueFields = new Set(
    allowedKinds.flatMap((kind) =>
      (EFFECT_FIELDS[kind] ?? []).map(({ field }) => `${field}.${kind}`),
    ),
  );
  const errors = Object.entries(kept.fieldErrors ?? {}).filter(
    ([name]) => !valueFields.has(name),
  );

  return (
    <Stack gap="xs">
      {state.status && <StatusText>{state.status}</StatusText>}
      {state.error && <ErrorText>{state.error}</ErrorText>}
      <form ref={formRef} key={revision} action={formAction}>
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="revision" value={revision} />
        <Stack gap="sm">
          {/* 効果はまとまり（AT・HP・戦闘の決まり・ボード・破壊されたとき・援護）ごとのダイアログで変える。効果ごとに、
              チェックボックスのすぐ隣にその効果の値と制約の欄を置く（関わる欄が離れていた。2026-11-30 オーナー。studio#111）。
              欄はチェックを入れたときだけ入力でき、外すと初めの値に戻す */}
          {effects
            .filter((effect) => !categoryKinds.includes(effect.kind))
            .map((effect) => (
              <KeptEffect key={effect.kind} effect={effect} />
            ))}
          <SimpleGrid
            cols={{ base: 1, sm: 2 }}
            spacing="md"
            role="group"
            aria-label={`効果（${category}）`}
            aria-invalid={kept.effectsError ? true : undefined}
            aria-describedby={kept.effectsError ? "effects-error" : undefined}
          >
            {categoryKinds.map((kind) => (
              <EffectRow
                key={kind}
                kind={kind}
                checked={checked.has(kind)}
                fresh={(resets[kind] ?? 0) > 0}
                resetKey={resets[kind] ?? 0}
                onToggle={toggle}
                enteredValue={enteredValue}
                opponentElements={opponentElements}
                destructions={destructions}
                creatureElements={creatureElements}
                fieldErrors={kept.fieldErrors ?? {}}
              />
            ))}
          </SimpleGrid>
          {kept.effectsError && (
            <ErrorText id="effects-error">{kept.effectsError}</ErrorText>
          )}
          {errors.map(([name, message]) => (
            <ErrorText key={name} id={`${name}-error`}>
              {message}
            </ErrorText>
          ))}
          <div>
            <Button type="submit" variant="filled" loading={isPending}>
              効果を変える
            </Button>
          </div>
        </Stack>
      </form>
    </Stack>
  );
}

// 効果 1 つ分の行。チェックボックスのすぐ隣に、その効果の値の欄と制約の欄を置く。欄はチェックを入れたときだけ入力でき、外したら
// （resetKey が変わったら）作り直して初めの値に戻す（fresh。持っていない効果を新しく選んだときと同じ値）
function EffectRow({
  kind,
  checked,
  fresh,
  resetKey,
  onToggle,
  enteredValue,
  opponentElements,
  destructions,
  creatureElements,
  fieldErrors,
}: {
  kind: EffectKind;
  checked: boolean;
  fresh: boolean;
  resetKey: number;
  onToggle: (kind: EffectKind, on: boolean) => void;
  enteredValue: (
    kind: EffectKind,
    field: EffectField,
    initial: number,
  ) => string;
  opponentElements: (kind: EffectKind) => string[];
  destructions: (kind: EffectKind) => string[];
  creatureElements: (kind: EffectKind) => string[];
  fieldErrors: Record<string, string>;
}) {
  const disabled = !checked;
  const constraintGroups = [
    {
      legend: EFFECT_CONSTRAINT_LABELS[kind],
      name: `opponentElements.${kind}`,
      options: CREATURE_ELEMENTS.map((value) => ({
        value,
        label: CREATURE_ELEMENT_LABELS[value],
      })),
      selected: fresh ? [] : opponentElements(kind),
    },
    {
      legend: EFFECT_DESTRUCTION_LABELS[kind],
      name: `destructions.${kind}`,
      options: DESTRUCTIONS.map((value) => ({
        value,
        label: DESTRUCTION_LABELS[value],
      })),
      selected: fresh ? [] : destructions(kind),
    },
    {
      legend: EFFECT_CREATURE_ELEMENTS_LABELS[kind],
      name: `creatureElements.${kind}`,
      options: CREATURE_ELEMENTS.map((value) => ({
        value,
        label: CREATURE_ELEMENT_LABELS[value],
      })),
      // 新しく選んだ援護は、指定の無い援護（すべての属性）
      selected: fresh ? CREATURE_ELEMENTS : creatureElements(kind),
    },
  ].filter((group) => group.legend !== undefined);
  return (
    <Stack gap={4} data-effect={kind}>
      <Checkbox
        name="effects"
        value={kind}
        label={EFFECT_LABELS[kind]}
        defaultChecked={checked}
        onChange={(event) => onToggle(kind, event.currentTarget.checked)}
      />
      {((EFFECT_FIELDS[kind] ?? []).length > 0 ||
        constraintGroups.length > 0) && (
        <Group gap="sm" align="flex-end" pl={32} key={resetKey}>
          {(EFFECT_FIELDS[kind] ?? []).map(({ field, label, initial }) => {
            const name = `${field}.${kind}`;
            return (
              <TextInput
                key={name}
                label={label}
                type="number"
                name={name}
                w={170}
                disabled={disabled}
                defaultValue={
                  fresh ? String(initial) : enteredValue(kind, field, initial)
                }
                error={fieldErrors[name]}
                errorProps={{ id: `${name}-error`, role: "alert" }}
              />
            );
          })}
          {constraintGroups.map((group) => {
            const error = fieldErrors[group.name];
            return (
              <Fieldset
                key={group.name}
                legend={group.legend}
                disabled={disabled}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${group.name}-error` : undefined}
              >
                <Group gap="sm">
                  {group.options.map((option) => (
                    <Checkbox
                      key={option.value}
                      name={group.name}
                      value={option.value}
                      label={option.label}
                      defaultChecked={group.selected.includes(option.value)}
                    />
                  ))}
                </Group>
              </Fieldset>
            );
          })}
        </Group>
      )}
    </Stack>
  );
}

// ほかのまとまりの今の効果を、そのまま送る見えない欄（core は効果の並びをまるごと受け取るため、変えないまとまりも送る）
function KeptEffect({ effect }: { effect: EffectView }) {
  const { kind } = effect;
  return (
    <>
      <input type="hidden" name="effects" value={kind} />
      {(EFFECT_FIELDS[kind] ?? []).map(({ field }) => (
        <input
          key={field}
          type="hidden"
          name={`${field}.${kind}`}
          value={String(effect[field] ?? "")}
        />
      ))}
      {(effect.opponentElements ?? []).map((value) => (
        <input
          key={`o-${value}`}
          type="hidden"
          name={`opponentElements.${kind}`}
          value={value}
        />
      ))}
      {(effect.destructions ?? []).map((value) => (
        <input
          key={`d-${value}`}
          type="hidden"
          name={`destructions.${kind}`}
          value={value}
        />
      ))}
      {(effect.creatureElements ?? []).map((value) => (
        <input
          key={`c-${value}`}
          type="hidden"
          name={`creatureElements.${kind}`}
          value={value}
        />
      ))}
    </>
  );
}
