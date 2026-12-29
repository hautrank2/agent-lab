import { EyeOff, Table2 } from "lucide-react";

import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";

import { fieldKind } from "./data";
import type { SchemaTableCardProps } from "./type";

const count = (n: number, word: string) =>
  `${n.toLocaleString()} ${word}${n === 1 ? "" : "s"}`;

/** Một bảng trong schema: tên, số dòng, ghi chú cho LLM và danh sách field. */
export const SchemaTableCard = ({ schema, settings }: SchemaTableCardProps) => {
  const hidden = settings?.hidden_fields ?? [];

  return (
    <li className={cn(cardVariants(), "studio-schema-table min-w-0 overflow-hidden")}>
      <div className="flex items-start gap-3 p-4">
        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-on-primary-container">
          <Table2 className="size-4" aria-hidden />
        </span>
        <div className="grid min-w-0 flex-1 gap-0.5">
          <h3 className="font-mono text-sm font-semibold break-all">{schema.name}</h3>
          <p className="text-xs text-muted-foreground">
            {schema.n_rows !== null && `~${count(schema.n_rows, "row")} · `}
            {count(schema.fields.length, "field")}
          </p>
          {settings?.description && (
            <p className="mt-1 text-sm break-words">{settings.description}</p>
          )}
        </div>
      </div>
      <ul className="studio-schema-fields max-h-80 divide-y divide-border overflow-y-auto border-t border-border">
        {schema.fields.map((field) => {
          const { icon: Icon, label } = fieldKind(field.type);
          return (
            <li
              key={field.name}
              className="flex items-start gap-2.5 px-4 py-2 font-mono text-xs"
            >
              <span title={label} className="shrink-0 text-muted-foreground">
                <Icon className="mt-px size-3.5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1 break-all">{field.name}</span>
              <span className="max-w-[50%] shrink-0 text-right break-words text-muted-foreground">
                {field.type}
              </span>
            </li>
          );
        })}
      </ul>
      {hidden.length > 0 && (
        <p className="flex gap-2 border-t border-border px-4 py-2.5 text-xs text-muted-foreground">
          <EyeOff className="mt-px size-3.5 shrink-0" aria-hidden />
          <span className="min-w-0 break-words">Hidden: {hidden.join(", ")}</span>
        </p>
      )}
    </li>
  );
};
