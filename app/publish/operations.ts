// 画面（Server Action・ページ）と tests/ の両方が読むため、server-only や "use server" のファイルには置かない
// （"use server" のファイルは非同期の関数しか export できず、server-only はテストの Node から読めない）。
// 操作の名前は全体で一意にする（codegen の決まり）
import { graphql } from "@/graphql";

export const publishCandidatesQuery = graphql(`
  query PublishCandidates($filter: PublishCandidateFilter) {
    publishCandidates(filter: $filter) {
      __typename
      ... on PublishCandidates {
        candidates {
          kind
          id
          name
          availability
          publication
          revision
        }
      }
    }
  }
`);

export const publishMastersMutation = graphql(`
  mutation PublishMasters($input: PublishMastersInput!) {
    publishMasters(input: $input) {
      __typename
      ... on PublishMastersSuccess {
        results {
          kind
          id
          outcome {
            __typename
            ... on MasterPublished {
              revision
            }
            ... on MasterPublishRefused {
              problems {
                __typename
                ... on DeckTotalCardCountMismatchedProblem {
                  totalCount
                  requiredCount
                }
                ... on DeckCardDuplicatesExceededProblem {
                  cards {
                    name
                  }
                  maxCount
                }
                ... on AssignmentMissingProblem {
                  kind
                }
                ... on ReferencesUnavailableProblem {
                  references {
                    kind
                    name
                  }
                }
                ... on ReferencesUnpublishedProblem {
                  references {
                    kind
                    name
                  }
                }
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
            }
          }
        }
      }
    }
  }
`);
