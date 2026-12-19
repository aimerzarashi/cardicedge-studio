import type { Availability, Publication } from "@/graphql/graphql";

// マスタの状態は、どの種類でも使用可否と公開の 2 つで、互いに独立している（core#231）。
// Record<string, string> にしないのは、値が core に加わったときに足し忘れると、型検査に引っかからず欄が黙って空になるため
export const AVAILABILITY_LABELS: Record<Availability, string> = {
  AVAILABLE: "使用可",
  UNAVAILABLE: "使用不可",
};

export const PUBLICATION_LABELS: Record<Publication, string> = {
  UNPUBLISHED: "未公開",
  PUBLISHED: "公開済み",
  CHANGED: "変更あり",
};

// 絞り込みの選択肢の並びは、表示名の対応の並びと同じ
export const AVAILABILITIES = (
  Object.entries(AVAILABILITY_LABELS) as [Availability, string][]
).map(([value, label]) => ({ value, label }));

export const PUBLICATIONS = (
  Object.entries(PUBLICATION_LABELS) as [Publication, string][]
).map(([value, label]) => ({ value, label }));

export function isAvailability(value: string): value is Availability {
  return AVAILABILITIES.some((item) => item.value === value);
}

export function isPublication(value: string): value is Publication {
  return PUBLICATIONS.some((item) => item.value === value);
}

export type StateFilter = {
  availabilities: Availability[];
  publications: Publication[];
};

// 1 つも選ばなければすべて（core は空のリストを入力の誤りにするため送らない）
export function stateFilterInput(filter: StateFilter): Partial<StateFilter> {
  return {
    ...(filter.availabilities.length > 0 && {
      availabilities: filter.availabilities,
    }),
    ...(filter.publications.length > 0 && {
      publications: filter.publications,
    }),
  };
}

export function appendStateFilter(
  params: URLSearchParams,
  filter: StateFilter,
): void {
  for (const availability of filter.availabilities) {
    params.append("availability", availability);
  }
  for (const publication of filter.publications) {
    params.append("publication", publication);
  }
}
