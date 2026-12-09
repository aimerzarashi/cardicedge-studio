import {
  Button,
  Grid,
  GridCol,
  Group,
  Stack,
  Table,
  TableScrollContainer,
  TableTbody,
  TableTd,
  TableTh,
  TableThead,
  TableTr,
  Text,
  TextInput,
} from "@mantine/core";
import Form from "next/form";
import type { ReactNode } from "react";
import { graphql } from "@/graphql";
import { callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { inlineDl } from "@/lib/inline-dl";
import { first } from "@/lib/search-params";
import { STATUS_LABELS } from "@/lib/status";
import { DeleteDeck } from "../../delete-deck";
import { EditDialog, UrlEditDialog } from "../../edit-dialog";
import { RenameDeckForm } from "../../rename-deck-form";
import { StatusButton } from "../../status-button";
import { ErrorText, PageShell, SectionTitle, TextLink } from "../../ui";
import {
  deleteStarterSet,
  publishStarterSet,
  renameStarterSet,
  retireStarterSet,
  setStarterSetGrantDecks,
  setStarterSetUnlockBoards,
  setStarterSetUnlockNpcAvatars,
} from "./actions";
import { SetItemsButton } from "./set-items-button";

const starterSetQuery = graphql(`
  query StarterSet($id: UUID!) {
    starterSet(id: $id) {
      __typename
      ... on StarterSet {
        id
        name
        status
        revision
        registeredAt
        updatedAt
        grantDecks {
          id
          name
          status
        }
        unlockBoards {
          id
          name
          status
        }
        unlockNpcAvatars {
          id
          name
          status
        }
      }
    }
  }
`);

const candidateGrantDecksQuery = graphql(`
  query StarterSetCandidateGrantDecks($filter: GrantDeckFilter, $first: Int, $after: String) {
    grantDecks(filter: $filter, first: $first, after: $after) {
      __typename
      ... on GrantDeckConnection {
        edges {
          node {
            id
            name
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

const candidateBoardsQuery = graphql(`
  query StarterSetCandidateBoards($filter: BoardFilter, $first: Int, $after: String) {
    boards(filter: $filter, first: $first, after: $after) {
      __typename
      ... on BoardsConnection {
        edges {
          node {
            id
            name
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

const candidateNpcAvatarsQuery = graphql(`
  query StarterSetCandidateNpcAvatars($filter: NpcAvatarFilter, $first: Int, $after: String) {
    npcAvatars(filter: $filter, first: $first, after: $after) {
      __typename
      ... on NpcAvatarConnection {
        edges {
          node {
            id
            name
          }
        }
        pageInfo {
          hasNextPage
          endCursor
        }
      }
    }
  }
`);

// 形の違う ID を core に渡すと GraphQL の誤りになり、想定外として扱われるため、形だけを確かめる
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// 探す欄とページは、種類ごとのダイアログ（?edit=deck・board・npc）の中にあるので、開いたままにする。検索語と続きのカーソルは
// 欄ごとの名前（deckName・deckAfter 等）で URL に持つ（同じ画面で 3 つを探していたころの名前を残し、URL の意味を変えない）
type Kind = "deck" | "board" | "npc";
type SearchState = Record<Kind, { name: string; after?: string }>;

// 探した結果の 1 ページの件数。core の既定（50）だとダイアログが縦にスクロールするため、ダイアログに収まる数にする
const CANDIDATES_PER_PAGE = 10;

function dialogURL(id: string, kind: Kind, name: string, after?: string) {
  const params = new URLSearchParams({ edit: kind });
  if (name !== "") {
    params.set(`${kind}Name`, name);
  }
  if (after !== undefined) {
    params.set(`${kind}After`, after);
  }
  return `/starter-sets/${id}?${params.toString()}`;
}

// 探した結果。3 種類の一覧を同じ形にそろえて、同じ表で出す
type Candidates =
  | { kind: "failed"; message: string }
  | {
      kind: "found";
      items: { id: string; name: string }[];
      hasNextPage: boolean;
      endCursor: string | null | undefined;
    };

const CORE_UNREACHABLE =
  "core に接続できません。時間をおいて再読み込みしてください。";
const FORBIDDEN_MESSAGE = "この操作をする権限がありません";
const INVALID_CONDITION = "条件が正しくありません。";

function NotFound() {
  return (
    <PageShell
      title="スターターセット"
      links={<TextLink href="/starter-sets">スターターセットの一覧へ</TextLink>}
    >
      <ErrorText>このスターターセットは見つかりません</ErrorText>
    </PageShell>
  );
}

function filterOf(name: string) {
  return {
    // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
    ...(name !== "" && { nameContains: name }),
    // 公開中でないものは割り当てられない（core が誤りにする）ため、選べるのは公開中だけ
    statuses: ["PUBLISHED" as const],
  };
}

export default async function StarterSetPage({
  params,
  searchParams,
}: PageProps<"/starter-sets/[id]">) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return <NotFound />;
  }
  const query = await searchParams;
  const edit = first(query.edit);
  const search: SearchState = {
    deck: { name: first(query.deckName) ?? "", after: first(query.deckAfter) },
    board: {
      name: first(query.boardName) ?? "",
      after: first(query.boardAfter),
    },
    npc: { name: first(query.npcName) ?? "", after: first(query.npcAfter) },
  };

  const [result, decks, boards, npcs] = await Promise.all([
    callCore(starterSetQuery, { id }),
    callCore(candidateGrantDecksQuery, {
      filter: filterOf(search.deck.name),
      first: CANDIDATES_PER_PAGE,
      after: search.deck.after,
    }),
    callCore(candidateBoardsQuery, {
      filter: filterOf(search.board.name),
      first: CANDIDATES_PER_PAGE,
      after: search.board.after,
    }),
    callCore(candidateNpcAvatarsQuery, {
      filter: filterOf(search.npc.name),
      first: CANDIDATES_PER_PAGE,
      after: search.npc.after,
    }),
  ]);
  if (!result.ok) {
    return (
      <PageShell title="スターターセット">
        <ErrorText>
          {CORE_UNREACHABLE}{" "}
          <TextLink href={`/starter-sets/${id}`}>再読み込み</TextLink>
        </ErrorText>
      </PageShell>
    );
  }
  const set = result.data.starterSet;
  switch (set.__typename) {
    case "ForbiddenError":
      return (
        <PageShell title="スターターセット">
          <ErrorText>{FORBIDDEN_MESSAGE}</ErrorText>
        </PageShell>
      );
    case "StarterSetNotFoundError":
      return <NotFound />;
    case "StarterSet":
      break;
  }

  const candidates: Record<Kind, Candidates> = {
    deck: !decks.ok
      ? { kind: "failed", message: CORE_UNREACHABLE }
      : decks.data.grantDecks.__typename === "GrantDeckConnection"
        ? connection(decks.data.grantDecks)
        : failed(decks.data.grantDecks.__typename),
    board: !boards.ok
      ? { kind: "failed", message: CORE_UNREACHABLE }
      : boards.data.boards.__typename === "BoardsConnection"
        ? connection(boards.data.boards)
        : failed(boards.data.boards.__typename),
    npc: !npcs.ok
      ? { kind: "failed", message: CORE_UNREACHABLE }
      : npcs.data.npcAvatars.__typename === "NpcAvatarConnection"
        ? connection(npcs.data.npcAvatars)
        : failed(npcs.data.npcAvatars.__typename),
  };
  const draft = set.status === "DRAFT";
  const base = { setId: set.id, revision: set.revision, draft, search, edit };

  // 最初は今の設定だけを見せ、名前・配るデッキ・解放するボード・解放する NPC は準備中だけ「〜を編集する」から開くダイアログで
  // 変える（2026-11-30 オーナー。game#130 の形を広げた。studio#111）。公開・使用不可・削除は状態の行に置く
  return (
    <PageShell
      title={set.name}
      titleAside={
        draft && (
          <EditDialog label="名前を編集する" title="名前">
            <RenameDeckForm
              action={renameStarterSet}
              id={set.id}
              revision={set.revision}
              name={set.name}
            />
          </EditDialog>
        )
      }
      links={<TextLink href="/starter-sets">スターターセットの一覧へ</TextLink>}
    >
      <dl className="ds-dl" style={inlineDl(3, { noWrap: true })}>
        <dt>状態</dt>
        <dd>{STATUS_LABELS[set.status]}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(set.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(set.updatedAt))}</dd>
      </dl>

      <Group gap="md" align="flex-start" role="group" aria-label="状態の操作">
        {set.status === "PUBLISHED" ? (
          <StatusButton
            action={retireStarterSet}
            label="使用不可にする"
            tone="danger"
            id={set.id}
            revision={set.revision}
          />
        ) : (
          <StatusButton
            action={publishStarterSet}
            label="公開する"
            id={set.id}
            revision={set.revision}
          />
        )}
        {draft && (
          <DeleteDeck
            action={deleteStarterSet}
            id={set.id}
            revision={set.revision}
            name={set.name}
          />
        )}
      </Group>
      {!draft && (
        <Text>公開中・使用不可のスターターセットは変えられません</Text>
      )}

      {/* 3 つを横に並べ、ページを縦にスクロールさせない */}
      <Grid gap="xl" align="flex-start">
        <GridCol span={{ base: 12, md: 4 }}>
          <ItemsSection
            {...base}
            heading="配るデッキ"
            what="デッキ"
            kind="deck"
            itemsBase="/grant-decks"
            field="grantDeckId"
            action={setStarterSetGrantDecks}
            assigned={set.grantDecks}
            candidates={candidates.deck}
          />
        </GridCol>
        <GridCol span={{ base: 12, md: 4 }}>
          <ItemsSection
            {...base}
            heading="解放するボード"
            what="ボード"
            kind="board"
            itemsBase="/boards"
            field="unlockBoardId"
            action={setStarterSetUnlockBoards}
            assigned={set.unlockBoards}
            candidates={candidates.board}
          />
        </GridCol>
        <GridCol span={{ base: 12, md: 4 }}>
          <ItemsSection
            {...base}
            heading="解放する NPC"
            what="NPC"
            kind="npc"
            itemsBase="/npc-avatars"
            field="unlockNpcAvatarId"
            action={setStarterSetUnlockNpcAvatars}
            assigned={set.unlockNpcAvatars}
            candidates={candidates.npc}
          />
        </GridCol>
      </Grid>
    </PageShell>
  );
}

function connection(value: {
  edges: { node: { id: string; name: string } }[];
  pageInfo: { hasNextPage: boolean; endCursor?: string | null };
}): Candidates {
  return {
    kind: "found",
    items: value.edges.map(({ node }) => node),
    hasNextPage: value.pageInfo.hasNextPage,
    endCursor: value.pageInfo.endCursor,
  };
}

function failed(typename: string): Candidates {
  return {
    kind: "failed",
    message:
      typename === "ForbiddenError" ? FORBIDDEN_MESSAGE : INVALID_CONDITION,
  };
}

type Item = { id: string; name: string; status: keyof typeof STATUS_LABELS };

// 配るデッキ・解放するボード・解放する NPC は同じ形（詳細は割り当てた順の表、準備中のときだけ「〜を編集する」のダイアログで、
// 左に割り当てたもの（外す）、右に公開中のものを探して割り当てる欄）
function ItemsSection({
  setId,
  revision,
  draft,
  search,
  edit,
  heading,
  what,
  kind,
  itemsBase,
  field,
  action,
  assigned,
  candidates,
}: {
  setId: string;
  revision: string;
  draft: boolean;
  search: SearchState;
  edit: string | undefined;
  heading: string;
  what: string;
  kind: Kind;
  itemsBase: string;
  field: string;
  action: (
    previous: { status?: string; error?: string },
    form: FormData,
  ) => Promise<{ status?: string; error?: string }>;
  assigned: Item[];
  candidates: Candidates;
}) {
  // 「NPC を探す」のように、英字で終わる呼び方は日本語との間に空白を入れる（このプロジェクトの書き方）
  const label = /[A-Za-z]$/.test(what) ? `${what} ` : what;
  const assignedLabel = /^[A-Za-z]/.test(what)
    ? `割り当てた ${label}`
    : `割り当てた${label}`;
  const headingId = `${kind}-heading`;
  const searchHeadingId = `${kind}-candidates-heading`;
  const assignedIds = assigned.map(({ id }) => id);
  const own = search[kind];
  const here = (after?: string) => dialogURL(setId, kind, own.name, after);

  return (
    <Stack component="section" gap="xs" aria-labelledby={headingId}>
      <Group gap="md">
        <SectionTitle id={headingId}>{heading}</SectionTitle>
        {draft && (
          <UrlEditDialog
            name={kind}
            label={`${heading}を編集する`}
            title={heading}
            opened={edit === kind}
            size={1100}
          >
            <Grid gap="xl" align="flex-start">
              <GridCol span={{ base: 12, md: 5 }}>
                <Stack
                  component="section"
                  gap="xs"
                  aria-label={assignedLabel.trim()}
                >
                  <Text fw={700}>{assignedLabel}</Text>
                  {assigned.length === 0 ? (
                    <Text>
                      {label}を割り当てていません。右の「{label}
                      を探す」から割り当ててください
                    </Text>
                  ) : (
                    <ItemsTable
                      items={assigned}
                      itemsBase={itemsBase}
                      operation={(item) => (
                        <SetItemsButton
                          action={action}
                          field={field}
                          id={setId}
                          revision={revision}
                          ids={assignedIds.filter((id) => id !== item.id)}
                          kind="unassign"
                          label="外す"
                          accessibleName={`${item.name}を外す`}
                        />
                      )}
                    />
                  )}
                </Stack>
              </GridCol>
              <GridCol span={{ base: 12, md: 7 }}>
                <Stack
                  component="section"
                  gap="xs"
                  aria-labelledby={searchHeadingId}
                >
                  <Text id={searchHeadingId} fw={700}>
                    {label}を探す
                  </Text>
                  <Form action={`/starter-sets/${setId}`}>
                    {/* ダイアログを開いたままにするため、edit を隠し項目で送る */}
                    <input type="hidden" name="edit" value={kind} />
                    <Group gap="md" align="flex-end">
                      <TextInput
                        label="名前"
                        name={`${kind}Name`}
                        defaultValue={own.name}
                        w={240}
                      />
                      <Button type="submit" variant="default">
                        絞り込む
                      </Button>
                    </Group>
                  </Form>
                  {candidates.kind === "failed" ? (
                    <ErrorText>
                      {candidates.message}{" "}
                      <TextLink href={dialogURL(setId, kind, "")}>
                        条件を外す
                      </TextLink>
                    </ErrorText>
                  ) : (
                    <Stack gap="sm">
                      {candidates.items.length === 0 ? (
                        <Text>公開中の{label}がありません</Text>
                      ) : (
                        <TableScrollContainer minWidth={480}>
                          <Table>
                            <TableThead>
                              <TableTr>
                                <TableTh>名前</TableTh>
                                <TableTh>操作</TableTh>
                              </TableTr>
                            </TableThead>
                            <TableTbody>
                              {candidates.items.map((item) => (
                                <TableTr key={item.id}>
                                  <TableTd>
                                    <TextLink href={`${itemsBase}/${item.id}`}>
                                      {item.name}
                                    </TextLink>
                                  </TableTd>
                                  <TableTd>
                                    {assignedIds.includes(item.id) ? (
                                      "割り当て済み"
                                    ) : (
                                      <SetItemsButton
                                        action={action}
                                        field={field}
                                        id={setId}
                                        revision={revision}
                                        ids={[...assignedIds, item.id]}
                                        kind="assign"
                                        label="割り当てる"
                                        accessibleName={`${item.name}を割り当てる`}
                                      />
                                    )}
                                  </TableTd>
                                </TableTr>
                              ))}
                            </TableTbody>
                          </Table>
                        </TableScrollContainer>
                      )}
                      <Text>
                        <TextLink href={here()}>最初のページへ</TextLink>
                        {candidates.hasNextPage && candidates.endCursor && (
                          <>
                            {" "}
                            <TextLink href={here(candidates.endCursor)}>
                              次へ
                            </TextLink>
                          </>
                        )}
                      </Text>
                    </Stack>
                  )}
                </Stack>
              </GridCol>
            </Grid>
          </UrlEditDialog>
        )}
      </Group>
      {assigned.length === 0 ? (
        <Text>
          {label}を割り当てていません
          {draft && `。「${heading}を編集する」から割り当ててください`}
        </Text>
      ) : (
        <ItemsTable items={assigned} itemsBase={itemsBase} />
      )}
    </Stack>
  );
}

// 割り当てたものの表（割り当てた順。名前から詳細へ）。operation を渡すと操作の列を出す
function ItemsTable({
  items,
  itemsBase,
  operation,
}: {
  items: Item[];
  itemsBase: string;
  operation?: (item: Item) => ReactNode;
}) {
  return (
    <Table>
      <TableThead>
        <TableTr>
          <TableTh>名前</TableTh>
          <TableTh>状態</TableTh>
          {operation && <TableTh>操作</TableTh>}
        </TableTr>
      </TableThead>
      <TableTbody>
        {items.map((item) => (
          <TableTr key={item.id}>
            <TableTd>
              <TextLink href={`${itemsBase}/${item.id}`}>{item.name}</TextLink>
            </TableTd>
            <TableTd>{STATUS_LABELS[item.status]}</TableTd>
            {operation && <TableTd>{operation(item)}</TableTd>}
          </TableTr>
        ))}
      </TableTbody>
    </Table>
  );
}
