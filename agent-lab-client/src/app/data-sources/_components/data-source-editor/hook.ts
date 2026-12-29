import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  dataSourceCreateApi,
  dataSourceDeleteApi,
  dataSourceGetApi,
  dataSourceProbeApi,
  dataSourceRefreshSchemaApi,
  dataSourceUpdateApi,
} from "~/lib/agent-api";
import type {
  AgentDataSourceInputModel,
  AgentDataSourceModel,
  AgentDataSourceProbeModel,
  AgentDataSourceType,
} from "~/types";
import type {
  DataSourceDraftModel,
  DataSourceTableDraftModel,
  DataSourceTabType,
  UseDataSourceEditorProps,
} from "./type";

const errorText = (err: unknown) => (err instanceof Error ? err.message : "Unknown error");

const tabs: DataSourceTabType[] = ["connection", "tables", "schema"];

const toTab = (value?: string): DataSourceTabType =>
  tabs.find((tab) => tab === value) ?? "connection";

const emptyDraft: DataSourceDraftModel = {
  name: "",
  description: "",
  type: "mongodb",
  uri: "",
  database: "",
  all_tables: false,
  row_limit: 50,
  timeout_s: 5,
};

/** Gộp bảng đang có trên form với danh sách bảng vừa đọc từ database (giữ ghi chú đã nhập). */
const mergeTables = (current: DataSourceTableDraftModel[], names: string[]) => {
  const byName = new Map(current.map((table) => [table.name, table]));
  const merged = names.map(
    (name) =>
      byName.get(name) ?? {
        name,
        description: "",
        hidden_fields: [],
        selected: false,
      }
  );
  // Bảng đã chọn mà database không còn: vẫn giữ để người dùng thấy và tự bỏ.
  const missing = current.filter((table) => table.selected && !names.includes(table.name));
  return [...merged, ...missing];
};

export const useDataSourceEditor = ({ sourceId, initialTab }: UseDataSourceEditorProps) => {
  const router = useRouter();
  const [source, setSource] = useState<AgentDataSourceModel | null>(null);
  const [tab, setTab] = useState(() => toTab(initialTab));
  const [draft, setDraft] = useState<DataSourceDraftModel>(emptyDraft);
  const [tables, setTables] = useState<DataSourceTableDraftModel[]>([]);
  const [probe, setProbe] = useState<AgentDataSourceProbeModel | null>(null);
  const [probing, setProbing] = useState(false);
  const [probeError, setProbeError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const runProbe = async (next: DataSourceDraftModel, id?: string) => {
    setProbing(true);
    setProbeError(null);
    try {
      const result = await dataSourceProbeApi({
        type: next.type,
        uri: next.uri.trim(),
        source_id: next.uri.trim() ? undefined : id,
        database: next.database,
      });
      setProbe(result);
      setDraft((prev) => ({ ...prev, database: prev.database || result.database }));
      setTables((prev) => mergeTables(prev, result.tables));
    } catch (err) {
      setProbe(null);
      setProbeError(errorText(err));
    } finally {
      setProbing(false);
    }
  };

  useEffect(() => {
    if (!sourceId) return;
    const controller = new AbortController();
    dataSourceGetApi(sourceId, controller.signal)
      .then((loaded) => {
        const next = {
          name: loaded.name,
          description: loaded.description,
          type: loaded.type,
          uri: "",
          database: loaded.database,
          all_tables: loaded.all_tables,
          row_limit: loaded.row_limit,
          timeout_s: loaded.timeout_s,
        };
        setSource(loaded);
        setDraft(next);
        setTables(loaded.tables.map((table) => ({ ...table, selected: true })));
        // Liệt kê luôn các bảng khác của database (dùng URI đã lưu ở server).
        void runProbe(next, loaded.id);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(err));
      });
    return () => controller.abort();
  }, [sourceId]);

  /** Đổi tab và ghi vào URL để tải lại trang vẫn ở đúng tab. */
  const changeTab = (value: string) => {
    const next = toTab(value);
    setTab(next);
    if (source) window.history.replaceState(null, "", `?tab=${next}`);
  };

  /** Báo lỗi và mở đúng tab có ô cần sửa. */
  const failOn = (next: DataSourceTabType, message: string) => {
    changeTab(next);
    setSaveError(message);
  };

  const update = (patch: Partial<DataSourceDraftModel>) => {
    setSavedAt(null);
    setDraft((prev) => ({ ...prev, ...patch }));
  };

  const changeType = (type: AgentDataSourceType) => {
    update({ type, database: "" });
    setProbe(null);
    setTables((prev) => prev.filter((table) => table.selected));
  };

  const changeDatabase = (database: string) => {
    const next = { ...draft, database };
    update({ database });
    setTables([]);
    void runProbe(next, source?.id);
  };

  const updateTable = (name: string, patch: Partial<DataSourceTableDraftModel>) => {
    setSavedAt(null);
    setTables((prev) => prev.map((table) => (table.name === name ? { ...table, ...patch } : table)));
  };

  const selected = tables.filter((table) => table.selected);

  const save = async () => {
    setSaveError(null);
    if (!draft.name.trim()) return failOn("connection", "Name is required");
    if (!source && !draft.uri.trim()) return failOn("connection", "Enter the connection URI");
    if (!draft.all_tables && selected.length === 0) {
      return failOn("tables", "Select at least one table / collection, or read all of them");
    }

    const body: AgentDataSourceInputModel = {
      name: draft.name.trim(),
      description: draft.description.trim(),
      type: draft.type,
      database: draft.database,
      all_tables: draft.all_tables,
      row_limit: draft.row_limit,
      timeout_s: draft.timeout_s,
      // Đọc tất cả: chỉ gửi bảng có ghi chú / field ẩn; còn lại là các bảng đã chọn.
      tables: (draft.all_tables
        ? tables.filter((table) => table.description.trim() || table.hidden_fields.length > 0)
        : selected
      ).map(({ name, description, hidden_fields }) => ({
        name,
        description: description.trim(),
        hidden_fields,
      })),
      ...(draft.uri.trim() ? { uri: draft.uri.trim() } : {}),
    };
    setSaving(true);
    try {
      if (source) {
        // Loại database cố định sau khi tạo — đổi loại thì tạo data source mới.
        const changes: Partial<AgentDataSourceInputModel> = { ...body };
        delete changes.type;
        setSource(await dataSourceUpdateApi(source.id, changes));
        setDraft((prev) => ({ ...prev, uri: "" }));
        setSavedAt(Date.now());
      } else {
        const created = await dataSourceCreateApi(body);
        router.replace(`/data-sources/${created.id}`);
      }
    } catch (err) {
      setSaveError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const refreshSchema = async () => {
    if (!source) return;
    setSaveError(null);
    setRefreshing(true);
    try {
      setSource(await dataSourceRefreshSchemaApi(source.id));
    } catch (err) {
      setSaveError(errorText(err));
    } finally {
      setRefreshing(false);
    }
  };

  const remove = async () => {
    if (!source) return;
    const used = source.n_agents ? ` It is used by ${source.n_agents} agent(s).` : "";
    if (!window.confirm(`Delete data source "${source.name}"?${used} The database itself is not touched.`)) {
      return;
    }
    try {
      await dataSourceDeleteApi(source.id);
      router.push("/data-sources");
    } catch (err) {
      setSaveError(errorText(err));
    }
  };

  return {
    source,
    tab,
    changeTab,
    draft,
    tables,
    selectedCount: draft.all_tables ? tables.length : selected.length,
    // Field của từng bảng (từ schema đã đọc) để gợi ý khi gõ field ẩn.
    fieldsOf: (name: string) =>
      source?.table_schemas.find((schema) => schema.name === name)?.fields.map((f) => f.name) ?? [],
    probe,
    probing,
    probeError,
    loading: Boolean(sourceId) && !source && !loadError,
    loadError,
    saving,
    saveError,
    savedAt,
    refreshing,
    update,
    changeType,
    changeDatabase,
    updateTable,
    testConnection: () => runProbe(draft, source?.id),
    save,
    refreshSchema,
    remove,
  };
};
