import type { AgentScoringCheckModel, AgentScoringResultDetailModel } from "~/types";

import type { useCaseDetail } from "./hook";

export type CaseDetailProps = {
  view: ReturnType<typeof useCaseDetail>;
  className?: string;
};

export type SourceReadsProps = {
  attempt: AgentScoringResultDetailModel;
};

export type CheckListProps = {
  checks: AgentScoringCheckModel[];
};
