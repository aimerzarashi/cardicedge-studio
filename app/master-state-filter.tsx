import { Checkbox, Fieldset, Group } from "@mantine/core";
import type { Publication } from "@/graphql/graphql";
import {
  AVAILABILITIES,
  PUBLICATIONS,
  type StateFilter,
} from "@/lib/master-state";

// 一覧の絞り込みの、使用可否と公開の欄（どの種類のマスタでも同じ）
export function MasterStateFilter({ filter }: { filter: StateFilter }) {
  return (
    <>
      <Fieldset legend="使用可否" variant="unstyled">
        <Group gap="md">
          {AVAILABILITIES.map(({ value, label }) => (
            <Checkbox
              key={value}
              name="availability"
              value={value}
              label={label}
              defaultChecked={filter.availabilities.includes(value)}
            />
          ))}
        </Group>
      </Fieldset>
      <PublicationFilter publications={filter.publications} />
    </>
  );
}

export function PublicationFilter({
  publications,
}: {
  publications: Publication[];
}) {
  return (
    <Fieldset legend="公開" variant="unstyled">
      <Group gap="md">
        {PUBLICATIONS.map(({ value, label }) => (
          <Checkbox
            key={value}
            name="publication"
            value={value}
            label={label}
            defaultChecked={publications.includes(value)}
          />
        ))}
      </Group>
    </Fieldset>
  );
}
