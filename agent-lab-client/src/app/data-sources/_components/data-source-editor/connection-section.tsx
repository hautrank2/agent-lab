import { Check, CircleAlert, PlugZap, ShieldCheck } from "lucide-react";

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
import { formatMs } from "~/lib/format";
import { cn } from "~/lib/utils";

import { dataSourceTypesData, typeLabels } from "./data";
import type { DataSourceSectionProps } from "./type";

const textareaClassName =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20";

/** Tên, loại database, URI và nút thử kết nối. */
export const ConnectionSection = ({ editor }: DataSourceSectionProps) => {
  const { source, draft, probe, probing, probeError, update, changeType, changeDatabase, testConnection } = editor;
  const { option: typeOption, tableWord } = typeLabels(draft.type);

  return (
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
  );
};
