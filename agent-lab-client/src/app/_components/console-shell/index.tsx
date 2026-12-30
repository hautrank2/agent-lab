"use client";

import {
  Bot,
  ChartNoAxesCombined,
  Cpu,
  Database,
  FlaskConical,
  Gauge,
  HardDrive,
  LayoutDashboard,
  Library,
  ListChecks,
  Menu,
  MessagesSquare,
  PanelLeftClose,
  PanelLeftOpen,
  X,
} from "lucide-react";
import Link from "next/link";

import { AccountMenu } from "~/app/_components/account-menu";
import { STUDIO_NAME, StudioLogo } from "~/app/_components/studio-logo";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "~/components/ui/tooltip";
import { cn } from "~/lib/utils";
import { useConsoleShell } from "./hook";
import type {
  ConsoleNavGroupModel,
  ConsoleNavLinkProps,
  ConsoleShellProps,
} from "./type";

const navGroupsData: ConsoleNavGroupModel[] = [
  {
    items: [
      { href: "/", label: "Overview", icon: LayoutDashboard, exact: true },
      { href: "/dashboard", label: "Dashboard", icon: ChartNoAxesCombined },
      { href: "/qa", label: "Q&A", icon: MessagesSquare },
    ],
  },
  {
    label: "Sources",
    items: [
      {
        href: "/knowledge",
        label: "Knowledge base",
        icon: Library,
        alsoMatch: ["/document"],
      },
      { href: "/data-sources", label: "Data sources", icon: Database },
      { href: "/drives", label: "Drives", icon: HardDrive },
    ],
  },
  {
    label: "Build",
    items: [
      { href: "/agents", label: "Agents", icon: Bot },
      { href: "/llm/models", label: "Models", icon: Cpu },
      { href: "/lab", label: "Lab", icon: FlaskConical },
    ],
  },
  {
    label: "Evaluate",
    items: [
      { href: "/scoring", label: "Scoring runs", icon: Gauge },
      {
        href: "/dataset",
        label: "Datasets",
        icon: ListChecks,
        alsoMatch: ["/testcase"],
      },
    ],
  },
];

/**
 * Một mục điều hướng. Thu nhỏ chỉ áp dụng từ lg: trên mobile sidebar là drawer nên luôn
 * hiện đủ chữ. Khi thu nhỏ, tên mục chuyển thành tooltip + aria-label.
 */
const ConsoleNavLink = ({ item, active, collapsed }: ConsoleNavLinkProps) => {
  const { href, label, icon: Icon } = item;
  const link = (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      aria-label={collapsed ? label : undefined}
      className={cn(
        "studio-nav-link group flex h-11 items-center gap-3 rounded-md px-3 text-sm transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary lg:h-9",
        collapsed && "lg:size-10 lg:justify-center lg:px-0",
        active
          ? "bg-sidebar-accent font-semibold text-sidebar-accent-foreground"
          : "font-medium text-sidebar-foreground hover:bg-foreground/5 hover:text-foreground",
      )}
    >
      <Icon
        className={cn(
          "size-4.5 shrink-0 transition-colors",
          active
            ? "text-primary"
            : "text-muted-foreground group-hover:text-foreground",
        )}
      />
      <span className={cn("truncate", collapsed && "lg:hidden")}>{label}</span>
    </Link>
  );
  if (!collapsed) return link;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right" sideOffset={8} className="hidden lg:block">
        {label}
      </TooltipContent>
    </Tooltip>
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
  const toggleLabel = collapsed ? "Expand sidebar" : "Collapse sidebar";

  return (
    <div className="studio-console flex h-dvh overflow-hidden">
      <aside
        data-collapsed={collapsed || undefined}
        className={cn(
          "studio-console-sidebar fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-transform duration-200 lg:static lg:w-60 lg:translate-x-0",
          animateWidth && "transition-[translate,width]",
          collapsed && "lg:w-16",
          mobileOpen ? "translate-x-0 shadow-xl" : "-translate-x-full",
        )}
      >
        <div
          className={cn(
            "studio-console-brand flex shrink-0 items-center justify-between gap-2 py-4 pr-3 pl-4",
            collapsed && "lg:flex-col lg:px-0 lg:pb-3",
          )}
        >
          <Link
            href="/"
            aria-label={`${STUDIO_NAME} — overview`}
            className="flex min-w-0 items-center gap-2.5 rounded-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {/* Chỉ lấy biểu tượng; tên ở sidebar dùng cỡ chữ riêng. */}
            <StudioLogo className="[&>span]:hidden" />
            <span
              className={cn(
                "grid min-w-0 leading-tight",
                collapsed && "lg:hidden",
              )}
            >
              <span className="truncate text-[15px] font-semibold tracking-tight text-foreground">
                {STUDIO_NAME}
              </span>
              <span className="truncate text-xs text-muted-foreground">
                RAG Studio
              </span>
            </span>
          </Link>
          <button
            type="button"
            onClick={toggleCollapsed}
            aria-label={toggleLabel}
            aria-expanded={!collapsed}
            title={toggleLabel}
            className="studio-sidebar-toggle hidden size-8 shrink-0 place-items-center rounded-md text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary lg:grid"
          >
            {collapsed ? (
              <PanelLeftOpen className="size-4" />
            ) : (
              <PanelLeftClose className="size-4" />
            )}
          </button>
          <button
            type="button"
            onClick={closeMobile}
            aria-label="Close menu"
            className="grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-foreground/5 lg:hidden"
          >
            <X className="size-4" />
          </button>
        </div>

        <TooltipProvider>
          <nav
            aria-label="Console"
            className="studio-console-nav min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-3 pb-4"
          >
            {navGroupsData.map(({ label, items }) => (
              <div
                key={label ?? "main"}
                role="group"
                aria-label={label}
                className={cn(
                  "studio-nav-group grid gap-0.5",
                  label && "mt-5",
                  label &&
                    collapsed &&
                    "lg:mt-2 lg:border-t lg:border-sidebar-border lg:pt-2",
                )}
              >
                {label && (
                  <p
                    className={cn(
                      "px-3 pb-1 text-xs font-medium text-muted-foreground",
                      collapsed && "lg:hidden",
                    )}
                  >
                    {label}
                  </p>
                )}
                {items.map((item) => (
                  <ConsoleNavLink
                    key={item.href}
                    item={item}
                    active={isActive(item.href, item.exact, item.alsoMatch)}
                    collapsed={collapsed}
                  />
                ))}
              </div>
            ))}
          </nav>
        </TooltipProvider>

        <div
          className={cn(
            "studio-console-footer shrink-0 border-t border-sidebar-border p-2",
            collapsed && "lg:grid lg:justify-items-center",
          )}
        >
          <AccountMenu collapsed={collapsed} />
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
