"use client";

import { Bot, CircleAlert, Database, Plus, ShieldAlert, Table2 } from "lucide-react";
import Link from "next/link";
import { DatabaseBanner } from "~/app/_components/database-banner";
import { PageHeading } from "~/app/_components/page-heading";
import { OwnerScopeFilter, SharedBadge } from "~/components/shared/owner-scope";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { dataSourceTypesData } from "../data-source-editor";
import { useDataSourceList } from "./hook";

const MAX_TABLE_CHIPS = 8;

export const DataSourceList = () => {
  const { configLoaded, enabled, items, error, scope, changeScope } =
    useDataSourceList();

  return (
    <>
      <PageHeading
        title="Data sources"
        description="Databases an agent can query while answering — MongoDB, PostgreSQL or MySQL, always read-only. Documents answer “what is the policy”; a data source answers “how many / who / which”."
      >
        {enabled && (
          <Button asChild>
            <Link href="/data-sources/new">
              <Plus />
              Add data source
            </Link>
          </Button>
        )}
      </PageHeading>
      <DatabaseBanner />
      {enabled && <OwnerScopeFilter value={scope} onChange={changeScope} />}

      {configLoaded && !enabled && (
        <p className="studio-data-sources-disabled flex gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm leading-6">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <span>
            Data sources are disabled on this server. Every signed-in user can query them, so only turn them on
            once the default password has been changed. Add <code className="font-mono">AGENT_DATA_SOURCES=1</code>{" "}
            to <code className="font-mono">agent-lab-server/.env</code> and restart the server.
          </span>
        </p>
      )}
      {error && (
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}
      {enabled && !items && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading…
        </p>
      )}

      {items && items.length === 0 && (
        <div className="studio-empty grid justify-items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <span className="grid size-12 place-items-center rounded-2xl bg-primary/12 text-primary">
            <Database className="size-6" />
          </span>
          <p className="studio-display text-lg font-semibold">No data sources yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Connect a database with a read-only account, pick the tables, then attach it to an agent.
          </p>
          <Button asChild>
            <Link href="/data-sources/new">
              <Plus />
              Add your first data source
            </Link>
          </Button>
        </div>
      )}

      {items && items.length > 0 && (
        <ul className="studio-data-source-list grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.id}
              data-source-id={item.id}
              className={cn(cardVariants(), "grid gap-3 p-5")}
            >
              <Link href={`/data-sources/${item.id}`} className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
                  <Database className="size-5" />
                </span>
                <span className="grid min-w-0 gap-0.5">
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="studio-display truncate text-lg font-semibold hover:text-primary">
                      {item.name}
                    </span>
                    {!item.is_mine && <SharedBadge />}
                  </span>
                  <span className="line-clamp-2 text-sm text-muted-foreground">
                    {item.description || "No description"}
                  </span>
                </span>
              </Link>
              <p className="truncate font-mono text-xs text-muted-foreground" title={item.uri_masked}>
                {dataSourceTypesData.find((t) => t.value === item.type)?.label} · {item.uri_masked}
                {item.database && ` · ${item.database}`}
              </p>
              <ul
                className="studio-data-source-tables flex flex-wrap items-center gap-1"
                aria-label={`${dataSourceTypesData.find((t) => t.value === item.type)?.tableWord ?? "table"}s`}
              >
                <Table2 className="mr-0.5 size-3.5 text-muted-foreground" aria-hidden />
                {item.all_tables && (
                  <li className="rounded-md bg-primary/12 px-1.5 py-0.5 text-[11px] font-medium text-primary">
                    All {item.table_schemas.length}
                  </li>
                )}
                {(item.all_tables ? item.table_schemas : item.tables)
                  .slice(0, MAX_TABLE_CHIPS)
                  .map((table) => (
                    <li
                      key={table.name}
                      className="rounded-md bg-muted px-1.5 py-0.5 font-mono text-[11px]"
                    >
                      {table.name}
                    </li>
                  ))}
                {(item.all_tables ? item.table_schemas : item.tables).length > MAX_TABLE_CHIPS && (
                  <li className="text-[11px] text-muted-foreground">
                    +{(item.all_tables ? item.table_schemas : item.tables).length - MAX_TABLE_CHIPS}
                  </li>
                )}
              </ul>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Bot className="size-3.5" />
                {item.n_agents} agent{item.n_agents === 1 ? "" : "s"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};
