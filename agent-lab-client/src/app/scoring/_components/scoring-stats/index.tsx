"use client";

import { Plus, RefreshCw } from "lucide-react";
import Link from "next/link";

import { PageHeading } from "~/app/_components/page-heading";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Spinner } from "~/components/ui/spinner";
import { formatMs } from "~/lib/format";
import { cn } from "~/lib/utils";

import { ErrorNotice } from "../error-notice";
import { formatPercent, formatTokens, formatUsd } from "../format";
import { BarPanel } from "./bar-panel";
import { HeadToHead } from "./head-to-head";
import { MAX_COMPARED, useScoringStats } from "./hook";
import { StatsTable } from "./stats-table";
import { summarize } from "./summary";
import type { BarRowModel, StatsEntryModel, StatsScopeType, StatsSummaryModel } from "./type";

/** Trang `/scoring/stats`: thống kê và so sánh agent từ các run đã chạy. */
export const ScoringStats = () => {
  const s = useScoringStats();

  const bars = (
    pick: (summary: StatsSummaryModel) => number | null,
    format: (value: number) => string,
  ) =>
    s.entries.map(({ agent, name, summary }): BarRowModel => {
      const value = pick(summary);
      return {
        key: agent.key,
        name,
        model: agent.model,
        value,
        text: value === null ? "—" : format(value),
      };
    });
  const successBars = (group?: string) =>
    s.entries.map(({ agent, name, results }: StatsEntryModel): BarRowModel => {
      const { n, passed, success } = summarize(
        group ? results.filter((result) => result.group === group) : results,
      );
      return {
        key: agent.key,
        name,
        model: agent.model,
        value: success,
        text: formatPercent(success),
        detail: `${passed} / ${n}`,
      };
    });

  return (
    <>
      <PageHeading
        className="studio-scoring-stats-heading"
        back={{ href: "/scoring", label: "Runs" }}
        title="Statistics"
        description="Every past run, grouped by agent and model. A question answered more than once counts its latest result."
      >
        {s.datasets.length > 1 && s.dataset && (
          <Select value={s.dataset.id} onValueChange={s.setDataset}>
            <SelectTrigger aria-label="Dataset">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {s.datasets.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
        <Button variant="secondary" disabled={s.reloading} onClick={s.reload}>
          <RefreshCw className={cn(s.reloading && "animate-spin")} /> Reload
        </Button>
      </PageHeading>

      {s.error && <ErrorNotice message={s.error} onRetry={s.reload} />}
      {!s.agents && !s.error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading statistics…
        </p>
      )}
      {s.agents?.length === 0 && (
        <div className="grid justify-items-center gap-3 rounded-2xl border border-dashed border-border px-6 py-16 text-center">
          <p className="studio-display text-lg font-semibold">No scored questions yet</p>
          <Button asChild>
            <Link href="/scoring/new">
              <Plus /> New test
            </Link>
          </Button>
        </div>
      )}

      {s.agents && s.agents.length > 0 && (
        <>
          <section
            aria-label="Agents"
            className={cn(cardVariants(), "flex min-w-0 flex-col overflow-hidden")}
          >
            <div className="grid gap-0.5 p-5 pb-4">
              <h2 className="studio-display text-lg font-semibold">All agents</h2>
              <p className="text-sm text-muted-foreground">
                Tick up to {MAX_COMPARED} to compare below. These totals can come from different
                questions, so compare agents in the charts instead.
              </p>
            </div>
            <StatsTable agents={s.agents} selected={s.selected} onToggle={s.toggle} />
          </section>

          {s.entries.length < 2 ? (
            <p className="studio-scoring-stats-hint text-sm text-muted-foreground">
              {s.agents.length < 2
                ? "Only one agent has results. Run another one on the same questions to compare them."
                : "Tick at least two agents to compare them."}
            </p>
          ) : (
            <>
              {s.nShared > 0 ? (
                <div className="studio-scoring-stats-scope flex flex-wrap items-center gap-3 text-sm">
                  <span className="font-medium">Compare on</span>
                  <Select
                    value={s.scope}
                    onValueChange={(value) => s.setScope(value as StatsScopeType)}
                  >
                    <SelectTrigger aria-label="Questions to compare on">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="shared">Same questions ({s.nShared})</SelectItem>
                      <SelectItem value="all">All questions of each agent</SelectItem>
                    </SelectContent>
                  </Select>
                  {s.scope === "all" && (
                    <span className="text-muted-foreground">
                      The agents may have answered different questions.
                    </span>
                  )}
                </div>
              ) : (
                <p className="studio-scoring-stats-no-shared rounded-xl border border-amber-600/30 bg-amber-600/8 p-4 text-sm">
                  These agents have not answered any question in common, so the charts use
                  different questions for each. Run them on the same questions for a fair
                  comparison.
                </p>
              )}

              {s.entries.length === 2 && s.scope === "shared" && (
                <HeadToHead left={s.entries[0]} right={s.entries[1]} />
              )}

              <div className="studio-scoring-stats-charts grid grid-cols-[repeat(auto-fit,minmax(min(100%,18rem),1fr))] gap-4">
                <BarPanel
                  title="Success"
                  note="Questions passed. Higher is better."
                  rows={successBars()}
                  max={100}
                />
                {s.groups.map((group) => (
                  <BarPanel
                    key={group}
                    title={`${group} questions`}
                    note="Questions passed in this task. Higher is better."
                    rows={successBars(group)}
                    max={100}
                  />
                ))}
                <BarPanel
                  title="Rule score"
                  note="Requirements met, even in failed questions. Higher is better."
                  rows={bars(({ ruleScore }) => ruleScore, formatPercent)}
                  max={100}
                />
                <BarPanel
                  title="Time per question"
                  note="Average. Lower is better."
                  rows={bars(({ averageMs }) => averageMs, formatMs)}
                />
                <BarPanel
                  title="Tokens per question"
                  note="Average, input and output. Lower is better."
                  rows={bars(({ averageTokens }) => averageTokens, (value) =>
                    formatTokens(Math.round(value)),
                  )}
                />
                <BarPanel
                  title="Est. cost per question"
                  note="From list prices; empty when the model has no price here."
                  rows={bars(({ averageCost }) => averageCost, formatUsd)}
                />
              </div>
            </>
          )}
        </>
      )}
    </>
  );
};
