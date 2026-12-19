import { Checkbox, Fieldset, Group } from "@mantine/core";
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
      <Fieldset legend="公開" variant="unstyled">
        <Group gap="md">
          {PUBLICATIONS.map(({ value, label }) => (
            <Checkbox
              key={value}
              name="publication"
              value={value}
              label={label}
              defaultChecked={filter.publications.includes(value)}
            />
          ))}
        </Group>
      </Fieldset>
    </>
  );
}
