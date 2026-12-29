import { EyeOff } from "lucide-react";

import { RangeField } from "~/app/_components/range-field";
import { cardVariants } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { cn } from "~/lib/utils";

import { typeLabels } from "./data";
import { TagInput } from "./tag-input";
import type { DataSourceSectionProps } from "./type";

/** Bảng agent được đọc, field ẩn và giới hạn truy vấn. */
export const TablesSection = ({ editor }: DataSourceSectionProps) => {
  const { draft, tables, probe, probing, fieldsOf, update, updateTable } = editor;
  const { tableWord, tableTitle } = typeLabels(draft.type);

  return (
    <section className={cn(cardVariants(), "studio-form-section grid gap-4 p-5")}>
      <div className="grid gap-0.5">
        <h2 className="studio-display text-lg font-semibold">
          {tableTitle} the agent may read
        </h2>
        <p className="text-sm text-muted-foreground">
          Only the selected {tableWord}s are queried. A short description helps the LLM pick the right one.
          Fields named like <code className="font-mono">password</code>, <code className="font-mono">token</code>,{" "}
          <code className="font-mono">secret</code> are always hidden.
        </p>
      </div>
      <label className="studio-data-source-all flex w-fit cursor-pointer items-start gap-2.5 text-sm">
        <input
          type="checkbox"
          checked={draft.all_tables}
          onChange={(e) => update({ all_tables: e.target.checked })}
          className="mt-0.5 size-4 shrink-0 accent-primary"
        />
        <span className="grid gap-0.5">
          <span className="font-medium">Read all {tableWord}s</span>
          <span className="text-xs text-muted-foreground">
            Up to 100. New {tableWord}s are picked up when the schema is refreshed.
          </span>
        </span>
      </label>
      {tables.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          {probing ? "Reading the database…" : `Test the connection to list the ${tableWord}s.`}
        </p>
      ) : (
        <ul className="studio-data-source-tables grid gap-2">
          {tables.map((table) => (
            <li
              key={table.name}
              data-table-name={table.name}
              className={cn(
                "grid gap-3 rounded-xl border p-3 text-sm transition-colors",
                draft.all_tables || table.selected ? "border-primary bg-primary/5" : "border-border"
              )}
            >
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={draft.all_tables || table.selected}
                  disabled={draft.all_tables}
                  onChange={(e) => updateTable(table.name, { selected: e.target.checked })}
                  className="size-4 accent-primary"
                />
                <span className="truncate font-mono text-[13px] font-medium">{table.name}</span>
                {probe && !probe.tables.includes(table.name) && (
                  <span className="text-xs text-destructive">not found in this database</span>
                )}
              </label>
              {(draft.all_tables || table.selected) && (
                <div className="grid gap-2 pl-7 sm:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
                  <Input
                    value={table.description}
                    onChange={(e) => updateTable(table.name, { description: e.target.value })}
                    placeholder={`What this ${tableWord} holds (for the LLM)`}
                    maxLength={500}
                    className="text-xs"
                  />
                  <div className="flex items-start gap-1.5">
                    <EyeOff className="mt-2.5 size-3.5 shrink-0 text-muted-foreground" aria-hidden />
                    <TagInput
                      value={table.hidden_fields}
                      onChange={(hidden_fields) => updateTable(table.name, { hidden_fields })}
                      suggestions={fieldsOf(table.name)}
                      placeholder="Hidden fields (Enter to add)"
                      aria-label={`Hidden fields of ${table.name}`}
                      className="min-w-0 flex-1"
                    />
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <RangeField
          label="Row limit"
          value={draft.row_limit}
          min={5}
          max={200}
          step={5}
          onChange={(value) => update({ row_limit: value })}
          hint="Rows returned per query; the LLM is told to count / aggregate instead."
        />
        <RangeField
          label="Timeout (s)"
          value={draft.timeout_s}
          min={1}
          max={30}
          step={1}
          onChange={(value) => update({ timeout_s: value })}
          hint="A slower query is cancelled by the database."
        />
      </div>
    </section>
  );
};
