"use client";

import { Bot, CircleAlert, HardDrive, Plus, ShieldAlert } from "lucide-react";
import Link from "next/link";

import { DatabaseBanner } from "~/app/_components/database-banner";
import { PageHeading } from "~/app/_components/page-heading";
import { OwnerScopeFilter, SharedBadge } from "~/components/shared/owner-scope";
import { ViewModeToggle } from "~/components/shared/view-mode-toggle";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { useDriveList } from "./hook";

export const DriveList = () => {
  const {
    configLoaded,
    enabled,
    items,
    error,
    scope,
    viewMode,
    setViewMode,
    changeScope,
  } = useDriveList();

  return (
    <>
      <PageHeading
        title="Drives"
        description="OneDrive and Google Drive accounts an agent can read straight from a link, read-only. Nothing is uploaded or indexed — that is what a knowledge base is for."
      >
        {enabled && (
          <Button asChild>
            <Link href="/drives/new">
              <Plus />
              Add drive
            </Link>
          </Button>
        )}
      </PageHeading>
      <DatabaseBanner />
      {enabled && (
        <div className="studio-drive-toolbar flex flex-wrap items-center justify-between gap-2">
          <OwnerScopeFilter value={scope} onChange={changeScope} />
          <ViewModeToggle value={viewMode} onChange={setViewMode} />
        </div>
      )}

      {configLoaded && !enabled && (
        <p className="studio-drives-disabled flex gap-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 text-sm leading-6">
          <ShieldAlert className="mt-0.5 size-5 shrink-0 text-amber-600" />
          <span>
            Drives are disabled on this server. Every signed-in user can read
            through a connected drive, so only turn them on once the default
            password has been changed. Add{" "}
            <code className="font-mono">AGENT_ONEDRIVE=1</code> to{" "}
            <code className="font-mono">agent-lab-server/.env</code> and restart
            the server.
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
            <HardDrive className="size-6" />
          </span>
          <p className="studio-display text-lg font-semibold">No drives yet</p>
          <p className="max-w-sm text-sm text-muted-foreground">
            Add a OneDrive or Google Drive account, sign in, then attach it to
            an agent.
          </p>
          <Button asChild>
            <Link href="/drives/new">
              <Plus />
              Add your first drive
            </Link>
          </Button>
        </div>
      )}

      {items && items.length > 0 && viewMode === "table" && (
        <div
          className={cn(cardVariants(), "studio-drive-list overflow-x-auto")}
        >
          <table className="w-full min-w-[44rem] text-left text-sm">
            <thead className="bg-muted/50 text-xs text-muted-foreground">
              <tr className="border-b border-border/60">
                <th scope="col" className="px-4 py-3 font-medium">
                  Name
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Provider
                </th>
                <th scope="col" className="px-4 py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Saved links
                </th>
                <th scope="col" className="px-4 py-3 text-right font-medium">
                  Agents
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/50">
              {items.map((item) => (
                <tr
                  key={item.id}
                  data-drive-id={item.id}
                  className="hover:bg-muted/30"
                >
                  <td className="max-w-xs px-4 py-3">
                    <Link
                      href={`/drives/${item.id}`}
                      className="flex min-w-0 items-start gap-2.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                    >
                      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-primary/12 text-primary">
                        <HardDrive className="size-4" />
                      </span>
                      <span className="grid min-w-0 gap-0.5">
                        <span className="flex min-w-0 items-center gap-2">
                          <span className="truncate font-semibold hover:text-primary">
                            {item.name}
                          </span>
                          {!item.is_mine && <SharedBadge />}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {item.description || "No description"}
                        </span>
                      </span>
                    </Link>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">
                    {item.provider === "google" ? "Google Drive" : "OneDrive"}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-xs">
                    <span
                      className={cn(
                        "font-medium",
                        item.connected ? "text-emerald-600" : "text-amber-600",
                      )}
                    >
                      {item.connected
                        ? `Signed in${item.owner ? ` as ${item.owner}` : ""}`
                        : "Not signed in"}
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-muted-foreground tabular-nums">
                    {item.links.length}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-muted-foreground tabular-nums">
                    <span className="inline-flex items-center gap-1">
                      <Bot className="size-3.5" />
                      {item.n_agents}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {items && items.length > 0 && viewMode === "grid" && (
        <ul className="studio-drive-list grid gap-3 md:grid-cols-2">
          {items.map((item) => (
            <li
              key={item.id}
              data-drive-id={item.id}
              className={cn(cardVariants(), "grid gap-3 p-5")}
            >
              <Link
                href={`/drives/${item.id}`}
                className="flex items-start gap-3"
              >
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary/12 text-primary">
                  <HardDrive className="size-5" />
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
              <p
                className={cn(
                  "text-xs",
                  item.connected ? "text-emerald-600" : "text-amber-600",
                )}
              >
                {item.provider === "google" ? "Google Drive" : "OneDrive"} ·{" "}
                {item.connected
                  ? `Signed in${item.owner ? ` as ${item.owner}` : ""}`
                  : "Not signed in"}
              </p>
              <p className="flex items-center gap-1 text-xs text-muted-foreground">
                <Bot className="size-3.5" />
                {item.n_agents} agent{item.n_agents === 1 ? "" : "s"} ·{" "}
                {item.links.length} saved link
                {item.links.length === 1 ? "" : "s"}
              </p>
            </li>
          ))}
        </ul>
      )}
    </>
  );
};
