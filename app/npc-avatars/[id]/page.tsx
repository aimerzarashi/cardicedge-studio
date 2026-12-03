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
import type {
  NpcAvatarCandidateDecksQuery,
  NpcAvatarCandidateDecksQueryVariables,
  NpcAvatarCandidateMindsetsQuery,
  NpcAvatarCandidateMindsetsQueryVariables,
} from "@/graphql/graphql";
import { type CoreResult, callCore } from "@/lib/core";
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
  deleteNpcAvatar,
  publishNpcAvatar,
  renameNpcAvatar,
  retireNpcAvatar,
} from "./actions";
import { SetDecksButton } from "./set-decks-button";
import { SetMindsetsButton } from "./set-mindsets-button";

const npcAvatarQuery = graphql(`
  query NpcAvatar($id: UUID!) {
    npcAvatar(id: $id) {
      __typename
      ... on NpcAvatar {
        id
        name
        status
        revision
        registeredAt
        updatedAt
        decks {
          id
          name
          status
        }
        mindsets {
          id
          name
          status
        }
      }
    }
  }
`);

const npcAvatarCandidateDecksQuery = graphql(`
  query NpcAvatarCandidateDecks(
    $filter: NpcDeckFilter
    $first: Int
    $after: String
  ) {
    npcDecks(filter: $filter, first: $first, after: $after) {
      __typename
      ... on NpcDeckConnection {
        edges {
          node {
            id
            name
            totalCount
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

const npcAvatarCandidateMindsetsQuery = graphql(`
  query NpcAvatarCandidateMindsets(
    $filter: NpcMindsetFilter
    $first: Int
    $after: String
  ) {
    npcMindsets(filter: $filter, first: $first, after: $after) {
      __typename
      ... on NpcMindsetConnection {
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

// 探した結果の 1 ページの件数。core の既定（50）だとダイアログが縦にスクロールするため、ダイアログに収まる数にする
const CANDIDATES_PER_PAGE = 10;

// 探す欄とページはダイアログ（?edit=decks・?edit=mindsets）の中にあるので、開いたままにする。思考パターンの側の名前・次の
// ページは mindsetName・mindsetAfter（デッキの側と同じ画面で探していたころの名前を残し、URL の意味を変えない）
function decksURL(id: string, name: string, after?: string): string {
  const params = new URLSearchParams({ edit: "decks" });
  if (name !== "") {
    params.set("name", name);
  }
  if (after !== undefined) {
    params.set("after", after);
  }
  return `/npc-avatars/${id}?${params.toString()}`;
}

function mindsetsURL(id: string, name: string, after?: string): string {
  const params = new URLSearchParams({ edit: "mindsets" });
  if (name !== "") {
    params.set("mindsetName", name);
  }
  if (after !== undefined) {
    params.set("mindsetAfter", after);
  }
  return `/npc-avatars/${id}?${params.toString()}`;
}

function NotFound() {
  return (
    <PageShell
      title="NPC のアバター"
      links={<TextLink href="/npc-avatars">NPC のアバターの一覧へ</TextLink>}
    >
      <ErrorText>この NPC のアバターは見つかりません</ErrorText>
    </PageShell>
  );
}

type Assigned = {
  id: string;
  name: string;
  status: keyof typeof STATUS_LABELS;
};

export default async function NpcAvatarPage({
  params,
  searchParams,
}: PageProps<"/npc-avatars/[id]">) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return <NotFound />;
  }
  const search = await searchParams;
  const edit = first(search.edit);
  const name = first(search.name) ?? "";
  const after = first(search.after);
  const mindsetName = first(search.mindsetName) ?? "";
  const mindsetAfter = first(search.mindsetAfter);

  const variables: NpcAvatarCandidateDecksQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      // 公開中でないデッキは割り当てられない（core が誤りにする）ため、選べるのは公開中だけ
      statuses: ["PUBLISHED"],
    },
    first: CANDIDATES_PER_PAGE,
    after,
  };
  const mindsetVariables: NpcAvatarCandidateMindsetsQueryVariables = {
    filter: {
      ...(mindsetName !== "" && { nameContains: mindsetName }),
      // 公開中でない思考パターンは割り当てられない（core が誤りにする）ため、選べるのは公開中だけ
      statuses: ["PUBLISHED"],
    },
    first: CANDIDATES_PER_PAGE,
    after: mindsetAfter,
  };
  const [result, candidates, mindsetCandidates] = await Promise.all([
    callCore(npcAvatarQuery, { id }),
    callCore(npcAvatarCandidateDecksQuery, variables),
    callCore(npcAvatarCandidateMindsetsQuery, mindsetVariables),
  ]);
  if (!result.ok) {
    return (
      <PageShell title="NPC のアバター">
        <ErrorText>
          core に接続できません。時間をおいて再読み込みしてください。{" "}
          <TextLink href={`/npc-avatars/${id}`}>再読み込み</TextLink>
        </ErrorText>
      </PageShell>
    );
  }
  const avatar = result.data.npcAvatar;
  switch (avatar.__typename) {
    case "ForbiddenError":
      return (
        <PageShell title="NPC のアバター">
          <ErrorText>この操作をする権限がありません</ErrorText>
        </PageShell>
      );
    case "NpcAvatarNotFoundError":
      return <NotFound />;
    case "NpcAvatar":
      break;
  }

  const isDraft = avatar.status === "DRAFT";
  const deckIds = avatar.decks.map(({ id }) => id);
  const mindsetIds = avatar.mindsets.map(({ id }) => id);
  // 最初は今の設定だけを見せ、名前・使うデッキ・使う思考パターンは準備中だけ「〜を編集する」から開くダイアログで変える
  // （2026-11-30 オーナー。game#130 の形を広げた。studio#111）。公開・使用不可・削除は状態の行に置く
  return (
    <PageShell
      title={avatar.name}
      titleAside={
        isDraft && (
          <EditDialog label="名前を編集する" title="名前">
            <RenameDeckForm
              action={renameNpcAvatar}
              id={avatar.id}
              revision={avatar.revision}
              name={avatar.name}
            />
          </EditDialog>
        )
      }
      links={<TextLink href="/npc-avatars">NPC のアバターの一覧へ</TextLink>}
    >
      <dl className="ds-dl" style={inlineDl(3, { noWrap: true })}>
        <dt>状態</dt>
        <dd>{STATUS_LABELS[avatar.status]}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(avatar.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(avatar.updatedAt))}</dd>
      </dl>

      <Group gap="md" align="flex-start" role="group" aria-label="状態の操作">
        {avatar.status === "PUBLISHED" ? (
          <StatusButton
            action={retireNpcAvatar}
            label="使用不可にする"
            tone="danger"
            id={avatar.id}
            revision={avatar.revision}
          />
        ) : (
          <StatusButton
            action={publishNpcAvatar}
            label="公開する"
            id={avatar.id}
            revision={avatar.revision}
          />
        )}
        {isDraft && (
          <DeleteDeck
            action={deleteNpcAvatar}
            id={avatar.id}
            revision={avatar.revision}
            name={avatar.name}
          />
        )}
      </Group>
      {!isDraft && (
        <Text>公開中・使用不可の NPC のアバターは変えられません</Text>
      )}

      <Grid gap="xl" align="flex-start">
        <GridCol span={{ base: 12, md: 6 }}>
          <Stack component="section" gap="xs" aria-labelledby="decks-heading">
            <Group gap="md">
              <SectionTitle id="decks-heading">使うデッキ</SectionTitle>
              {isDraft && (
                <UrlEditDialog
                  name="decks"
                  label="使うデッキを編集する"
                  title="使うデッキ"
                  opened={edit === "decks"}
                  size={1100}
                >
                  <AssignGrid
                    assigned={
                      <AssignedTable
                        label="割り当てたデッキ"
                        rows={avatar.decks}
                        href={(deckId) => `/npc-decks/${deckId}`}
                        empty="デッキを割り当てていません。右の「デッキを探す」から割り当ててください"
                        remove={(deck) => (
                          <SetDecksButton
                            id={avatar.id}
                            revision={avatar.revision}
                            deckIds={deckIds.filter(
                              (deckId) => deckId !== deck.id,
                            )}
                            kind="unassign"
                            label="外す"
                            accessibleName={`${deck.name}を外す`}
                          />
                        )}
                      />
                    }
                    search={
                      <Stack
                        component="section"
                        gap="xs"
                        aria-labelledby="candidates-heading"
                      >
                        <Text id="candidates-heading" fw={700}>
                          デッキを探す
                        </Text>
                        <SearchForm
                          action={`/npc-avatars/${avatar.id}`}
                          edit="decks"
                          field="name"
                          value={name}
                        />
                        <Candidates
                          result={candidates}
                          avatarId={avatar.id}
                          revision={avatar.revision}
                          assigned={deckIds}
                          name={name}
                        />
                      </Stack>
                    }
                  />
                </UrlEditDialog>
              )}
            </Group>
            <AssignedView
              rows={avatar.decks}
              href={(deckId) => `/npc-decks/${deckId}`}
              empty={
                isDraft
                  ? "デッキを割り当てていません。「使うデッキを編集する」から割り当ててください"
                  : "デッキを割り当てていません"
              }
            />
          </Stack>
        </GridCol>

        <GridCol span={{ base: 12, md: 6 }}>
          <Stack
            component="section"
            gap="xs"
            aria-labelledby="mindsets-heading"
          >
            <Group gap="md">
              <SectionTitle id="mindsets-heading">
                使う思考パターン
              </SectionTitle>
              {isDraft && (
                <UrlEditDialog
                  name="mindsets"
                  label="使う思考パターンを編集する"
                  title="使う思考パターン"
                  opened={edit === "mindsets"}
                  size={1100}
                >
                  <AssignGrid
                    assigned={
                      <AssignedTable
                        label="割り当てた思考パターン"
                        rows={avatar.mindsets}
                        href={(mindsetId) => `/npc-mindsets/${mindsetId}`}
                        empty="思考パターンを割り当てていません。右の「思考パターンを探す」から割り当ててください"
                        remove={(mindset) => (
                          <SetMindsetsButton
                            id={avatar.id}
                            revision={avatar.revision}
                            mindsetIds={mindsetIds.filter(
                              (mindsetId) => mindsetId !== mindset.id,
                            )}
                            kind="unassign"
                            label="外す"
                            accessibleName={`${mindset.name}を外す`}
                          />
                        )}
                      />
                    }
                    search={
                      <Stack
                        component="section"
                        gap="xs"
                        aria-labelledby="mindset-candidates-heading"
                      >
                        <Text id="mindset-candidates-heading" fw={700}>
                          思考パターンを探す
                        </Text>
                        <SearchForm
                          action={`/npc-avatars/${avatar.id}`}
                          edit="mindsets"
                          field="mindsetName"
                          value={mindsetName}
                        />
                        <MindsetCandidates
                          result={mindsetCandidates}
                          avatarId={avatar.id}
                          revision={avatar.revision}
                          assigned={mindsetIds}
                          name={mindsetName}
                        />
                      </Stack>
                    }
                  />
                </UrlEditDialog>
              )}
            </Group>
            <AssignedView
              rows={avatar.mindsets}
              href={(mindsetId) => `/npc-mindsets/${mindsetId}`}
              empty={
                isDraft
                  ? "思考パターンを割り当てていません。「使う思考パターンを編集する」から割り当ててください"
                  : "思考パターンを割り当てていません"
              }
            />
          </Stack>
        </GridCol>
      </Grid>
    </PageShell>
  );
}

// 割り当てのダイアログの中身。左に割り当てたもの（外す）、右に探す欄（割り当てる）を並べる
function AssignGrid({
  assigned,
  search,
}: {
  assigned: ReactNode;
  search: ReactNode;
}) {
  return (
    <Grid gap="xl" align="flex-start">
      <GridCol span={{ base: 12, md: 5 }}>{assigned}</GridCol>
      <GridCol span={{ base: 12, md: 7 }}>{search}</GridCol>
    </Grid>
  );
}

// 詳細の表示（割り当てた順。名前から詳細へ）
function AssignedView({
  rows,
  href,
  empty,
}: {
  rows: Assigned[];
  href: (id: string) => string;
  empty: string;
}) {
  if (rows.length === 0) {
    return <Text>{empty}</Text>;
  }
  return (
    <Table>
      <TableThead>
        <TableTr>
          <TableTh>名前</TableTh>
          <TableTh>状態</TableTh>
        </TableTr>
      </TableThead>
      <TableTbody>
        {rows.map((row) => (
          <TableTr key={row.id}>
            <TableTd>
              <TextLink href={href(row.id)}>{row.name}</TextLink>
            </TableTd>
            <TableTd>{STATUS_LABELS[row.status]}</TableTd>
          </TableTr>
        ))}
      </TableTbody>
    </Table>
  );
}

// ダイアログの左の、割り当てたものの表（外すボタンつき）
function AssignedTable({
  label,
  rows,
  href,
  empty,
  remove,
}: {
  label: string;
  rows: Assigned[];
  href: (id: string) => string;
  empty: string;
  remove: (row: Assigned) => ReactNode;
}) {
  return (
    <Stack component="section" gap="xs" aria-label={label}>
      <Text fw={700}>{label}</Text>
      {rows.length === 0 ? (
        <Text>{empty}</Text>
      ) : (
        <Table>
          <TableThead>
            <TableTr>
              <TableTh>名前</TableTh>
              <TableTh>状態</TableTh>
              <TableTh>操作</TableTh>
            </TableTr>
          </TableThead>
          <TableTbody>
            {rows.map((row) => (
              <TableTr key={row.id}>
                <TableTd>
                  <TextLink href={href(row.id)}>{row.name}</TextLink>
                </TableTd>
                <TableTd>{STATUS_LABELS[row.status]}</TableTd>
                <TableTd>{remove(row)}</TableTd>
              </TableTr>
            ))}
          </TableTbody>
        </Table>
      )}
    </Stack>
  );
}

// 名前で探す欄。ダイアログを開いたままにするため、edit を隠し項目で送る
function SearchForm({
  action,
  edit,
  field,
  value,
}: {
  action: string;
  edit: string;
  field: string;
  value: string;
}) {
  return (
    <Form action={action}>
      <input type="hidden" name="edit" value={edit} />
      <Group gap="md" align="flex-end">
        <TextInput label="名前" name={field} defaultValue={value} w={240} />
        <Button type="submit" variant="default">
          絞り込む
        </Button>
      </Group>
    </Form>
  );
}

function Candidates({
  result,
  avatarId,
  revision,
  assigned,
  name,
}: {
  result: CoreResult<NpcAvatarCandidateDecksQuery>;
  avatarId: string;
  revision: number;
  assigned: string[];
  name: string;
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href={decksURL(avatarId, name)}>再読み込み</TextLink>
      </ErrorText>
    );
  }
  const decks = result.data.npcDecks;
  switch (decks.__typename) {
    case "ForbiddenError":
      return <ErrorText>この操作をする権限がありません</ErrorText>;
    case "ValidationErrors":
      return (
        <ErrorText>
          条件が正しくありません。{" "}
          <TextLink href={decksURL(avatarId, "")}>条件を外す</TextLink>
        </ErrorText>
      );
    case "NpcDeckConnection":
      return (
        <Stack gap="sm">
          {decks.edges.length === 0 ? (
            <Text>公開中の NPC のデッキがありません</Text>
          ) : (
            <TableScrollContainer minWidth={480}>
              <Table>
                <TableThead>
                  <TableTr>
                    <TableTh>名前</TableTh>
                    <TableTh>合計の枚数</TableTh>
                    <TableTh>操作</TableTh>
                  </TableTr>
                </TableThead>
                <TableTbody>
                  {decks.edges.map(({ node }) => (
                    <TableTr key={node.id}>
                      <TableTd>
                        <TextLink href={`/npc-decks/${node.id}`}>
                          {node.name}
                        </TextLink>
                      </TableTd>
                      <TableTd>{node.totalCount}</TableTd>
                      <TableTd>
                        {assigned.includes(node.id) ? (
                          "割り当て済み"
                        ) : (
                          <SetDecksButton
                            id={avatarId}
                            revision={revision}
                            deckIds={[...assigned, node.id]}
                            kind="assign"
                            label="割り当てる"
                            accessibleName={`${node.name}を割り当てる`}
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
            <TextLink href={decksURL(avatarId, name)}>最初のページへ</TextLink>
            {decks.pageInfo.hasNextPage && decks.pageInfo.endCursor && (
              <>
                {" "}
                <TextLink
                  href={decksURL(avatarId, name, decks.pageInfo.endCursor)}
                >
                  次へ
                </TextLink>
              </>
            )}
          </Text>
        </Stack>
      );
  }
}

function MindsetCandidates({
  result,
  avatarId,
  revision,
  assigned,
  name,
}: {
  result: CoreResult<NpcAvatarCandidateMindsetsQuery>;
  avatarId: string;
  revision: number;
  assigned: string[];
  name: string;
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href={mindsetsURL(avatarId, name)}>再読み込み</TextLink>
      </ErrorText>
    );
  }
  const mindsets = result.data.npcMindsets;
  switch (mindsets.__typename) {
    case "ForbiddenError":
      return <ErrorText>この操作をする権限がありません</ErrorText>;
    case "ValidationErrors":
      return (
        <ErrorText>
          条件が正しくありません。{" "}
          <TextLink href={mindsetsURL(avatarId, "")}>条件を外す</TextLink>
        </ErrorText>
      );
    case "NpcMindsetConnection":
      return (
        <Stack gap="sm">
          {mindsets.edges.length === 0 ? (
            <Text>公開中の NPC の思考パターンがありません</Text>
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
                  {mindsets.edges.map(({ node }) => (
                    <TableTr key={node.id}>
                      <TableTd>
                        <TextLink href={`/npc-mindsets/${node.id}`}>
                          {node.name}
                        </TextLink>
                      </TableTd>
                      <TableTd>
                        {assigned.includes(node.id) ? (
                          "割り当て済み"
                        ) : (
                          <SetMindsetsButton
                            id={avatarId}
                            revision={revision}
                            mindsetIds={[...assigned, node.id]}
                            kind="assign"
                            label="割り当てる"
                            accessibleName={`${node.name}を割り当てる`}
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
            <TextLink href={mindsetsURL(avatarId, name)}>
              最初のページへ
            </TextLink>
            {mindsets.pageInfo.hasNextPage && mindsets.pageInfo.endCursor && (
              <>
                {" "}
                <TextLink
                  href={mindsetsURL(
                    avatarId,
                    name,
                    mindsets.pageInfo.endCursor,
                  )}
                >
                  次へ
                </TextLink>
              </>
            )}
          </Text>
        </Stack>
      );
  }
}
