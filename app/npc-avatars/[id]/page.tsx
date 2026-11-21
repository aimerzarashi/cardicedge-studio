import {
  Button,
  Group,
  Paper,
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
import { graphql } from "@/graphql";
import type {
  NpcAvatarCandidateDecksQuery,
  NpcAvatarCandidateDecksQueryVariables,
  NpcAvatarCandidateMindsetsQuery,
  NpcAvatarCandidateMindsetsQueryVariables,
} from "@/graphql/graphql";
import { type CoreResult, callCore } from "@/lib/core";
import { dateTimeFormat } from "@/lib/format";
import { first } from "@/lib/search-params";
import { STATUS_LABELS } from "@/lib/status";
import { DeleteDeck } from "../../delete-deck";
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
  query NpcAvatarCandidateDecks($filter: NpcDeckFilter, $after: String) {
    npcDecks(filter: $filter, after: $after) {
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
  query NpcAvatarCandidateMindsets($filter: NpcMindsetFilter, $after: String) {
    npcMindsets(filter: $filter, after: $after) {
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

// デッキ・思考パターンを探す条件は URL に持つ（再読み込み・共有で同じ画面に戻るため）。2 つの探す欄は同じ画面にあるため、
// 思考パターンの側の名前は mindsetName、次のページは mindsetAfter とし、片方を変えてももう片方の条件を残す
type Search = {
  name: string;
  after?: string;
  mindsetName: string;
  mindsetAfter?: string;
};

function pageURL(id: string, search: Search): string {
  const params = new URLSearchParams();
  if (search.name !== "") {
    params.set("name", search.name);
  }
  if (search.after !== undefined) {
    params.set("after", search.after);
  }
  if (search.mindsetName !== "") {
    params.set("mindsetName", search.mindsetName);
  }
  if (search.mindsetAfter !== undefined) {
    params.set("mindsetAfter", search.mindsetAfter);
  }
  const query = params.toString();
  return query === "" ? `/npc-avatars/${id}` : `/npc-avatars/${id}?${query}`;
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

export default async function NpcAvatarPage({
  params,
  searchParams,
}: PageProps<"/npc-avatars/[id]">) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return <NotFound />;
  }
  const search = await searchParams;
  const name = first(search.name) ?? "";
  const after = first(search.after);
  const mindsetName = first(search.mindsetName) ?? "";
  const mindsetAfter = first(search.mindsetAfter);
  const current: Search = { name, after, mindsetName, mindsetAfter };

  const variables: NpcAvatarCandidateDecksQueryVariables = {
    filter: {
      // 空の入力欄は「絞り込まない」。空白だけは core が入力の誤りにする
      ...(name !== "" && { nameContains: name }),
      // 公開中でないデッキは割り当てられない（core が誤りにする）ため、選べるのは公開中だけ
      statuses: ["PUBLISHED"],
    },
    after,
  };
  const mindsetVariables: NpcAvatarCandidateMindsetsQueryVariables = {
    filter: {
      ...(mindsetName !== "" && { nameContains: mindsetName }),
      // 公開中でない思考パターンは割り当てられない（core が誤りにする）ため、選べるのは公開中だけ
      statuses: ["PUBLISHED"],
    },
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
          <TextLink href={pageURL(id, current)}>再読み込み</TextLink>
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

  return (
    <PageShell
      title={avatar.name}
      links={<TextLink href="/npc-avatars">NPC のアバターの一覧へ</TextLink>}
    >
      <dl className="ds-dl">
        <dt>状態</dt>
        <dd>{STATUS_LABELS[avatar.status]}</dd>
        <dt>登録日時</dt>
        <dd>{dateTimeFormat.format(new Date(avatar.registeredAt))}</dd>
        <dt>更新日時</dt>
        <dd>{dateTimeFormat.format(new Date(avatar.updatedAt))}</dd>
      </dl>

      <Stack component="section" gap="sm" aria-labelledby="status-heading">
        <SectionTitle id="status-heading">公開</SectionTitle>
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
      </Stack>

      <Stack component="section" gap="sm" aria-labelledby="decks-heading">
        <SectionTitle id="decks-heading">使うデッキ</SectionTitle>
        {avatar.status !== "DRAFT" && (
          <Text>公開中・使用不可の NPC のアバターは変えられません</Text>
        )}
        {avatar.decks.length === 0 ? (
          <Text>
            デッキを割り当てていません。
            {avatar.status === "DRAFT" &&
              "下の「デッキを探す」から、公開中の NPC のデッキを割り当ててください"}
          </Text>
        ) : (
          <TableScrollContainer minWidth={640}>
            <Table>
              <TableThead>
                <TableTr>
                  <TableTh>名前</TableTh>
                  <TableTh>状態</TableTh>
                  {avatar.status === "DRAFT" && <TableTh>操作</TableTh>}
                </TableTr>
              </TableThead>
              <TableTbody>
                {avatar.decks.map((deck) => (
                  <TableTr key={deck.id}>
                    <TableTd>
                      <TextLink href={`/npc-decks/${deck.id}`}>
                        {deck.name}
                      </TextLink>
                    </TableTd>
                    <TableTd>{STATUS_LABELS[deck.status]}</TableTd>
                    {avatar.status === "DRAFT" && (
                      <TableTd>
                        <SetDecksButton
                          id={avatar.id}
                          revision={avatar.revision}
                          deckIds={avatar.decks
                            .map(({ id }) => id)
                            .filter((deckId) => deckId !== deck.id)}
                          kind="unassign"
                          label="外す"
                          accessibleName={`${deck.name}を外す`}
                        />
                      </TableTd>
                    )}
                  </TableTr>
                ))}
              </TableTbody>
            </Table>
          </TableScrollContainer>
        )}
      </Stack>

      <Stack component="section" gap="sm" aria-labelledby="mindsets-heading">
        <SectionTitle id="mindsets-heading">使う思考パターン</SectionTitle>
        {avatar.mindsets.length === 0 ? (
          <Text>
            思考パターンを割り当てていません。
            {avatar.status === "DRAFT" &&
              "下の「思考パターンを探す」から、公開中の NPC の思考パターンを割り当ててください"}
          </Text>
        ) : (
          <TableScrollContainer minWidth={640}>
            <Table>
              <TableThead>
                <TableTr>
                  <TableTh>名前</TableTh>
                  <TableTh>状態</TableTh>
                  {avatar.status === "DRAFT" && <TableTh>操作</TableTh>}
                </TableTr>
              </TableThead>
              <TableTbody>
                {avatar.mindsets.map((mindset) => (
                  <TableTr key={mindset.id}>
                    <TableTd>
                      <TextLink href={`/npc-mindsets/${mindset.id}`}>
                        {mindset.name}
                      </TextLink>
                    </TableTd>
                    <TableTd>{STATUS_LABELS[mindset.status]}</TableTd>
                    {avatar.status === "DRAFT" && (
                      <TableTd>
                        <SetMindsetsButton
                          id={avatar.id}
                          revision={avatar.revision}
                          mindsetIds={avatar.mindsets
                            .map(({ id }) => id)
                            .filter((mindsetId) => mindsetId !== mindset.id)}
                          kind="unassign"
                          label="外す"
                          accessibleName={`${mindset.name}を外す`}
                        />
                      </TableTd>
                    )}
                  </TableTr>
                ))}
              </TableTbody>
            </Table>
          </TableScrollContainer>
        )}
      </Stack>

      {avatar.status === "DRAFT" && (
        <>
          <Stack
            component="section"
            gap="sm"
            aria-labelledby="candidates-heading"
          >
            <SectionTitle id="candidates-heading">デッキを探す</SectionTitle>
            <Paper p="md">
              <Form action={`/npc-avatars/${avatar.id}`}>
                {mindsetName !== "" && (
                  <input type="hidden" name="mindsetName" value={mindsetName} />
                )}
                <Group align="flex-end">
                  <TextInput label="名前" name="name" defaultValue={name} />
                  <Button type="submit" variant="default">
                    絞り込む
                  </Button>
                </Group>
              </Form>
            </Paper>
            <Candidates
              result={candidates}
              avatarId={avatar.id}
              revision={avatar.revision}
              assigned={avatar.decks.map(({ id }) => id)}
              current={current}
            />
          </Stack>

          <Stack
            component="section"
            gap="sm"
            aria-labelledby="mindset-candidates-heading"
          >
            <SectionTitle id="mindset-candidates-heading">
              思考パターンを探す
            </SectionTitle>
            <Paper p="md">
              <Form action={`/npc-avatars/${avatar.id}`}>
                {name !== "" && (
                  <input type="hidden" name="name" value={name} />
                )}
                <Group align="flex-end">
                  <TextInput
                    label="名前"
                    name="mindsetName"
                    defaultValue={mindsetName}
                  />
                  <Button type="submit" variant="default">
                    絞り込む
                  </Button>
                </Group>
              </Form>
            </Paper>
            <MindsetCandidates
              result={mindsetCandidates}
              avatarId={avatar.id}
              revision={avatar.revision}
              assigned={avatar.mindsets.map(({ id }) => id)}
              current={current}
            />
          </Stack>

          <Stack component="section" gap="sm" aria-labelledby="rename-heading">
            <SectionTitle id="rename-heading">名前の変更</SectionTitle>
            <RenameDeckForm
              action={renameNpcAvatar}
              id={avatar.id}
              revision={avatar.revision}
              name={avatar.name}
            />
          </Stack>

          <Stack component="section" gap="sm" aria-labelledby="delete-heading">
            <SectionTitle id="delete-heading">削除</SectionTitle>
            <DeleteDeck
              action={deleteNpcAvatar}
              id={avatar.id}
              revision={avatar.revision}
              name={avatar.name}
            />
          </Stack>
        </>
      )}
    </PageShell>
  );
}

function Candidates({
  result,
  avatarId,
  revision,
  assigned,
  current,
}: {
  result: CoreResult<NpcAvatarCandidateDecksQuery>;
  avatarId: string;
  revision: number;
  assigned: string[];
  current: Search;
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href={pageURL(avatarId, current)}>再読み込み</TextLink>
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
          <TextLink href={`/npc-avatars/${avatarId}`}>条件を外す</TextLink>
        </ErrorText>
      );
    case "NpcDeckConnection":
      return (
        <Stack gap="sm">
          {decks.edges.length === 0 ? (
            <Text>公開中の NPC のデッキがありません</Text>
          ) : (
            <TableScrollContainer minWidth={640}>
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
            <TextLink
              href={pageURL(avatarId, { ...current, after: undefined })}
            >
              最初のページへ
            </TextLink>
            {decks.pageInfo.hasNextPage && decks.pageInfo.endCursor && (
              <>
                {" "}
                <TextLink
                  href={pageURL(avatarId, {
                    ...current,
                    after: decks.pageInfo.endCursor,
                  })}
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
  current,
}: {
  result: CoreResult<NpcAvatarCandidateMindsetsQuery>;
  avatarId: string;
  revision: number;
  assigned: string[];
  current: Search;
}) {
  if (!result.ok) {
    return (
      <ErrorText>
        core に接続できません。時間をおいて再読み込みしてください。{" "}
        <TextLink href={pageURL(avatarId, current)}>再読み込み</TextLink>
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
          <TextLink
            href={pageURL(avatarId, {
              ...current,
              mindsetName: "",
              mindsetAfter: undefined,
            })}
          >
            条件を外す
          </TextLink>
        </ErrorText>
      );
    case "NpcMindsetConnection":
      return (
        <Stack gap="sm">
          {mindsets.edges.length === 0 ? (
            <Text>公開中の NPC の思考パターンがありません</Text>
          ) : (
            <TableScrollContainer minWidth={640}>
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
            <TextLink
              href={pageURL(avatarId, { ...current, mindsetAfter: undefined })}
            >
              最初のページへ
            </TextLink>
            {mindsets.pageInfo.hasNextPage && mindsets.pageInfo.endCursor && (
              <>
                {" "}
                <TextLink
                  href={pageURL(avatarId, {
                    ...current,
                    mindsetAfter: mindsets.pageInfo.endCursor,
                  })}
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
