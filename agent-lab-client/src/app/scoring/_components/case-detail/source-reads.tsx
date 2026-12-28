import { ChevronRight } from "lucide-react";

import { DriveReadList } from "~/app/qa/_components/qa-app/drive-read-list";
import { ToolCallList } from "~/app/qa/_components/qa-app/tool-call-list";

import type { SourceReadsProps } from "./type";

/** Agent đã đọc gì để trả lời, để phân biệt "không tìm thấy" với "tìm thấy nhưng trả lời sai". */
export const SourceReads = ({ attempt }: SourceReadsProps) => (
  <div className="studio-scoring-source-reads grid gap-3">
    {attempt.passages.length > 0 && (
      <details className="studio-scoring-passages group/passages">
        <summary className="w-fit cursor-pointer list-none text-xs text-muted-foreground transition-colors hover:text-foreground [&::-webkit-details-marker]:hidden">
          <ChevronRight className="mr-1 inline size-3.5 align-[-2px] transition-transform group-open/passages:rotate-90" />
          {attempt.passages.length} passage{attempt.passages.length === 1 ? "" : "s"} given to
          the agent
        </summary>
        <ol className="mt-2 grid max-h-96 divide-y divide-border/60 overflow-y-auto rounded-lg border border-border/60 text-xs">
          {attempt.passages.map((passage, index) => (
            <li key={index} className="studio-scoring-passage grid gap-1 px-3 py-2">
              <p className="flex justify-between gap-3 font-medium">
                <span className="min-w-0 break-words">
                  {passage.filename}
                  {passage.page !== null && `, p. ${passage.page}`}
                </span>
                <span className="shrink-0 font-normal text-muted-foreground tabular-nums">
                  {passage.score.toFixed(2)}
                </span>
              </p>
              <p className="leading-5 break-words whitespace-pre-wrap text-muted-foreground">
                {passage.text}
              </p>
            </li>
          ))}
        </ol>
      </details>
    )}
    {attempt.drive_reads.length > 0 && <DriveReadList reads={attempt.drive_reads} open={false} />}
    {attempt.tool_calls.length > 0 && <ToolCallList calls={attempt.tool_calls} open={false} />}
  </div>
);
