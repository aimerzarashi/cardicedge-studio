import { Stack, Text } from "@mantine/core";
import { Fragment } from "react";
import { graphql } from "@/graphql";
import { callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { STATUS_LABELS } from "@/lib/status";
import { DeleteDeck } from "../../delete-deck";
import { RULE_LABELS, type RuleField } from "../../messages";
import { RenameDeckForm } from "../../rename-deck-form";
import { StatusButton } from "../../status-button";
import { ErrorText, PageShell, SectionTitle, TextLink } from "../../ui";
import { BoardGrid } from "../board-grid";
import {
  changeBoardDefaultRules,
  changeBoardLayout,
  deleteBoard,
  publishBoard,
  renameBoard,
  retireBoard,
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
        status
        width
        height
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
    studioRules {
      __typename
      ... on StudioRules {
        board {
          minSize
          maxSize
        }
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
  const rules = result.data.studioRules;
  switch (board.__typename) {
    case "ForbiddenError":
      return <Forbidden />;
    case "BoardNotFoundError":
      return <NotFound />;
    case "Board":
      break;
  }
  if (rules.__typename === "ForbiddenError") {
    return <Forbidden />;
  }

  return (
    <PageShell title={board.name} links={backLink}>
      <dl className="ds-dl">
        <dt>状態</dt>
        <dd>{STATUS_LABELS[board.status]}</dd>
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

      <Stack component="section" gap="sm" aria-labelledby="status-heading">
        <SectionTitle id="status-heading">公開</SectionTitle>
        {board.status === "PUBLISHED" ? (
          <StatusButton
            action={retireBoard}
            label="使用不可にする"
            tone="danger"
            id={board.id}
            revision={board.revision}
          />
        ) : (
          <StatusButton
            action={publishBoard}
            label="公開する"
            id={board.id}
            revision={board.revision}
          />
        )}
      </Stack>

      <Stack component="section" gap="sm" aria-labelledby="layout-heading">
        <SectionTitle id="layout-heading">レイアウト</SectionTitle>
        {board.status === "DRAFT" ? (
          <LayoutEditor
            action={changeBoardLayout}
            id={board.id}
            revision={board.revision}
            width={board.width}
            height={board.height}
            sizeRange={{
              min: rules.board.minSize,
              max: rules.board.maxSize,
            }}
            tiles={board.tiles}
            connections={board.connections}
            pairs={board.pairs}
            problems={board.publishProblems}
          />
        ) : (
          <BoardGrid
            width={board.width}
            height={board.height}
            tiles={board.tiles}
            connections={board.connections}
            pairs={board.pairs}
          />
        )}
      </Stack>

      <Stack component="section" gap="sm" aria-labelledby="rules-heading">
        <SectionTitle id="rules-heading">既定のルール</SectionTitle>
        <Text>対戦を始めるときに変えられる、既定の値です。</Text>
        {board.status === "DRAFT" ? (
          <RulesEditor
            action={changeBoardDefaultRules}
            id={board.id}
            revision={board.revision}
            rules={board.defaultRules}
          />
        ) : (
          <dl className="ds-dl">
            {(Object.keys(RULE_LABELS) as RuleField[]).map((field) => (
              <Fragment key={field}>
                <dt>{RULE_LABELS[field]}</dt>
                <dd>{board.defaultRules[field]}</dd>
              </Fragment>
            ))}
          </dl>
        )}
      </Stack>

      {board.status === "DRAFT" && (
        <>
          <Stack component="section" gap="sm" aria-labelledby="rename-heading">
            <SectionTitle id="rename-heading">名前の変更</SectionTitle>
            <RenameDeckForm
              action={renameBoard}
              id={board.id}
              revision={board.revision}
              name={board.name}
            />
          </Stack>

          <Stack component="section" gap="sm" aria-labelledby="delete-heading">
            <SectionTitle id="delete-heading">削除</SectionTitle>
            <DeleteDeck
              action={deleteBoard}
              id={board.id}
              revision={board.revision}
              name={board.name}
            />
          </Stack>
        </>
      )}
    </PageShell>
  );
}
