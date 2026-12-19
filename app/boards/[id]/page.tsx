import { Grid, GridCol, Group, Stack, Text } from "@mantine/core";
import { type CSSProperties, Fragment } from "react";
import { graphql } from "@/graphql";
import { callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { inlineDl } from "@/lib/inline-dl";
import { AVAILABILITY_LABELS, PUBLICATION_LABELS } from "@/lib/master-state";
import { AvailabilityButton } from "../../availability-button";
import { DeleteDeck } from "../../delete-deck";
import { EditDialog } from "../../edit-dialog";
import { RULE_LABELS, type RuleField } from "../../messages";
import { RenameDeckForm } from "../../rename-deck-form";
import { ErrorText, PageShell, SectionTitle, TextLink } from "../../ui";
import { BoardGrid } from "../board-grid";
import { checksPublishing } from "../publish-problem";
import { PublishProblemList } from "../publish-problems";
import {
  changeBoardAvailability,
  changeBoardDefaultRules,
  changeBoardLayout,
  deleteBoard,
  renameBoard,
} from "./actions";
import { LayoutEditor } from "./layout-editor";
import { RulesEditor } from "./rules-editor";

const boardQuery = graphql(`
  query Board($id: UUID!) {
    board(id: $id) {
      __typename
      ... on Board {
        id
        name
        availability
        publication
        width
        height
        sizeRange {
          min
          max
        }
        tiles {
          __typename
          x
          y
          ... on LandTile {
            element
          }
        }
        defaultRules {
          targetMagic
          startingMagic
          lapBonus
          checkpointBonus
          roundLimit
          diceMin
          diceMax
          baseLandValue
          lapBonusPerTerritory
        }
        publishProblems {
          __typename
          ... on BaseCountProblem {
            positions {
              x
              y
            }
          }
          ... on UnreachableTilesProblem {
            positions {
              x
              y
            }
          }
          ... on UnpairedTilesProblem {
            positions {
              x
              y
            }
          }
        }
        connections {
          a {
            x
            y
          }
          b {
            x
            y
          }
        }
        pairs {
          a {
            x
            y
          }
          b {
            x
            y
          }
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

const backLink = <TextLink href="/boards">ボードの一覧へ</TextLink>;

function NotFound() {
  return (
    <PageShell title="ボード" links={backLink}>
      <ErrorText>このボードは見つかりません</ErrorText>
    </PageShell>
  );
}

function Forbidden() {
  return (
    <PageShell title="ボード" links={backLink}>
      <ErrorText>この操作をする権限がありません</ErrorText>
    </PageShell>
  );
}

// 詳細の盤面の枠の高さ（board.module.css の --board-height）。見出し・項目・操作の行と拡大・縮小のボタンを除いた残り。下限は狭い
// 画面でも盤面を見られる高さ。公開できない理由は操作の行の隣に 1 つずつ縦に並ぶので、2 つ目からは 1 行分ずつ盤面を低くする
// （理由の数でページが縦にスクロールした。2026-12-03 オーナー）
const PROBLEM_LINE_HEIGHT = 36;
function detailBoardHeight(problems: number): CSSProperties {
  const extra = Math.max(0, problems - 1) * PROBLEM_LINE_HEIGHT;
  return {
    "--board-height": `max(12rem, calc(100dvh - ${525 + extra}px))`,
  } as CSSProperties;
}

export default async function BoardPage({ params }: PageProps<"/boards/[id]">) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return <NotFound />;
  }

  const result = await callCore(boardQuery, { id });
  if (!result.ok) {
    return (
      <PageShell title="ボード" links={backLink}>
        <ErrorText>
          core に接続できません。時間をおいて再読み込みしてください。{" "}
          <TextLink href={`/boards/${id}`}>再読み込み</TextLink>
        </ErrorText>
      </PageShell>
    );
  }
  const board = result.data.board;
  switch (board.__typename) {
    case "ForbiddenError":
      return <Forbidden />;
    case "BoardNotFoundError":
      return <NotFound />;
    case "Board":
      break;
  }

  const isUnpublished = board.publication === "UNPUBLISHED";
  const showsProblems = checksPublishing(board);
  // 最初は今の設定だけを見せ、名前・レイアウト・既定のルールは「〜を編集する」から開くダイアログで変える
  // （2026-11-30 オーナー。game#130 の形を広げた。studio#111）。状態によらず変えられ、削除だけが未公開に限られる（core#226）。
  // レイアウトは広い編集の部品なので画面いっぱいに開く。使用可否・削除は状態の行に置く
  return (
    <PageShell
      title={board.name}
      titleAside={
        <EditDialog label="名前を編集する" title="名前">
          <RenameDeckForm
            action={renameBoard}
            id={board.id}
            revision={board.revision}
            name={board.name}
          />
        </EditDialog>
      }
      links={backLink}
    >
      <dl className="ds-dl" style={inlineDl(7, { noWrap: true })}>
        <dt>使用可否</dt>
        <dd>{AVAILABILITY_LABELS[board.availability]}</dd>
        <dt>公開</dt>
        <dd>{PUBLICATION_LABELS[board.publication]}</dd>
        <dt>大きさ</dt>
        <dd>
          {board.width}×{board.height}
        </dd>
        <dt>マス</dt>
        <dd>{board.tiles.length}</dd>
        <dt>つながり</dt>
        <dd>{board.connections.length}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(board.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(board.updatedAt))}</dd>
      </dl>

      {/* 公開できない理由は状態の操作の隣に置く（右の列の下だと、ページが縦にスクロールした） */}
      <Group gap="md" align="flex-start">
        <Group gap="md" align="flex-start" role="group" aria-label="状態の操作">
          <AvailabilityButton
            action={changeBoardAvailability}
            id={board.id}
            revision={board.revision}
            availability={board.availability}
          />
          {isUnpublished && (
            <DeleteDeck
              action={deleteBoard}
              id={board.id}
              revision={board.revision}
              name={board.name}
            />
          )}
        </Group>
        {showsProblems && (
          <Group gap="xs" align="flex-start">
            <Text fw={700}>公開できない理由</Text>
            <PublishProblemList problems={board.publishProblems} />
          </Group>
        )}
      </Group>

      <Grid gap="xl" align="flex-start">
        <GridCol span={{ base: 12, md: 7 }}>
          <Stack component="section" gap="sm" aria-labelledby="layout-heading">
            <Group gap="md">
              <SectionTitle id="layout-heading">レイアウト</SectionTitle>
              <EditDialog
                label="レイアウトを編集する"
                title="レイアウト"
                fullScreen
              >
                <LayoutEditor
                  action={changeBoardLayout}
                  id={board.id}
                  revision={board.revision}
                  width={board.width}
                  height={board.height}
                  sizeRange={board.sizeRange}
                  tiles={board.tiles}
                  connections={board.connections}
                  pairs={board.pairs}
                  problems={board.publishProblems}
                />
              </EditDialog>
            </Group>
            {/* 盤面は画面の残りの高さに合わせ、ページを縦にスクロールさせない */}
            <div
              style={detailBoardHeight(
                showsProblems ? board.publishProblems.length : 0,
              )}
            >
              <BoardGrid
                width={board.width}
                height={board.height}
                tiles={board.tiles}
                connections={board.connections}
                pairs={board.pairs}
              />
            </div>
          </Stack>
        </GridCol>
        <GridCol span={{ base: 12, md: 5 }}>
          <Stack component="section" gap="sm" aria-labelledby="rules-heading">
            <Group gap="md">
              <SectionTitle id="rules-heading">既定のルール</SectionTitle>
              <EditDialog
                label="既定のルールを編集する"
                title="既定のルール"
                size={1100}
              >
                {/* 説明はダイアログの中に置く（詳細の右の列に置くと、ページが縦にスクロールした） */}
                <Text>対戦を始めるときに変えられる、既定の値です。</Text>
                <RulesEditor
                  action={changeBoardDefaultRules}
                  id={board.id}
                  revision={board.revision}
                  rules={board.defaultRules}
                />
              </EditDialog>
            </Group>
            <dl className="ds-dl">
              {(Object.keys(RULE_LABELS) as RuleField[]).map((field) => (
                <Fragment key={field}>
                  <dt>{RULE_LABELS[field]}</dt>
                  <dd>{board.defaultRules[field]}</dd>
                </Fragment>
              ))}
            </dl>
          </Stack>
        </GridCol>
      </Grid>
    </PageShell>
  );
}
