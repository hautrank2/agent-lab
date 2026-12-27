import { Check, ChevronRight, CircleAlert, Copy } from "lucide-react";
import { AgentAvatar } from "~/app/_components/agent-avatar";
import { AnswerText } from "~/app/_components/answer-text";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { formatMs } from "~/lib/format";
import { DriveReadList } from "./drive-read-list";
import { PromptDialog } from "./prompt-dialog";
import { ToolCallList } from "./tool-call-list";
import type { MessageItemProps } from "./type";

/** Chữ hiện trong lúc tool chạy; tool không có ở đây là truy vấn database. */
const RUNNING_LABELS: Record<string, string> = {
  read_drive: "Reading the drive…",
  find_products: "Searching products…",
  view_products: "Checking product details…",
  check_voucher: "Checking the voucher…",
  recommend_products: "Preparing the recommendation…",
};

/** Một tin nhắn: câu hỏi (bong bóng bên phải) hoặc câu trả lời (chữ serif, nguồn, prompt). */
export const MessageItem = ({ message, agent, copied, onCopy }: MessageItemProps) => {
  if (message.role === "user") {
    return (
      <div className="studio-qa-user flex justify-end" data-message-id={message.id}>
        <p className="min-w-0 max-w-[85%] whitespace-pre-wrap wrap-anywhere rounded-2xl bg-[var(--studio-bubble)] px-4 py-2.5 text-[length:calc(var(--qa-font-size)-1px)] leading-[var(--qa-line-height)]">
          {message.content}
        </p>
      </div>
    );
  }

  const { meta } = message;
  const retrieval = meta?.retrieval;
  const hits = retrieval?.hits ?? [];
  const toolCalls = meta?.tool_calls ?? [];
  const driveReads = meta?.drive_reads ?? [];
  const runningLabel = RUNNING_LABELS[message.runningTool ?? ""] ?? "Querying the database…";
  const anchorPrefix = `src-${message.id}`;
  const multipleKbs = new Set(hits.map((hit) => hit.kb_id)).size > 1;

  return (
    <div className="studio-qa-assistant flex gap-3" data-message-id={message.id}>
      <AgentAvatar name={agent?.name ?? "?"} icon={agent?.icon} color={agent?.color ?? "sky"} size="sm" className="mt-1" />
      {/* minmax(0,1fr): cột auto sẽ giãn theo query/tên file dài trong các summary truncate. */}
      <div className="grid min-w-0 flex-1 grid-cols-[minmax(0,1fr)] gap-3">
        {message.content ? (
          <div className="studio-qa-answer wrap-break-word font-[family-name:var(--qa-font)] text-[length:var(--qa-font-size)] leading-[var(--qa-line-height)]">
            <AnswerText
              text={message.content}
              anchorPrefix={anchorPrefix}
              trailing={
                message.streaming && (
                  <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-middle" />
                )
              }
            />
          </div>
        ) : message.streaming ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Spinner />
            {message.runningTool
              ? runningLabel
              : meta
              ? retrieval
                ? `Retrieved ${hits.length} passages, waiting for ${meta.model}…`
                : `Waiting for ${meta.model}…`
              : "Searching the documents…"}
          </p>
        ) : null}

        {message.status === "error" && (
          <p className="flex gap-2 wrap-anywhere rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {message.error ?? "Failed to answer"}
          </p>
        )}
        {message.status === "stopped" && (
          <p className="text-xs text-muted-foreground">Stopped.</p>
        )}

        {!message.streaming && meta && (
          <div className="studio-qa-meta flex flex-wrap items-center gap-x-1 gap-y-1 text-xs text-muted-foreground">
            {message.content && (
              <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs text-muted-foreground" onClick={onCopy}>
                {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />}
                {copied ? "Copied" : "Copy"}
              </Button>
            )}
            {meta.prompt.length > 0 && <PromptDialog meta={meta} />}
            <span className="px-2 font-mono">
              {meta.provider} · {meta.model}
            </span>
            {retrieval && <span className="px-1">Retrieval {formatMs(retrieval.elapsed_ms)}</span>}
            {meta.llm_ms !== null && <span className="px-1">LLM {formatMs(meta.llm_ms)}</span>}
          </div>
        )}

        {toolCalls.length > 0 && <ToolCallList calls={toolCalls} open={Boolean(message.streaming)} />}
        {driveReads.length > 0 && <DriveReadList reads={driveReads} open={Boolean(message.streaming)} />}
        {message.streaming && message.content && message.runningTool && (
          <p className="flex items-center gap-2 text-xs text-muted-foreground">
            <Spinner /> {runningLabel}
          </p>
        )}

        {hits.length > 0 && (
          <details className="studio-qa-sources group/sources" open={message.streaming}>
            <summary className="w-fit cursor-pointer list-none text-xs text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRight className="mr-1 inline size-3.5 align-[-2px] transition-transform group-open/sources:rotate-90" />
              {hits.length} sources · {[...new Set(hits.map((hit) => hit.filename))].length} documents
            </summary>
            {/* Một khung chung, mỗi nguồn một dòng nhỏ — bấm dòng để xem nội dung chunk. */}
            <ol className="mt-2 divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 text-xs">
              {hits.map((hit) => (
                <li key={hit.chunk_id}>
                  <details
                    id={`${anchorPrefix}-${hit.rank}`}
                    data-chunk-id={hit.chunk_id}
                    className="group/source scroll-mt-24 target:bg-primary/5"
                  >
                    <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-1.5 text-muted-foreground transition-colors hover:bg-muted/40 hover:text-foreground [&::-webkit-details-marker]:hidden">
                      <span className="w-4 shrink-0 text-right font-mono tabular-nums">{hit.rank}</span>
                      <span className="min-w-0 truncate text-foreground/80">{hit.filename}</span>
                      <span className="shrink-0">
                        {hit.page
                          ? `${hit.filename.toLowerCase().endsWith(".xlsx") ? "sheet" : "p."} ${hit.page} · `
                          : ""}
                        #{hit.chunk_index}
                        {multipleKbs && ` · ${hit.kb_name}`}
                      </span>
                      <span
                        className="ml-auto shrink-0 font-mono tabular-nums"
                        title={`cosine similarity = ${hit.score}`}
                      >
                        {hit.score.toFixed(3)}
                      </span>
                    </summary>
                    <p className="whitespace-pre-wrap border-t border-border/60 bg-muted/20 px-3 py-2 leading-5 text-foreground/80">
                      {hit.text}
                    </p>
                  </details>
                </li>
              ))}
            </ol>
          </details>
        )}
        {retrieval && hits.length === 0 && !message.streaming && (
          <p className="text-xs text-amber-600">
            No passage reached the agent&apos;s min_score, so the LLM answered with an empty context.
          </p>
        )}
      </div>
    </div>
  );
};
