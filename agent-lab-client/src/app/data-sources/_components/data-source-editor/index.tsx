"use client";

import {
  Check,
  CircleAlert,
  Database,
  EyeOff,
  PlugZap,
  RefreshCw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { PageHeading } from "~/app/_components/page-heading";
import { RangeField } from "~/app/_components/range-field";
import { ReadOnlyNotice } from "~/components/shared/owner-scope";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Spinner } from "~/components/ui/spinner";
import { formatDateTime, formatMs } from "~/lib/format";
import { cn } from "~/lib/utils";
import { SourceTools } from "../source-tools";
import { useDataSourceEditor } from "./hook";
import { TagInput } from "./tag-input";
import type { DataSourceEditorProps, DataSourceTypeOptionModel } from "./type";

export const dataSourceTypesData: DataSourceTypeOptionModel[] = [
  {
    value: "mongodb",
    label: "MongoDB",
    placeholder: "mongodb://reader:password@localhost:27017/opsdesk",
    tableWord: "collection",
    databaseLabel: "Database",
    uriLabel: "Connection URI",
    uriNote: "Stored on the server only; the page never receives the password back.",
  },
  {
    value: "postgres",
    label: "PostgreSQL",
    placeholder: "postgresql://reader:password@localhost:5432/app",
    tableWord: "table",
    databaseLabel: "Database",
    uriLabel: "Connection URI",
    uriNote: "Stored on the server only; the page never receives the password back.",
  },
  {
    value: "mysql",
    label: "MySQL",
    placeholder: "mysql://reader:password@localhost:3306/app",
    tableWord: "table",
    databaseLabel: "Database",
    uriLabel: "Connection URI",
    uriNote:
      "Stored on the server only; the page never receives the password back. MySQL also covers MariaDB.",
  },
  {
    value: "huggingface",
    label: "Hugging Face",
    placeholder: "https://huggingface.co/datasets/<owner>/<name>",
    tableWord: "split",
    databaseLabel: "Config",
    uriLabel: "Dataset link",
    uriNote:
      "Public datasets only; nothing is downloaded. The agent's filters are sent to Hugging Face, which can be slow on the first filter. Keep the row limit low (5–10) for long text such as CVs.",
  },
];

const textareaClassName =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20";

export const DataSourceEditor = (props: DataSourceEditorProps) => {
  const {
    source,
    setSource,
    draft,
    tables,
    selectedCount,
    fieldsOf,
    probe,
    probing,
    probeError,
    loading,
    loadError,
    saving,
    saveError,
    savedAt,
    refreshing,
    update,
    changeType,
    changeDatabase,
    updateTable,
    testConnection,
    save,
    refreshSchema,
    remove,
  } = useDataSourceEditor(props);
  const typeOption = dataSourceTypesData.find((option) => option.value === draft.type);
  const tableWord = typeOption?.tableWord ?? "table";
  const tableTitle = `${tableWord[0].toUpperCase()}${tableWord.slice(1)}s`;

  return (
    <>
      <PageHeading
        title={source ? source.name : props.sourceId ? "Data source" : "Add data source"}
        description={
          source
            ? `${source.uri_masked} · used by ${source.n_agents} agent(s) · updated ${formatDateTime(source.updated_at)}`
            : "Connect a database the agent can query (read-only). Use a database account that can only read."
        }
        back={{ href: "/data-sources", label: "Data sources" }}
      >
        {source?.is_mine && (
          <Button variant="outline" className="hover:text-destructive" onClick={remove}>
            <Trash2 />
            Delete
          </Button>
        )}
      </PageHeading>
      {source && !source.is_mine && <ReadOnlyNotice what="data source" />}

      {loadError && (
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {loadError}
        </p>
      )}
      {loading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading…
        </p>
      )}

      {!loading && !loadError && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <form
            className="studio-data-source-form grid gap-6"
            onSubmit={(e) => {
              e.preventDefault();
              void save();
            }}
          >
            <section className={cn(cardVariants(), "studio-form-section grid gap-4 p-5")}>
              <h2 className="studio-display text-lg font-semibold">Connection</h2>
              <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto]">
                <label className="grid gap-1.5 text-sm">
                  <span className="font-medium">Name</span>
                  <Input
                    value={draft.name}
                    onChange={(e) => update({ name: e.target.value })}
                    placeholder="OpsDesk"
                    maxLength={80}
                  />
                </label>
                <div className="grid gap-1.5 text-sm">
                  <span className="font-medium">Type</span>
                  <div
                    role="radiogroup"
                    aria-label="Database type"
                    className="studio-data-source-type inline-flex w-fit flex-wrap rounded-lg bg-muted p-0.5"
                  >
                    {dataSourceTypesData.map(({ value, label }) => (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={draft.type === value}
                        // Loại database cố định sau khi tạo.
                        disabled={Boolean(source) && draft.type !== value}
                        onClick={() => changeType(value)}
                        className={cn(
                          "whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-40",
                          draft.type === value ? "bg-primary-container text-on-primary-container" : "text-muted-foreground"
                        )}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Description for the agent</span>
                <textarea
                  rows={2}
                  className={textareaClassName}
                  value={draft.description}
                  onChange={(e) => update({ description: e.target.value })}
                  placeholder="Ticketing, assets and staff of the operations team"
                  maxLength={500}
                />
              </label>
              <div className="grid gap-1.5 text-sm">
                <span className="font-medium">{typeOption?.uriLabel ?? "Connection URI"}</span>
                <div className="flex flex-wrap gap-2">
                  <Input
                    value={draft.uri}
                    onChange={(e) => update({ uri: e.target.value })}
                    placeholder={source ? `${source.uri_masked} (leave empty to keep)` : typeOption?.placeholder}
                    aria-label={typeOption?.uriLabel ?? "Connection URI"}
                    autoComplete="off"
                    spellCheck={false}
                    className="min-w-0 flex-1 font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => void testConnection()}
                    disabled={probing || (!draft.uri.trim() && !source)}
                  >
                    {probing ? <Spinner /> : <PlugZap />}
                    Test connection
                  </Button>
                </div>
                <p className="flex gap-1.5 text-xs text-muted-foreground">
                  <ShieldCheck className="mt-px size-3.5 shrink-0" />
                  {typeOption?.uriNote}
                </p>
                {probeError && (
                  <p className="flex gap-2 text-xs text-destructive">
                    <CircleAlert className="size-3.5 shrink-0" />
                    {probeError}
                  </p>
                )}
                {probe && !probeError && (
                  <p className="flex items-center gap-1.5 text-xs text-emerald-600">
                    <Check className="size-3.5" />
                    Connected in {formatMs(probe.elapsed_ms)} · {probe.tables.length} {tableWord}s
                  </p>
                )}
              </div>
              {probe && (
                <label className="grid gap-1.5 text-sm sm:max-w-xs">
                  <span className="font-medium">{typeOption?.databaseLabel ?? "Database"}</span>
                  {probe.databases.length > 0 ? (
                    <Select value={draft.database} onValueChange={changeDatabase}>
                      <SelectTrigger className="studio-data-source-database w-full">
                        <SelectValue placeholder={`Pick a ${(typeOption?.databaseLabel ?? "database").toLowerCase()}`} />
                      </SelectTrigger>
                      <SelectContent>
                        {probe.databases.map((name) => (
                          <SelectItem key={name} value={name}>
                            {name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  ) : (
                    <Input value={draft.database} readOnly className="font-mono text-xs" />
                  )}
                </label>
              )}
            </section>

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

            <div className="studio-form-actions sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-border bg-background/95 py-4 backdrop-blur">
              <Button type="submit" disabled={saving}>
                {saving && <Spinner />}
                {source ? "Save changes" : "Add data source"}
              </Button>
              <span className="text-sm text-muted-foreground">
                {draft.all_tables ? "All " : ""}
                {selectedCount} {tableWord}
                {selectedCount === 1 ? "" : "s"}
                {draft.all_tables ? "" : " selected"}
              </span>
              {savedAt && (
                <span className="flex items-center gap-1 text-sm text-emerald-600">
                  <Check className="size-4" /> Saved
                </span>
              )}
              {saveError && (
                <span className="flex items-center gap-1.5 text-sm text-destructive">
                  <CircleAlert className="size-4 shrink-0" />
                  {saveError}
                </span>
              )}
            </div>
          </form>

          <aside className={cn(cardVariants(), "studio-data-source-schema grid gap-3 p-5 xl:sticky xl:top-6 xl:row-span-2")}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="studio-display flex items-center gap-2 text-lg font-semibold">
                <Database className="size-4 text-primary" />
                Schema sent to the LLM
              </h2>
              {source && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={refreshSchema}
                  disabled={refreshing}
                  aria-label="Read the schema again"
                >
                  {refreshing ? <Spinner /> : <RefreshCw />}
                </Button>
              )}
            </div>
            {source ? (
              <>
                <p className="text-xs text-muted-foreground">
                  Read {source.inspected_at ? formatDateTime(source.inspected_at) : "—"}
                  {draft.type === "mongodb" && " from a sample of 20 documents per collection"}. Hidden fields are
                  left out.
                </p>
                <ul className="grid gap-3">
                  {source.table_schemas.map((schema) => (
                    <li key={schema.name} className="grid gap-1">
                      <p className="flex items-baseline justify-between gap-2 font-mono text-xs font-semibold">
                        {schema.name}
                        {schema.n_rows !== null && (
                          <span className="font-sans font-normal text-muted-foreground">
                            ~{schema.n_rows.toLocaleString()} rows
                          </span>
                        )}
                      </p>
                      <p className="flex flex-wrap gap-1">
                        {schema.fields.map((field) => (
                          <span
                            key={field.name}
                            className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px]"
                            title={field.type}
                          >
                            {field.name}
                            <span className="text-muted-foreground"> {field.type}</span>
                          </span>
                        ))}
                      </p>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                After saving, the server reads the columns of each selected {tableWord}. The agent receives this
                schema in its system prompt so it can write correct queries.
              </p>
            )}
          </aside>
          {source && <SourceTools source={source} onChanged={setSource} />}
        </div>
      )}
    </>
  );
};
