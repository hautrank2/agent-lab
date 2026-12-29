"use client";

import { Check, CircleAlert, Trash2 } from "lucide-react";
import type { FormEvent } from "react";

import { PageHeading } from "~/app/_components/page-heading";
import { ReadOnlyNotice } from "~/components/shared/owner-scope";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { formatDateTime } from "~/lib/format";

import { ConnectionSection } from "./connection-section";
import { typeLabels } from "./data";
import { useDataSourceEditor } from "./hook";
import { SchemaSection } from "./schema-section";
import { TablesSection } from "./tables-section";
import type { DataSourceEditorProps } from "./type";

export const DataSourceEditor = (props: DataSourceEditorProps) => {
  const editor = useDataSourceEditor(props);
  const {
    source,
    tab,
    changeTab,
    draft,
    selectedCount,
    loading,
    loadError,
    saving,
    saveError,
    savedAt,
    save,
    remove,
  } = editor;
  const { tableWord, tableTitle } = typeLabels(draft.type);

  const actions = (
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
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save();
  };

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

      {/* Tạo mới: làm lần lượt từ trên xuống nên không chia tab. */}
      {!loading && !loadError && !source && (
        <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_22rem]">
          <form className="studio-data-source-form grid gap-6" onSubmit={submit}>
            <ConnectionSection editor={editor} />
            <TablesSection editor={editor} />
            {actions}
          </form>
          <SchemaSection editor={editor} />
        </div>
      )}

      {source && (
        <Tabs
          value={tab}
          onValueChange={changeTab}
          className="studio-data-source-tabs grid min-w-0 gap-6"
        >
          <TabsList className="h-auto max-w-full flex-wrap justify-start justify-self-start rounded-2xl sm:rounded-full">
            <TabsTrigger value="connection">Connection</TabsTrigger>
            <TabsTrigger value="tables">
              {tableTitle} ({selectedCount})
            </TabsTrigger>
            <TabsTrigger value="schema">Schema</TabsTrigger>
          </TabsList>
          {/* Connection và Tables lưu chung một lần nên nằm trong cùng form. */}
          {tab === "connection" || tab === "tables" ? (
            <form className="studio-data-source-form grid gap-6" onSubmit={submit}>
              <TabsContent value="connection" className="mt-0">
                <ConnectionSection editor={editor} />
              </TabsContent>
              <TabsContent value="tables" className="mt-0">
                <TablesSection editor={editor} />
              </TabsContent>
              {actions}
            </form>
          ) : (
            saveError && (
              <p className="flex gap-2 text-sm text-destructive">
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                {saveError}
              </p>
            )
          )}
          <TabsContent value="schema" className="mt-0">
            <SchemaSection editor={editor} />
          </TabsContent>
        </Tabs>
      )}
    </>
  );
};
