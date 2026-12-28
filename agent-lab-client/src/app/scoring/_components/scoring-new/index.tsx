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
import type { AgentScoringModeType } from "~/types";

import { CaseBrowser } from "../case-browser";
import { CaseDetailDialog } from "../case-detail-dialog";
import { ErrorNotice } from "../error-notice";
import { modeLabel, sourceTypeLabel } from "../format";
import { useScoringNew } from "./hook";

const fieldClass = "grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-1.5 text-sm font-medium";

/** Trang `/scoring/new`: chọn nguồn hoặc bộ đề, agent, model, testcase rồi chạy. */
export const ScoringNew = () => {
  const s = useScoringNew();
  const [openId, setOpenId] = useState<string | null>(null);
  const { rows, databaseError, error, reload } = s.cases;
  const nSelected = s.selected.size;
  const kind = s.dataset?.kind ?? "sql";

  return (
    <>
      <PageHeading
        className="studio-scoring-new-heading"
        back={{ href: "/scoring", label: "Runs" }}
        title="New test"
        description="Choose a source and an agent, select the test cases, then run them. Results open on their own page."
      >
        <Button
          className="studio-scoring-run-selected"
          disabled={s.blocked || nSelected === 0}
          onClick={() => s.requestRun([...s.selected])}
        >
          {s.starting ? <Spinner /> : <Play />}
          Run selected{nSelected > 0 && ` (${nSelected})`}
        </Button>
      </PageHeading>

      {s.datasetError && <ErrorNotice message={s.datasetError} onRetry={s.reloadDatasets} />}
      {s.startError && <ErrorNotice message={s.startError} />}

      <section
        aria-label="Test setup"
        className={cn(
          cardVariants(),
          "studio-scoring-setup grid grid-cols-[repeat(auto-fit,minmax(min(100%,15rem),1fr))] gap-4 p-5",
        )}
      >
        <div className={cn("studio-scoring-dataset", fieldClass)}>
          Source
          <Select value={s.dataset?.id ?? ""} onValueChange={s.setDataset}>
            <SelectTrigger aria-label="Source" className="w-full">
              <SelectValue placeholder="Loading…" />
            </SelectTrigger>
            <SelectContent>
              {s.datasets.map((item) => (
                <SelectItem key={item.id} value={item.id}>
                  {item.name}
                  <span className="text-xs text-muted-foreground">
                    {item.source_type ? sourceTypeLabel[item.source_type] : "Built-in"} ·{" "}
                    {item.n_cases}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        {!s.fromSource && (
          <div className={cn("studio-scoring-mode", fieldClass)}>
            What to test
            <Select
              value={s.mode}
              onValueChange={(value) => s.setMode(value as AgentScoringModeType)}
            >
              <SelectTrigger aria-label="What to test" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="baseline">{modeLabel[kind].baseline}</SelectItem>
                <SelectItem value="agent">{modeLabel[kind].agent}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        )}
        {s.mode === "agent" && s.labels.length > 0 && (
          <div className={cn("studio-scoring-agent-labels", fieldClass)}>
            Agent labels
            <LabelPicker
              className="w-full font-normal"
              placeholder="All agents"
              options={s.labels}
              value={s.labelIds}
              onChange={s.setLabelIds}
            />
          </div>
        )}
        {s.mode === "agent" && (
          <div className={cn("studio-scoring-agent", fieldClass)}>
            Agent
            <Select value={s.agentId} onValueChange={s.setAgentId}>
              <SelectTrigger aria-label="Agent" className="w-full">
                <SelectValue placeholder="No agent found" />
              </SelectTrigger>
              <SelectContent>
                {s.agents.map((agent) => (
                  <SelectItem key={agent.id} value={agent.id}>
                    {agent.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <div className={cn("studio-scoring-model", fieldClass)}>
          Model
          <Select value={s.llm?.value ?? ""} onValueChange={s.setLlm}>
            <SelectTrigger aria-label="Model" className="w-full">
              <SelectValue placeholder="No LLM configured" />
            </SelectTrigger>
            <SelectContent>
              {s.llmOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {s.otherLlm && (
            <span className="studio-scoring-other-llm text-xs font-normal text-muted-foreground">
              Not the agent&apos;s own model, so the agent&apos;s effort is not used.
            </span>
          )}
        </div>
      </section>

      {databaseError && (
        <div
          role="alert"
          className="studio-scoring-database flex flex-wrap items-center gap-3 rounded-xl border border-amber-600/30 bg-amber-600/8 p-4 text-sm"
        >
          <CircleAlert className="size-5 shrink-0 text-amber-600" />
          <span className="min-w-0 flex-1 break-words">
            {s.fromSource ? (
              <>This source is not ready, so test cases cannot be scored. {databaseError}</>
            ) : kind === "shopping" ? (
              <>The product catalog is not ready, so test cases cannot be scored. {databaseError}</>
            ) : (
              <>
                The database of this dataset is not running, so test cases cannot be scored. Start
                Docker, then run{" "}
                <code className="studio-scoring-database-command rounded bg-[var(--studio-code)] px-1.5 py-0.5 font-mono text-xs">
                  docker compose -f scoring/docker-compose.yml up -d --wait
                </code>{" "}
                in agent-lab-server.
              </>
            )}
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

      {rows?.length === 0 && s.dataset && (
        <p className="studio-scoring-new-empty text-sm text-muted-foreground">
          {s.dataset.name} has no test cases yet.{" "}
          <Link
            href={`/dataset/${s.dataset.id}`}
            className="font-medium text-primary hover:underline"
          >
            Add test cases
          </Link>
        </p>
      )}
      {rows && rows.length > 0 && (
        <CaseBrowser
          key={s.dataset?.id}
          kind={kind}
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
        title={`Run ${s.confirmIds?.length ?? 0} test cases?`}
        description={`Each one calls ${s.llm?.model ?? "the model"} ${kind === "shopping" ? "about 5 to 10 times" : "at least once"}${kind === "answer" ? ", then the judge model once," : ""} and uses your API quota. If the provider's limit is reached, the run pauses and continues by itself.`}
        confirmLabel="Run"
        busy={s.starting}
        onConfirm={s.confirmRun}
      />
    </>
  );
};
