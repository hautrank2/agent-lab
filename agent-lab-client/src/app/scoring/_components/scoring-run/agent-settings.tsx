import Link from "next/link";

import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";

import { sourceHref, sourceTypeLabel } from "../format";
import type { AgentSettingsProps } from "./type";

/** Cấu hình agent đã dùng để chấm, chụp lúc tạo run nên không đổi khi sửa agent. */
export const AgentSettings = ({ config, evaluation, provider }: AgentSettingsProps) => (
  <section
    aria-label="Agent settings"
    className={cn(cardVariants(), "studio-scoring-agent-settings grid gap-3 px-6 py-5 text-sm")}
  >
    <div className="grid gap-0.5">
      <h2 className="studio-display text-lg font-semibold">Agent settings</h2>
      <p className="text-muted-foreground">
        {config
          ? "Saved when this run started. Later changes to the agent do not affect it."
          : "Not recorded: this run is older than saved settings, so its prompt is unknown."}
      </p>
    </div>
    {config && (
      <>
        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Effort</dt>
            <dd className="font-medium capitalize">{config.effort}</dd>
          </div>
          <div className="flex gap-2">
            <dt className="text-muted-foreground">Temperature</dt>
            <dd className="font-medium tabular-nums">
              {provider === "anthropic" ? "Not used by Claude" : config.temperature}
            </dd>
          </div>
          {evaluation?.source_type === "knowledge_base" && (
            <>
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Passages</dt>
                <dd className="font-medium tabular-nums">{config.top_k ?? "—"}</dd>
              </div>
              <div className="flex gap-2">
                <dt className="text-muted-foreground">Minimum score</dt>
                <dd className="font-medium tabular-nums">{config.min_score ?? "—"}</dd>
              </div>
            </>
          )}
          {evaluation && (
            <div className="studio-scoring-run-source flex gap-2">
              <dt className="text-muted-foreground">{sourceTypeLabel[evaluation.source_type]}</dt>
              <dd className="font-medium">
                <Link
                  href={sourceHref(evaluation.source_type, evaluation.source_id)}
                  className="text-primary hover:underline"
                >
                  {evaluation.source_name}
                </Link>
              </dd>
            </div>
          )}
          {evaluation?.tools && evaluation.tools.length > 0 && (
            <div className="studio-scoring-run-tools flex min-w-0 gap-2">
              <dt className="text-muted-foreground">Tools</dt>
              <dd className="min-w-0 font-mono text-[13px] break-words">
                {evaluation.tools.map((tool) => tool.name).join(", ")}
              </dd>
            </div>
          )}
          {evaluation?.judge_provider && (
            <div className="studio-scoring-run-judge flex gap-2">
              <dt className="text-muted-foreground">Judge</dt>
              <dd className="font-medium">
                {evaluation.judge_provider} · {evaluation.judge_model}
              </dd>
            </div>
          )}
        </dl>
        <details className="studio-scoring-agent-prompt">
          <summary className="w-fit cursor-pointer font-medium">System prompt</summary>
          <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-[var(--studio-code)] p-3 font-mono text-xs leading-5 break-words whitespace-pre-wrap">
            {config.system_prompt}
          </pre>
        </details>
      </>
    )}
  </section>
);
