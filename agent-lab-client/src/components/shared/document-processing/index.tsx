"use client";

import {
  Binary,
  Check,
  ChevronLeft,
  ChevronRight,
  CircleAlert,
  Database,
  FileInput,
  Radio,
  ScanText,
  Scissors,
} from "lucide-react";

import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { formatMs } from "~/lib/format";
import { cn } from "~/lib/utils";

import { useDocumentProcessing } from "./hook";
import { ProcessingArtifacts } from "./processing-artifacts";
import type { DocumentProcessingProps } from "./type";

import "~/styles/document-processing.css";

const statusLabels = {
  pending: "Waiting",
  running: "In progress",
  complete: "Complete",
  error: "Failed",
} as const;

const stepIcons = {
  read: FileInput,
  extract: ScanText,
  chunk: Scissors,
  embed: Binary,
  store: Database,
} as const;

export const DocumentProcessing = (props: DocumentProcessingProps) => {
  const { doc } = props;
  const {
    steps,
    current,
    selected,
    following,
    completed,
    selectedIndex,
    selectStep,
    follow,
    previous,
    next,
  } = useDocumentProcessing(props);

  if (!selected) {
    return (
      <p
        role="status"
        className="studio-document-processing text-sm text-muted-foreground"
      >
        {doc.status === "queued"
          ? "Original file saved. Waiting for the background worker."
          : "Waiting for processing details…"}
      </p>
    );
  }

  return (
    <section
      aria-label={`Processing steps for ${doc.filename}`}
      className="studio-document-processing grid min-w-0 gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p role="status" className="text-xs text-muted-foreground">
          {completed} of {steps.length} steps complete
          {current?.status === "running" && ` · ${current.title}`}
        </p>
        <Button
          variant={following ? "secondary" : "outline"}
          size="sm"
          onClick={follow}
          aria-pressed={following}
        >
          <Radio />
          {following ? "Following live step" : "Follow live step"}
        </Button>
      </div>
      <Tabs
        value={selected.id}
        onValueChange={selectStep}
        className="studio-processing-stepper min-w-0"
      >
        <TabsList
          aria-label="Document processing steps"
          className="studio-processing-step-list flex h-auto w-full justify-start overflow-x-auto rounded-none bg-transparent"
        >
          {steps.map((step) => (
            <TabsTrigger
              key={step.id}
              value={step.id}
              disabled={step.status === "pending"}
              data-step-status={step.status}
              aria-current={step.status === "running" ? "step" : undefined}
              className="studio-processing-step relative min-w-28 flex-1 flex-col text-xs"
            >
              <span
                aria-hidden="true"
                className="studio-processing-step-orb"
              >
                {(() => {
                  const Icon = step.status === "error" ? CircleAlert : stepIcons[step.id];
                  return <Icon className="studio-processing-step-icon" />;
                })()}
                {step.status === "complete" && (
                  <span className="studio-processing-step-check">
                    <Check />
                  </span>
                )}
              </span>
              <span className="studio-processing-step-label">{step.title}</span>
              <span className="studio-processing-step-status flex items-center gap-1 text-[10px] text-muted-foreground">
                {step.status === "running" && <Spinner className="size-2.5" />}
                {statusLabels[step.status]}
              </span>
            </TabsTrigger>
          ))}
        </TabsList>
        {steps.map((step) => (
          <TabsContent
            key={step.id}
            value={step.id}
            className="studio-processing-step-detail mt-2 min-w-0 rounded-xl border border-border bg-background p-4"
          >
            <div className="mb-4 grid gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="font-semibold">
                  {steps.indexOf(step) + 1}. {step.title}
                </h3>
                <span className="text-xs text-muted-foreground">
                  {statusLabels[step.status]}
                  {step.elapsed_ms !== null && ` · ${formatMs(step.elapsed_ms)}`}
                </span>
              </div>
              <p
                className={cn(
                  "text-sm leading-6 text-muted-foreground",
                  step.status === "error" && "text-destructive",
                )}
              >
                {step.detail}
              </p>
              {step.total_units !== null && (
                <div className="flex items-center gap-3">
                  <progress
                    aria-label="Chunks embedded"
                    value={step.completed_units ?? 0}
                    max={Math.max(1, step.total_units)}
                    className="h-2 min-w-0 flex-1 accent-primary"
                  />
                  <span className="font-mono text-xs">
                    {step.completed_units ?? 0} / {step.total_units}
                  </span>
                </div>
              )}
              {step.output && (
                <p className="text-sm">
                  <span className="font-medium">Output: </span>{step.output}
                </p>
              )}
            </div>
            <ProcessingArtifacts
              key={`${doc.processing_run_id}-${step.id}`}
              doc={doc}
              step={step}
            />
          </TabsContent>
        ))}
      </Tabs>
      <div className="studio-processing-navigation flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={previous}
          disabled={selectedIndex <= 0}
        >
          <ChevronLeft /> Previous step
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={next}
          disabled={!steps[selectedIndex + 1] || steps[selectedIndex + 1].status === "pending"}
        >
          Next step <ChevronRight />
        </Button>
      </div>
    </section>
  );
};
