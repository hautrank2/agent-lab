import { ChevronLeft, ChevronRight, Search } from "lucide-react";

import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { cn } from "~/lib/utils";

import { groupLabel } from "../format";
import { CaseTable } from "./case-table";
import { useCaseBrowser } from "./hook";
import type { CaseBrowserProps, StatusFilterType } from "./type";

const statusFilterData: { value: StatusFilterType; label: string }[] = [
  { value: "all", label: "All results" },
  { value: "passed", label: "Passed" },
  { value: "failed", label: "Failed" },
  { value: "error", label: "Error" },
  { value: "unscored", label: "Not scored" },
];

/** Danh sách testcase có tìm, lọc và phân trang. */
export const CaseBrowser = ({
  kind,
  rows,
  selection,
  onOpen,
  rowHref,
  initialFilter,
  onFilterChange,
}: CaseBrowserProps) => {
  const b = useCaseBrowser({ rows, initialFilter, onFilterChange });

  return (
    <section
      aria-label="Test cases"
      className={cn(cardVariants(), "studio-scoring-cases-panel flex min-h-0 min-w-0 flex-col overflow-hidden lg:min-h-80")}
    >
      <div className="studio-scoring-toolbar flex flex-wrap items-center gap-2 p-4">
        <div className="studio-scoring-search relative min-w-52 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            aria-label="Search questions"
            placeholder="Search question or number"
            className="pl-9"
            value={b.search}
            onChange={(event) => b.change({ search: event.target.value })}
          />
        </div>
        <Select value={b.database} onValueChange={(database) => b.change({ database })}>
          <SelectTrigger className="studio-scoring-filter-database" aria-label={groupLabel[kind].one}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{groupLabel[kind].all}</SelectItem>
            {b.databases.map((name) => (
              <SelectItem key={name} value={name}>
                {name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select
          value={b.status}
          onValueChange={(value) => b.change({ status: value as StatusFilterType })}
        >
          <SelectTrigger className="studio-scoring-filter-status" aria-label="Result">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {statusFilterData.map((item) => (
              <SelectItem key={item.value} value={item.value}>
                {item.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {selection && selection.selected.size > 0 && (
          <Button
            className="studio-scoring-clear-selection"
            variant="ghost"
            onClick={() => selection.onSelect([])}
          >
            Clear {selection.selected.size} selected
          </Button>
        )}
      </div>

      <CaseTable
        kind={kind}
        rows={b.visible}
        filteredIds={b.filtered.map((row) => row.id)}
        selection={selection}
        onOpen={onOpen}
        rowHref={rowHref}
      />

      {b.nPages > 1 && (
        <nav
          aria-label="Test case pages"
          className="studio-scoring-pagination flex items-center justify-end gap-3 border-t border-border/60 px-4 py-3 text-sm text-muted-foreground"
        >
          <span className="tabular-nums">
            Page {b.page + 1} of {b.nPages}
          </span>
          <Button
            size="sm"
            variant="secondary"
            aria-label="Previous page"
            disabled={b.page === 0}
            onClick={() => b.change({ page: b.page - 1 })}
          >
            <ChevronLeft />
          </Button>
          <Button
            size="sm"
            variant="secondary"
            aria-label="Next page"
            disabled={b.page >= b.nPages - 1}
            onClick={() => b.change({ page: b.page + 1 })}
          >
            <ChevronRight />
          </Button>
        </nav>
      )}
    </section>
  );
};
