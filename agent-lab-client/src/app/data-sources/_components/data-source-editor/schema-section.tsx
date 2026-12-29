import { RefreshCw } from "lucide-react";

import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { formatDateTime } from "~/lib/format";
import { cn } from "~/lib/utils";

import { typeLabels } from "./data";
import { SchemaTableCard } from "./schema-table-card";
import type { DataSourceSectionProps } from "./type";

/** Schema đã đọc từ database, gửi cho LLM: mỗi bảng một card. */
export const SchemaSection = ({ editor }: DataSourceSectionProps) => {
  const { source, draft, refreshing, refreshSchema } = editor;
  const { tableWord } = typeLabels(draft.type);

  if (!source) {
    return (
      <section
        className={cn(cardVariants(), "studio-data-source-schema grid gap-3 p-5")}
      >
        <h2 className="studio-display text-lg font-semibold">Schema sent to the LLM</h2>
        <p className="text-sm text-muted-foreground">
          After saving, the server reads the columns of each selected {tableWord}. The agent
          receives this schema in its system prompt so it can write correct queries.
        </p>
      </section>
    );
  }

  return (
    <section className="studio-data-source-schema grid gap-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="grid max-w-prose gap-0.5">
          <h2 className="studio-display text-lg font-semibold">Schema sent to the LLM</h2>
          <p className="text-sm text-muted-foreground">
            Read {source.inspected_at ? formatDateTime(source.inspected_at) : "—"}
            {source.type === "mongodb" && " from a sample of 20 documents per collection"}.
            Hidden fields are left out.
          </p>
        </div>
        <Button
          variant="secondary"
          className="studio-schema-refresh"
          onClick={refreshSchema}
          disabled={refreshing}
        >
          <RefreshCw className={cn(refreshing && "animate-spin")} /> Refresh
        </Button>
      </div>
      {source.table_schemas.length === 0 ? (
        <p className="rounded-lg border border-dashed border-border p-4 text-sm text-muted-foreground">
          No {tableWord}s read yet.
        </p>
      ) : (
        <ul className="studio-schema-tables grid items-start gap-4 lg:grid-cols-2">
          {source.table_schemas.map((schema) => (
            <SchemaTableCard
              key={schema.name}
              schema={schema}
              settings={source.tables.find((table) => table.name === schema.name)}
            />
          ))}
        </ul>
      )}
    </section>
  );
};
