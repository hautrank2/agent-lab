import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";

import type { HeadToHeadProps } from "./type";

/** Hai agent trên cùng các câu: câu nào chỉ một bên làm được. */
export const HeadToHead = ({ left, right }: HeadToHeadProps) => {
  const rightByCase = new Map(right.results.map((result) => [result.case_id, result.passed]));
  const count = (leftPassed: boolean, rightPassed: boolean) =>
    left.results.filter(
      ({ case_id, passed }) => passed === leftPassed && rightByCase.get(case_id) === rightPassed,
    ).length;
  const onlyLeft = count(true, false);
  const onlyRight = count(false, true);
  const lead = Math.abs(onlyLeft - onlyRight);
  const leader = onlyLeft > onlyRight ? left.name : right.name;

  return (
    <section
      aria-label="Head to head"
      className={cn(cardVariants(), "studio-scoring-head-to-head grid gap-4 p-5")}
    >
      <div className="grid gap-0.5">
        <h2 className="studio-display text-lg font-semibold">
          {lead === 0 ? "Both pass the same number" : `${leader} passes ${lead} more`}
        </h2>
        <p className="text-sm text-muted-foreground">
          On the same {left.results.length} questions.
          {left.results.length < 100 &&
            " With this few questions, a small gap can be chance."}
        </p>
      </div>
      <dl className="grid grid-cols-2 gap-x-6 gap-y-4 lg:grid-cols-4">
        {[
          [`Only ${left.name} passed`, onlyLeft],
          [`Only ${right.name} passed`, onlyRight],
          ["Both passed", count(true, true)],
          ["Both failed", count(false, false)],
        ].map(([name, value]) => (
          <div key={name} className="grid min-w-0 content-between gap-1">
            <dt className="text-xs break-words text-muted-foreground">{name}</dt>
            <dd className="studio-display text-2xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
};
