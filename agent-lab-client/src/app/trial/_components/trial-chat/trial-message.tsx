import { ChevronRight, CircleAlert } from "lucide-react";

import { AgentAvatar } from "~/app/_components/agent-avatar";
import { AnswerText } from "~/app/_components/answer-text";
import { Spinner } from "~/components/ui/spinner";

import type { TrialMessageProps } from "./type";

/** Một tin nhắn của chat thử; câu trả lời kèm các đoạn tài liệu AI đã đọc. */
export const TrialMessage = ({ message, assistant }: TrialMessageProps) => {
  if (message.role === "user") {
    return (
      <div className="trial-user flex justify-end" data-message-id={message.id}>
        <p className="max-w-[85%] min-w-0 rounded-2xl bg-[var(--studio-bubble)] px-4 py-2.5 leading-7 wrap-anywhere whitespace-pre-wrap">
          {message.content}
        </p>
      </div>
    );
  }

  const anchorPrefix = `trial-${message.id}`;
  const sources = message.context?.sources ?? [];
  const active =
    message.status === "searching" || message.status === "writing";
  // Câu chào, câu hỏi ngoài tài liệu không trích nguồn → không gợi ý mở nguồn.
  const cited = /\[\d/.test(message.content);

  return (
    <div className="trial-assistant flex gap-3" data-message-id={message.id}>
      <AgentAvatar
        name={assistant.title}
        icon={assistant.icon}
        color={assistant.color}
        size="sm"
        className="mt-1"
      />
      <div className="grid min-w-0 flex-1 gap-3">
        {message.content && (
          <div className="leading-7 wrap-break-word">
            <AnswerText
              text={message.content}
              anchorPrefix={anchorPrefix}
              trailing={
                active && (
                  <span className="ml-0.5 inline-block h-4 w-1.5 animate-pulse bg-primary align-middle" />
                )
              }
            />
          </div>
        )}
        {active && !message.content && (
          <p className="flex min-h-7 items-center gap-2 text-sm text-muted-foreground">
            <Spinner />
            {message.status === "searching"
              ? "Searching the document…"
              : "Writing the answer…"}
          </p>
        )}
        {message.status === "stopped" && (
          <p className="text-xs text-muted-foreground">Stopped.</p>
        )}
        {message.error && (
          <p
            role="alert"
            className="flex gap-2 rounded-lg border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm text-destructive"
          >
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {message.error}
          </p>
        )}
        {!active && cited && sources.length > 0 && (
          <details className="trial-sources group/sources">
            <summary className="w-fit cursor-pointer list-none text-xs text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
              <ChevronRight className="mr-1 inline size-3.5 align-[-2px] transition-transform group-open/sources:rotate-90" />
              {sources.length} passages from {message.context?.title}
            </summary>
            <ol className="mt-2 divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 text-sm">
              {sources.map((source) => (
                <li
                  key={source.rank}
                  id={`${anchorPrefix}-${source.rank}`}
                  className="flex scroll-mt-6 gap-3 px-3 py-2.5 leading-6 transition-colors target:bg-primary/10"
                >
                  <span className="font-mono text-xs leading-6 text-primary">
                    {source.rank}
                  </span>
                  <span className="min-w-0 flex-1 whitespace-pre-wrap">
                    {source.text}
                  </span>
                  <span
                    className="font-mono text-xs leading-6 text-muted-foreground"
                    title={`cosine similarity = ${source.score}`}
                  >
                    {source.score.toFixed(2)}
                  </span>
                </li>
              ))}
            </ol>
          </details>
        )}
      </div>
    </div>
  );
};
