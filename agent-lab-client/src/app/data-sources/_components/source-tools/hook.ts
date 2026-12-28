import { useState } from "react";

import {
  dataSourceToolCreateApi,
  dataSourceToolDeleteApi,
  dataSourceToolTestApi,
  dataSourceToolUpdateApi,
} from "~/lib/agent-api";
import type { AgentDataSourceToolModel, AgentToolCallModel } from "~/types";

import type { SourceToolsProps, ToolFormProps, ToolValuesModel } from "./type";

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Unknown error");

/** Tên tham số trong câu truy vấn, bỏ qua phần trong ngoặc nháy đơn và phép ép kiểu `::`. */
const sqlNames = (text: string) =>
  [...text.matchAll(/'(?:[^']|'')*'|::|:([a-z][a-z0-9_]{0,39})\b/g)].flatMap((match) =>
    match[1] ? [match[1]] : []
  );

/** Trong pipeline MongoDB, tham số là cả một chuỗi JSON: ":status". */
const jsonNames = (text: string) =>
  [...text.matchAll(/":([a-z][a-z0-9_]{0,39})"(?!\s*:)/g)].map((match) => match[1]);

export const useSourceTools = ({ source, onChanged }: SourceToolsProps) => {
  const [editing, setEditing] = useState<AgentDataSourceToolModel | "new" | null>(null);
  const [deleting, setDeleting] = useState<AgentDataSourceToolModel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return {
    editing,
    setEditing,
    deleting,
    askDelete: (tool: AgentDataSourceToolModel | null) => {
      setError(null);
      setDeleting(tool);
    },
    busy,
    error,
    remove: async () => {
      if (!deleting) return;
      setBusy(true);
      try {
        onChanged(await dataSourceToolDeleteApi(source.id, deleting.id));
        setDeleting(null);
      } catch (err) {
        setError(errorText(err));
      } finally {
        setBusy(false);
      }
    },
  };
};

export const useToolForm = ({ source, initial, onChanged, onClose }: ToolFormProps) => {
  const tables = source.table_schemas.map((table) => table.name);
  const picksTable = source.type === "mongodb" || source.type === "huggingface";
  const [values, setValues] = useState<ToolValuesModel>(
    initial ?? {
      name: "",
      description: "",
      parameters: [],
      table: picksTable ? (tables[0] ?? "") : "",
      query: "",
      order_by: "",
    }
  );
  const [args, setArgs] = useState<Record<string, string>>({});
  const [result, setResult] = useState<AgentToolCallModel | null>(null);
  const [busy, setBusy] = useState<"save" | "test" | null>(null);
  const [error, setError] = useState<string | null>(null);

  const used =
    source.type === "mongodb"
      ? jsonNames(values.query)
      : [...sqlNames(values.query), ...sqlNames(values.order_by)];
  const declared = new Set(values.parameters.map((param) => param.name));

  const run = async (kind: "save" | "test", action: () => Promise<void>) => {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(null);
    }
  };

  return {
    values,
    tables,
    picksTable,
    undeclared: [...new Set(used)].filter((name) => !declared.has(name)),
    args,
    result,
    busy,
    error,
    complete:
      values.name !== "" &&
      values.description.trim() !== "" &&
      (values.query.trim() !== "" || source.type === "huggingface"),
    change: (part: Partial<ToolValuesModel>) => {
      setResult(null);
      setValues((prev) => ({ ...prev, ...part }));
    },
    changeArg: (name: string, value: string) => setArgs((prev) => ({ ...prev, [name]: value })),
    save: () =>
      run("save", async () => {
        const saved = initial
          ? await dataSourceToolUpdateApi(source.id, initial.id, values)
          : await dataSourceToolCreateApi(source.id, values);
        onChanged(saved);
        onClose();
      }),
    test: () =>
      run("test", async () => {
        setResult(null);
        // Ô bỏ trống = agent không gửi tham số đó.
        const filled = values.parameters.flatMap(({ name }) =>
          args[name] ? [[name, args[name]]] : []
        );
        setResult(
          await dataSourceToolTestApi(source.id, {
            tool: values,
            arguments: Object.fromEntries(filled),
          })
        );
      }),
  };
};
