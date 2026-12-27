import { CircleCheck, CircleX } from "lucide-react";

import type { CheckListProps } from "./type";

/** Từng yêu cầu của khách và sản phẩm agent chốt có đáp ứng không. */
export const CheckList = ({ checks }: CheckListProps) => (
  <section className="studio-scoring-checks grid gap-2">
    <h4 className="text-xs font-medium">
      Requirements met ({checks.filter((check) => check.ok).length} of {checks.length})
    </h4>
    <ul className="studio-scoring-check-list divide-y divide-border/60 overflow-hidden rounded-lg border border-border/60 text-sm">
      {checks.map((check, index) => (
        <li
          key={index}
          data-ok={check.ok}
          className="studio-scoring-check flex items-start gap-3 px-3 py-2"
        >
          {check.ok ? (
            <CircleCheck
              aria-label="Met"
              className="mt-0.5 size-4 shrink-0 text-[light-dark(#047857,#34d399)]"
            />
          ) : (
            <CircleX
              aria-label="Not met"
              className="mt-0.5 size-4 shrink-0 text-destructive"
            />
          )}
          <span className="studio-scoring-check-item w-14 shrink-0 text-muted-foreground">
            {check.item === null ? "All" : `Item ${check.item}`}
          </span>
          <span className="min-w-0 flex-1 break-words">
            {check.requirement}
            <span className="block text-xs text-muted-foreground">
              {check.actual}
            </span>
          </span>
        </li>
      ))}
    </ul>
  </section>
);
