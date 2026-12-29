"use client";

import { CircleAlert, Play, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { PageHeading } from "~/app/_components/page-heading";
import { ConfirmDialog } from "~/components/shared/confirm-dialog";
import { LabelPicker } from "~/components/shared/label-picker";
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
import { cn } from "~/lib/utils";

import { CaseBrowser } from "../case-browser";
import { CaseDetailDialog } from "../case-detail-dialog";
import { ErrorNotice } from "../error-notice";
import { AgentPicker } from "./agent-picker";
import { MAX_AGENTS, useScoringNew } from "./hook";

const sampleSizesData = [3, 15, 30];

/** Trang `/scoring/new`: chọn agent, chọn testcase rồi chạy. */
export const ScoringNew = () => {
  const s = useScoringNew();
  const [openId, setOpenId] = useState<string | null>(null);
  const { rows, databaseError, error, reload } = s.cases;
  const nSelected = s.selected.size;
  const nAgents = s.agentIds.length;
  const nConfirm = s.confirmIds?.length ?? 0;

  return (
    <>
      <PageHeading
        className="studio-scoring-new-heading"
        back={{ href: "/scoring", label: "Runs" }}
        title="New test"
        description="Pick the agents and the questions. Every agent gets the same questions, tools and grading rules."
      >
        <Button
          className="studio-scoring-run-selected"
          disabled={s.blocked || nSelected === 0}
          onClick={() => s.requestRun([...s.selected])}
        >
          {s.starting ? <Spinner /> : <Play />}
          {nAgents > 1 ? `Compare ${nAgents} agents` : "Run"}
          {nSelected > 0 && ` on ${nSelected} question${nSelected === 1 ? "" : "s"}`}
        </Button>
      </PageHeading>

      {s.datasetError && <ErrorNotice message={s.datasetError} onRetry={s.reloadDatasets} />}
      {s.startError && <ErrorNotice message={s.startError} />}

      <section
        aria-label="Agents"
        className={cn(cardVariants(), "studio-scoring-setup grid shrink-0 gap-4 p-5")}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="grid gap-0.5">
            <h2 className="studio-display text-lg font-semibold">Agents</h2>
            <p className="text-sm text-muted-foreground">
              Pick 2 to {MAX_AGENTS} to compare. Each uses its own prompt and model, with the
              ShoppingBench catalog instead of its own sources.
            </p>
          </div>
          {s.labels.length > 0 && (
            <LabelPicker
              className="studio-scoring-agent-labels w-full sm:w-56"
              placeholder="All agents"
              options={s.labels}
              value={s.labelIds}
              onChange={s.setLabelIds}
            />
          )}
        </div>
        {s.agentError && <ErrorNotice message={s.agentError} />}
        {!s.agentOptions && !s.agentError && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner /> Loading agents…
          </p>
        )}
        {s.agentOptions?.length === 0 && (
          <p className="text-sm text-muted-foreground">
            No agent found.{" "}
            <Link href="/agents" className="font-medium text-primary hover:underline">
              Create one
            </Link>
          </p>
        )}
        {s.agentOptions && s.agentOptions.length > 0 && (
          <AgentPicker
            options={s.agentOptions}
            selected={s.agentIds}
            disabled={nAgents >= MAX_AGENTS}
            onToggle={s.toggleAgent}
          />
        )}
      </section>

      {databaseError && (
        <div
          role="alert"
          className="studio-scoring-database flex flex-wrap items-center gap-3 rounded-xl border border-amber-600/30 bg-amber-600/8 p-4 text-sm"
        >
          <CircleAlert className="size-5 shrink-0 text-amber-600" />
          <span className="min-w-0 flex-1 break-words">
            The product catalog is not ready, so questions cannot be scored. {databaseError}
          </span>
          <Button variant="secondary" onClick={reload}>
            <RefreshCw /> Check again
          </Button>
        </div>
      )}
      {error && <ErrorNotice message={error} onRetry={reload} />}
      {!rows && !error && !s.datasetError && (
        <p className="studio-scoring-loading flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading test cases…
        </p>
      )}

      {rows && s.dataset && (
        <div className="studio-scoring-questions flex flex-wrap items-center gap-2 text-sm">
          {s.datasets.length > 1 ? (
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
          ) : (
            <h2 className="studio-display text-lg font-semibold">{s.dataset.name}</h2>
          )}
          <span className="mr-auto text-muted-foreground">{rows.length} questions</span>
          <span className="text-muted-foreground">Quick pick, same number per task</span>
          {sampleSizesData.map((size) => (
            <Button
              key={size}
              size="sm"
              variant="secondary"
              aria-label={`Pick ${size} questions`}
              onClick={() => s.sample(size)}
            >
              {size}
            </Button>
          ))}
        </div>
      )}
      {rows && s.dataset && (
        <CaseBrowser
          key={s.dataset.id}
          kind={s.dataset.kind}
          rows={rows}
          selection={{
            selected: s.selected,
            disabled: s.blocked,
            onToggle: s.toggle,
            onSelect: s.setSelected,
            onRun: s.requestRun,
          }}
          onOpen={(row) => setOpenId(row.id)}
        />
      )}

      {openId && (
        <CaseDetailDialog caseId={openId} resultId={null} onClose={() => setOpenId(null)} />
      )}
      <ConfirmDialog
        open={s.confirmIds !== null}
        onOpenChange={(open) => !open && s.cancelRun()}
        title={`Run ${nConfirm} questions on ${nAgents} agent${nAgents === 1 ? "" : "s"}?`}
        description={`That is ${nConfirm * nAgents} answers. Each one calls the agent's model about 5 to 10 times and uses your API quota. If a provider's limit is reached, that run pauses and continues by itself.`}
        confirmLabel="Run"
        busy={s.starting}
        onConfirm={s.confirmRun}
      />
    </>
  );
};
