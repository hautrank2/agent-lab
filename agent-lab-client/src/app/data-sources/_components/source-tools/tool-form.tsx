"use client";

import { FlaskConical } from "lucide-react";

import { ToolCallList } from "~/app/qa/_components/qa-app/tool-call-list";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { useToolForm } from "./hook";
import { ToolParameters } from "./tool-parameters";
import type { ToolFormProps, ToolQueryCopyData } from "./type";

const sqlHint =
  "One SELECT, read-only. Values are filled in safely, so write :month without quotes. For an optional parameter: (:month IS NULL OR month = :month).";

const queryCopyData: ToolQueryCopyData = {
  postgres: {
    label: "SQL",
    placeholder: "SELECT count(*) AS orders\nFROM orders\nWHERE month = :month",
    hint: sqlHint,
  },
  mysql: {
    label: "SQL",
    placeholder: "SELECT count(*) AS orders\nFROM orders\nWHERE month = :month",
    hint: sqlHint,
  },
  mongodb: {
    label: "Pipeline (JSON)",
    tableLabel: "Collection",
    placeholder: '[\n  {"$match": {"status": ":status"}},\n  {"$count": "tickets"}\n]',
    hint: 'A read-only aggregation pipeline. Put a parameter in quotes as a whole value: ":status". A filter whose optional parameter is left empty is dropped.',
  },
  huggingface: {
    label: "Filter (WHERE)",
    tableLabel: "Split",
    placeholder: "\"Experience Years\" >= :years AND \"CV\" ILIKE '%' || :skill || '%'",
    hint: "The condition only, without WHERE. Column names with spaces go in double quotes. Leave it empty to return every row.",
  },
};

const fieldClass = "grid min-w-0 gap-1.5 text-sm font-medium";
const noteClass = "text-xs leading-5 font-normal text-muted-foreground";
const textareaClass =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 font-normal outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20";

/** Tạo, sửa và chạy thử một tool của data source. */
export const ToolForm = (props: ToolFormProps) => {
  const f = useToolForm(props);
  const copy = queryCopyData[props.source.type];

  return (
    <Dialog open onOpenChange={(open) => !open && !f.busy && props.onClose()}>
      <DialogContent className="studio-tool-form max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{props.initial ? "Edit tool" : "Add tool"}</DialogTitle>
          <DialogDescription>
            Every agent that uses {props.source.name} can call this tool. The agent fills in the
            parameters; it cannot change the query.
          </DialogDescription>
        </DialogHeader>
        <form
          className="grid min-w-0 gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            void f.save();
          }}
        >
          <label className={fieldClass}>
            Name
            <Input
              autoFocus
              maxLength={48}
              placeholder="orders_by_month"
              className="font-mono text-xs"
              value={f.values.name}
              // Gõ tự nhiên "Orders by month" cũng thành tên hợp lệ.
              onChange={(event) =>
                f.change({
                  name: event.target.value
                    .toLowerCase()
                    .replace(/[\s-]+/g, "_")
                    .replace(/[^a-z0-9_]/g, "")
                    .replace(/^[^a-z]+/, ""),
                })
              }
            />
          </label>
          <label className={fieldClass}>
            When to use it
            <textarea
              rows={2}
              maxLength={1000}
              placeholder="Count the orders of one month"
              className={textareaClass}
              value={f.values.description}
              onChange={(event) => f.change({ description: event.target.value })}
            />
            <span className={noteClass}>The agent picks a tool by reading this.</span>
          </label>
          {f.picksTable && (
            <div className={fieldClass}>
              {copy.tableLabel}
              <Select value={f.values.table} onValueChange={(table) => f.change({ table })}>
                <SelectTrigger aria-label={copy.tableLabel} className="w-full font-normal">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {f.tables.map((name) => (
                    <SelectItem key={name} value={name}>
                      {name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}
          <label className={fieldClass}>
            {copy.label}
            <textarea
              rows={6}
              maxLength={10_000}
              spellCheck={false}
              placeholder={copy.placeholder}
              className={cn(textareaClass, "font-mono text-xs")}
              value={f.values.query}
              onChange={(event) => f.change({ query: event.target.value })}
            />
            <span className={noteClass}>{copy.hint}</span>
          </label>
          {props.source.type === "huggingface" && (
            <label className={fieldClass}>
              Order by (optional)
              <Input
                maxLength={500}
                placeholder={'"Experience Years" DESC'}
                className="font-mono text-xs"
                value={f.values.order_by}
                onChange={(event) => f.change({ order_by: event.target.value })}
              />
            </label>
          )}
          <ToolParameters
            undeclared={f.undeclared}
            parameters={f.values.parameters}
            onChange={(parameters) => f.change({ parameters })}
          />

          <section
            aria-label="Try it"
            className="studio-tool-test grid min-w-0 gap-3 rounded-xl bg-muted/40 p-4"
          >
            {f.values.parameters.length > 0 && (
              <div className="grid gap-3 sm:grid-cols-2">
                {f.values.parameters.map((param, index) => (
                  <label key={index} className={fieldClass}>
                    <span className="truncate font-mono text-xs">
                      {param.name}
                      {!param.required && (
                        <span className="font-sans font-normal text-muted-foreground">
                          {" "}
                          (optional)
                        </span>
                      )}
                    </span>
                    <Input
                      type={param.type === "date" ? "date" : "text"}
                      placeholder={param.type === "boolean" ? "true or false" : undefined}
                      value={f.args[param.name] ?? ""}
                      onChange={(event) => f.changeArg(param.name, event.target.value)}
                    />
                  </label>
                ))}
              </div>
            )}
            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="button"
                variant="secondary"
                className="studio-tool-run-test"
                disabled={!f.complete || f.busy !== null}
                onClick={() => void f.test()}
              >
                {f.busy === "test" ? <Spinner /> : <FlaskConical />} Test
              </Button>
              <span className={noteClass}>Runs on the real database, read-only.</span>
            </div>
            {f.result && (
              <div role="status" className="grid min-w-0 gap-2">
                {f.result.error ? (
                  <p className="text-sm break-words text-destructive">{f.result.error}</p>
                ) : (
                  <ToolCallList calls={[f.result]} open />
                )}
              </div>
            )}
          </section>

          {f.error && (
            <p role="alert" className="text-sm break-words text-destructive">
              {f.error}
            </p>
          )}
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              disabled={f.busy !== null}
              onClick={props.onClose}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={!f.complete || f.busy !== null}>
              {f.busy === "save" && <Spinner />} {props.initial ? "Save" : "Add"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
};
