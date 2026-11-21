import {
  Stack,
  Table,
  TableScrollContainer,
  TableTbody,
  TableTd,
  TableTh,
  TableTr,
  Text,
} from "@mantine/core";
import { graphql } from "@/graphql";
import { callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/status";
import { DeleteDeck } from "../../delete-deck";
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

  return (
    <PageShell
      title={mindset.name}
      links={
        <TextLink href="/npc-mindsets">NPC の思考パターンの一覧へ</TextLink>
      }
    >
      <dl className="ds-dl">
        <dt>状態</dt>
        <dd>{STATUS_LABELS[mindset.status]}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(mindset.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(mindset.updatedAt))}</dd>
      </dl>

      <Stack component="section" gap="sm" aria-labelledby="status-heading">
        <SectionTitle id="status-heading">公開</SectionTitle>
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
      </Stack>

      {isDraft && (
        <Stack component="section" gap="sm" aria-labelledby="rename-heading">
          <SectionTitle id="rename-heading">名前の変更</SectionTitle>
          <RenameDeckForm
            action={renameNpcMindset}
            id={mindset.id}
            revision={mindset.revision}
            name={mindset.name}
          />
        </Stack>
      )}

      <Stack
        component="section"
        gap="sm"
        aria-labelledby="action-weights-heading"
      >
        <SectionTitle id="action-weights-heading">
          行動の種類ごとの重み
        </SectionTitle>
        <Text>点を付けない段階（引く・捨てる・振る前）で使います。</Text>
        {isDraft ? (
          <WeightsForm
            action={setNpcMindsetActionWeights}
            id={mindset.id}
            revision={mindset.revision}
            idPrefix="action-weight"
            rows={actionRows}
            submitLabel="行動の種類の重みを保存する"
          />
        ) : (
          <WeightTable rows={actionRows} />
        )}
      </Stack>

      <Stack
        component="section"
        gap="sm"
        aria-labelledby="criterion-weights-heading"
      >
        <SectionTitle id="criterion-weights-heading">
          採点基準ごとの重み
        </SectionTitle>
        {isDraft ? (
          <WeightsForm
            action={setNpcMindsetCriterionWeights}
            id={mindset.id}
            revision={mindset.revision}
            idPrefix="criterion-weight"
            rows={criterionRows}
            submitLabel="採点基準の重みを保存する"
          />
        ) : (
          <WeightTable rows={criterionRows} />
        )}
      </Stack>

      {isDraft ? (
        <Stack component="section" gap="sm" aria-labelledby="delete-heading">
          <SectionTitle id="delete-heading">削除</SectionTitle>
          <DeleteDeck
            action={deleteNpcMindset}
            id={mindset.id}
            revision={mindset.revision}
            name={mindset.name}
          />
        </Stack>
      ) : (
        <Text>公開中・使用不可の NPC の思考パターンは変えられません</Text>
      )}
    </PageShell>
  );
}

function WeightTable({
  rows,
}: {
  rows: { key: string; label: string; description?: string; weight: number }[];
}) {
  return (
    <TableScrollContainer minWidth={640}>
      <Table>
        <TableTbody>
          {rows.map((row) => (
            <TableTr key={row.key}>
              <TableTh scope="row">{row.label}</TableTh>
              <TableTd>{row.weight}</TableTd>
              <TableTd>{row.description}</TableTd>
            </TableTr>
          ))}
        </TableTbody>
      </Table>
    </TableScrollContainer>
  );
}
