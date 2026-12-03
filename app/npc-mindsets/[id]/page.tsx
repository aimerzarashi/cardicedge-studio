import {
  Grid,
  GridCol,
  Group,
  Paper,
  SimpleGrid,
  Stack,
  Text,
} from "@mantine/core";
import { graphql } from "@/graphql";
import { callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { inlineDl } from "@/lib/inline-dl";
import { STATUS_LABELS } from "@/lib/status";
import { DeleteDeck } from "../../delete-deck";
import { EditDialog } from "../../edit-dialog";
import { RenameDeckForm } from "../../rename-deck-form";
import { StatusButton } from "../../status-button";
import { ErrorText, PageShell, SectionTitle, TextLink } from "../../ui";
import {
  CRITERION_DESCRIPTIONS,
  CRITERION_LABELS,
  MATCH_ACTION_LABELS,
} from "../labels";
import { WeightsForm } from "../weights-form";
import {
  deleteNpcMindset,
  publishNpcMindset,
  renameNpcMindset,
  retireNpcMindset,
  setNpcMindsetActionWeights,
  setNpcMindsetCriterionWeights,
} from "./actions";

const npcMindsetQuery = graphql(`
  query NpcMindset($id: UUID!) {
    npcMindset(id: $id) {
      __typename
      ... on NpcMindset {
        id
        name
        status
        actionWeights {
          action
          weight
        }
        criterionWeights {
          criterion
          weight
        }
        revision
        registeredAt
        updatedAt
      }
    }
  }
`);

// 形の違う ID を core に渡すと GraphQL の誤りになり、想定外として扱われるため、形だけを確かめる
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function NotFound() {
  return (
    <PageShell
      title="NPC の思考パターン"
      links={
        <TextLink href="/npc-mindsets">NPC の思考パターンの一覧へ</TextLink>
      }
    >
      <ErrorText>この NPC の思考パターンは見つかりません</ErrorText>
    </PageShell>
  );
}

export default async function NpcMindsetPage({
  params,
}: PageProps<"/npc-mindsets/[id]">) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return <NotFound />;
  }

  const result = await callCore(npcMindsetQuery, { id });
  if (!result.ok) {
    return (
      <PageShell title="NPC の思考パターン">
        <ErrorText>
          core に接続できません。時間をおいて再読み込みしてください。{" "}
          <TextLink href={`/npc-mindsets/${id}`}>再読み込み</TextLink>
        </ErrorText>
      </PageShell>
    );
  }
  const mindset = result.data.npcMindset;
  switch (mindset.__typename) {
    case "ForbiddenError":
      return (
        <PageShell title="NPC の思考パターン">
          <ErrorText>この操作をする権限がありません</ErrorText>
        </PageShell>
      );
    case "NpcMindsetNotFoundError":
      return <NotFound />;
    case "NpcMindset":
      break;
  }

  // 並びは core が返した順（定義の順）のまま
  const actionRows = mindset.actionWeights.map(({ action, weight }) => ({
    key: action,
    label: MATCH_ACTION_LABELS[action],
    weight,
  }));
  const criterionRows = mindset.criterionWeights.map(
    ({ criterion, weight }) => ({
      key: criterion,
      label: CRITERION_LABELS[criterion],
      description: CRITERION_DESCRIPTIONS[criterion],
      weight,
    }),
  );
  const isDraft = mindset.status === "DRAFT";

  // 最初は今の設定だけを見せ、変えるのはカテゴリごとの「〜を編集する」から開くダイアログ（2026-11-30 オーナー。game#130 の形を
  // 広げた。studio#111）。公開・使用不可・削除は状態の行にまとめる
  return (
    <PageShell
      title={mindset.name}
      titleAside={
        isDraft && (
          <EditDialog label="名前を編集する" title="名前">
            <RenameDeckForm
              action={renameNpcMindset}
              id={mindset.id}
              revision={mindset.revision}
              name={mindset.name}
            />
          </EditDialog>
        )
      }
      links={
        <TextLink href="/npc-mindsets">NPC の思考パターンの一覧へ</TextLink>
      }
    >
      {/* 状態・登録日時・更新日時は横 1 行にまとめ、縦のスクロールを出さない（2026-11-30 オーナー。studio#111） */}
      <dl className="ds-dl" style={inlineDl(3, { noWrap: true })}>
        <dt>状態</dt>
        <dd>{STATUS_LABELS[mindset.status]}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(mindset.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(mindset.updatedAt))}</dd>
      </dl>

      <Group gap="md" align="flex-start" aria-label="状態の操作" role="group">
        {mindset.status === "PUBLISHED" ? (
          <StatusButton
            action={retireNpcMindset}
            label="使用不可にする"
            tone="danger"
            id={mindset.id}
            revision={mindset.revision}
          />
        ) : (
          <StatusButton
            action={publishNpcMindset}
            label="公開する"
            id={mindset.id}
            revision={mindset.revision}
          />
        )}
        {isDraft && (
          <DeleteDeck
            action={deleteNpcMindset}
            id={mindset.id}
            revision={mindset.revision}
            name={mindset.name}
          />
        )}
      </Group>
      {!isDraft && (
        <Text>公開中・使用不可の NPC の思考パターンは変えられません</Text>
      )}

      {/* 行動の種類（19）は広い左の列に 4 列で、採点基準（3）は右の細い列に並べる */}
      <Grid gap="xl" align="flex-start">
        <GridCol span={{ base: 12, md: 8 }}>
          <Stack
            component="section"
            gap="sm"
            aria-labelledby="action-weights-heading"
          >
            <Group gap="md">
              <SectionTitle id="action-weights-heading">
                行動の種類ごとの重み
              </SectionTitle>
              {isDraft && (
                <EditDialog
                  label="行動の種類ごとの重みを編集する"
                  title="行動の種類ごとの重み"
                  size={1100}
                >
                  <WeightsForm
                    action={setNpcMindsetActionWeights}
                    id={mindset.id}
                    revision={mindset.revision}
                    idPrefix="action-weight"
                    rows={actionRows}
                    submitLabel="行動の種類の重みを保存する"
                  />
                </EditDialog>
              )}
            </Group>
            <Text>点を付けない段階（引く・捨てる・振る前）で使います。</Text>
            <WeightGrid label="行動の種類ごとの重み" rows={actionRows} />
          </Stack>
        </GridCol>
        <GridCol span={{ base: 12, md: 4 }}>
          <Stack
            component="section"
            gap="sm"
            aria-labelledby="criterion-weights-heading"
          >
            <Group gap="md">
              <SectionTitle id="criterion-weights-heading">
                採点基準ごとの重み
              </SectionTitle>
              {isDraft && (
                <EditDialog
                  label="採点基準ごとの重みを編集する"
                  title="採点基準ごとの重み"
                  size={1100}
                >
                  <WeightsForm
                    action={setNpcMindsetCriterionWeights}
                    id={mindset.id}
                    revision={mindset.revision}
                    idPrefix="criterion-weight"
                    rows={criterionRows}
                    submitLabel="採点基準の重みを保存する"
                  />
                </EditDialog>
              )}
            </Group>
            <WeightGrid
              label="採点基準ごとの重み"
              rows={criterionRows}
              columns={1}
            />
          </Stack>
        </GridCol>
      </Grid>
    </PageShell>
  );
}

// 重みの表示。編集のダイアログ（WeightsForm）と同じ 4 列・同じ順に、ラベルの下に値を並べる（2026-11-30 オーナー。studio#111）。
// ラベルと値の間に空白を置き、文としても「カードを引く 1」と読めるようにする
function WeightGrid({
  label,
  rows,
  columns = 4,
}: {
  label: string;
  columns?: number;
  rows: { key: string; label: string; description?: string; weight: number }[];
}) {
  return (
    <Paper p="md">
      <SimpleGrid
        cols={{ base: Math.min(columns, 2), sm: columns }}
        spacing="sm"
        verticalSpacing="xs"
        aria-label={label}
      >
        {rows.map((row) => (
          <div key={row.key} data-weight={row.key}>
            <Text fz="xs" fw={700} c="dimmed">
              {row.label}
            </Text>{" "}
            <Text fz="sm" fw={700}>
              {row.weight}
            </Text>
            {row.description && (
              <Text fz="xs" c="dimmed">
                {row.description}
              </Text>
            )}
          </div>
        ))}
      </SimpleGrid>
    </Paper>
  );
}
