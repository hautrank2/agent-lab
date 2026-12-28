"use client";

import {
  Bot,
  ChartNoAxesCombined,
  Braces,
  Database,
  FlaskConical,
  Gauge,
  HardDrive,
  LayoutDashboard,
  Library,
  Menu,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { AccountMenu } from "~/app/_components/account-menu";
import { apiDocsUrlData } from "~/data/api";
import { cn } from "~/lib/utils";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { STUDIO_NAME, StudioLogo } from "~/app/_components/studio-logo";
import { ThemeToggle } from "~/app/_components/theme-toggle";
import { useConsoleShell } from "./hook";
import type {
  ConsoleNavItemModel,
  ConsoleNavLinkProps,
  ConsoleShellProps,
} from "./type";

const navData: ConsoleNavItemModel[] = [
  { href: "/", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/dashboard", label: "Dashboard", icon: ChartNoAxesCombined },
  {
    href: "/knowledge",
    label: "Knowledge base",
    icon: Library,
    alsoMatch: ["/document"],
  },
  { href: "/data-sources", label: "Data sources", icon: Database },
  { href: "/drives", label: "Drives", icon: HardDrive },
  { href: "/agents", label: "Agents", icon: Bot },
  { href: "/lab", label: "Lab", icon: FlaskConical },
  {
    href: "/scoring",
    label: "Scoring",
    icon: Gauge,
    alsoMatch: ["/dataset", "/testcase"],
    subItems: [
      { href: "/scoring", label: "Runs" },
      { href: "/dataset", label: "Datasets", alsoMatch: ["/testcase"] },
    ],
  },
];

const qaNavItem: ConsoleNavItemModel = {
  href: "/qa",
  label: "Q&A",
  icon: MessagesSquare,
};

/**
 * Một mục điều hướng. Thu nhỏ chỉ áp dụng từ lg: trên mobile sidebar là drawer nên luôn
 * hiện đủ chữ. Khi thu nhỏ, tên mục chuyển thành tooltip + aria-label.
 */
const ConsoleNavLink = ({ item, active, collapsed }: ConsoleNavLinkProps) => {
  const { href, label, icon: Icon } = item;
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      title={collapsed ? label : undefined}
      className={cn(
        "studio-nav-link group relative isolate flex min-h-11 items-center gap-2.5 rounded-2xl px-2 py-1.5 text-sm font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary",
        collapsed && "lg:justify-center lg:px-0",
        active
          ? "studio-nav-link-active"
          : "text-sidebar-foreground/80 hover:bg-sidebar-accent/60 hover:text-sidebar-accent-foreground",
      )}
    >
      <span className="studio-nav-icon relative z-10 grid size-8 shrink-0 place-items-center rounded-xl">
        <Icon className="size-4" />
      </span>
      <span className={cn("relative z-10 truncate", collapsed && "lg:hidden")}>{label}</span>
      {active && (
        <span aria-hidden="true" className={cn("studio-nav-indicator relative z-10 ml-auto mr-2 size-1.5 shrink-0 rounded-full", collapsed && "lg:hidden")} />
      )}
    </Link>
  );
};

/** Trạng thái MongoDB ở chân sidebar; khi thu nhỏ chỉ còn chấm màu, chi tiết nằm ở tooltip. */
const DatabaseChip = ({ collapsed }: { collapsed: boolean }) => {
  const { config, error, loading } = useStudioConfig();
  const db = config?.database;
  const state = loading ? "checking" : error || !db?.connected ? "off" : "on";
  const label = loading
    ? "Checking…"
    : error
      ? "Server offline"
      : !db?.configured
        ? "DB not configured"
        : db.connected
          ? `${db.mode === "mongomock" ? "mongomock" : "MongoDB"} · ${db.database}`
          : "DB disconnected";
  return (
    <p
      className={cn(
        "studio-db-chip flex items-center gap-2 truncate text-xs text-muted-foreground",
        collapsed && "lg:justify-center",
      )}
      title={db?.error ?? error ?? (collapsed ? label : undefined)}
    >
      <span
        className={cn(
          "size-2 shrink-0 rounded-full",
          state === "on" && "bg-emerald-500",
          state === "off" && "bg-amber-500",
          state === "checking" && "animate-pulse bg-muted-foreground",
        )}
      />
      <span className={cn("truncate", collapsed && "lg:hidden")}>{label}</span>
      {db?.connected && (
        <span
          className={cn(
            "ml-auto shrink-0 rounded bg-sidebar-accent px-1.5 py-0.5 font-mono text-[10px]",
            collapsed && "lg:hidden",
          )}
        >
          {db.vector_search}
        </span>
      )}
    </p>
  );
};

export const ConsoleShell = ({ children }: ConsoleShellProps) => {
  const {
    mobileOpen,
    openMobile,
    closeMobile,
    collapsed,
    animateWidth,
    toggleCollapsed,
    isActive,
    fullBleed,
  } = useConsoleShell();

  return (
    <div className="studio-console flex h-dvh overflow-hidden">
      <aside
        data-collapsed={collapsed || undefined}
        className={cn(
          "studio-console-sidebar fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:static lg:translate-x-0",
          fullBleed && "shadow-elevation-1",
          animateWidth && "transition-[translate,width]",
          collapsed && "lg:w-16",
          mobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full",
        )}
      >
        <div
          className={cn(
            "flex items-center justify-between gap-2 px-4 pt-4 pb-5",
            collapsed && "lg:justify-center lg:px-0",
          )}
        >
          <Link href="/" aria-label={`${STUDIO_NAME} — overview`}>
            {/* Thu nhỏ: chỉ giữ biểu tượng, ẩn tên + caption. */}
            <StudioLogo
              caption="RAG Studio"
              className={cn(collapsed && "lg:[&>span]:hidden")}
            />
          </Link>
          <button
            type="button"
            onClick={closeMobile}
            aria-label="Close menu"
            className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-sidebar-accent lg:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        <nav
          aria-label="Console"
          className="studio-console-nav grid min-h-0 content-start gap-1.5 overflow-y-auto px-3 pb-3"
        >
          {navData.map((item) => (
            <Fragment key={item.href}>
              <ConsoleNavLink
                item={item}
                active={isActive(item.href, item.exact, item.alsoMatch)}
                collapsed={collapsed}
              />
              {item.subItems && (
                <div
                  role="group"
                  aria-label={item.label}
                  className={cn("studio-nav-sub-list grid pl-12", collapsed && "lg:hidden")}
                >
                  {item.subItems.map(({ href, label, alsoMatch }) => {
                    const active = isActive(href, false, alsoMatch);
                    return (
                      <Link
                        key={href}
                        href={href}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "studio-nav-sub-link rounded-md py-1.5 text-sm hover:text-sidebar-foreground focus-visible:outline-2 focus-visible:outline-primary",
                          active
                            ? "font-bold text-sidebar-foreground"
                            : "text-sidebar-foreground/80",
                        )}
                      >
                        {label}
                      </Link>
                    );
                  })}
                </div>
              )}
            </Fragment>
          ))}
          <p
            className={cn(
              "mt-5 mb-1 px-2.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-muted-foreground",
              collapsed && "lg:hidden",
            )}
          >
            Try it
          </p>
          {collapsed && (
            <hr className="my-3 hidden border-sidebar-border lg:block" />
          )}
          <ConsoleNavLink
            item={qaNavItem}
            active={isActive(qaNavItem.href)}
            collapsed={collapsed}
          />
        </nav>

        <div
          className={cn(
            "studio-console-footer mt-auto grid gap-3 border-t border-sidebar-border px-4 py-4",
            collapsed && "lg:justify-items-center lg:px-2",
          )}
        >
          <AccountMenu collapsed={collapsed} />
          <DatabaseChip collapsed={collapsed} />
          <div
            className={cn(
              "flex items-center justify-between gap-2",
              collapsed && "lg:flex-col",
            )}
          >
            <a
              href={apiDocsUrlData}
              target="_blank"
              rel="noreferrer"
              aria-label={collapsed ? "Server API docs" : undefined}
              title="Server API docs (Swagger)"
              className="inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
            >
              <Braces className="size-3.5" />
              <span className={cn(collapsed && "lg:hidden")}>API docs</span>
            </a>
            <ThemeToggle className={cn(collapsed && "lg:flex-col")} />
          </div>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            aria-expanded={!collapsed}
            title={collapsed ? "Expand sidebar" : "Collapse sidebar"}
            className={cn(
              "studio-sidebar-toggle hidden h-8 items-center gap-2 rounded-lg px-2.5 text-xs text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground lg:flex",
              collapsed && "lg:w-8 lg:justify-center lg:px-0",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4 shrink-0" />
            ) : (
              <PanelLeftClose className="size-4 shrink-0" />
            )}
            <span className={cn(collapsed && "lg:hidden")}>Collapse</span>
          </button>
        </div>
      </aside>

      {mobileOpen && (
        <button
          type="button"
          aria-label="Close menu"
          onClick={closeMobile}
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
        />
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <div className="studio-console-topbar flex items-center gap-3 border-b border-border px-4 py-3 lg:hidden">
          <button
            type="button"
            onClick={openMobile}
            aria-label="Open menu"
            className="grid size-9 place-items-center rounded-md hover:bg-accent"
          >
            <Menu className="size-5" />
          </button>
          <StudioLogo />
        </div>
        {/* Mỗi page tự quản lý padding/bề rộng; Q&A tự quản lý các vùng cuộn. */}
        <main
          className={cn(
            "studio-console-main min-h-0 flex-1",
            !fullBleed && "overflow-x-hidden overflow-y-auto"
          )}
        >
          {children}
        </main>
      </div>
    </div>
  );
};
