import type { AgentScoringRunModel } from "~/types";

import type { useDatasetCases, useDatasets } from "../hook";

export type DatasetCasesProps = {
  datasetList: ReturnType<typeof useDatasets>;
  cases: ReturnType<typeof useDatasetCases>;
};

export type RunTableProps = {
  runs: AgentScoringRunModel[];
};
