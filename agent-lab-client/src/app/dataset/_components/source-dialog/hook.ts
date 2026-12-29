import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { errorMessage } from "~/app/scoring/_components/hook";
import { useLlmOptions } from "~/hooks/useLlmOptions";
import {
  dataSourceListApi,
  driveListApi,
  kbListApi,
  scoringEvaluationCreateApi,
} from "~/lib/agent-api";
import type {
  AgentDataSourceModel,
  AgentScoringDatasetKindType,
  AgentScoringSourceType,
} from "~/types";

import type { SourceOptionModel, SourcesByTypeModel, UseSourceDialogProps } from "./type";

/** Bảng của catalog ShoppingBench; server kiểm tra lại đủ cột. */
const SHOP_TABLE = "products";

const kindsOf = (source: AgentDataSourceModel): AgentScoringDatasetKindType[] => {
  if (source.type !== "postgres") return ["answer"];
  const names = source.all_tables
    ? source.table_schemas.map((table) => table.name)
    : source.tables.map((table) => table.name);
  return names.includes(SHOP_TABLE) ? ["shopping", "sql", "answer"] : ["sql", "answer"];
};

const toOption = (source: AgentDataSourceModel): SourceOptionModel => ({
  id: source.id,
  name: source.name,
  kinds: kindsOf(source),
});

export const useSourceDialog = ({ source: fixed }: UseSourceDialogProps) => {
  const router = useRouter();
  const { config } = useStudioConfig();
  const { options: judges } = useLlmOptions(config);
  const [sources, setSources] = useState<SourcesByTypeModel | null>(null);
  const [type, setType] = useState<AgentScoringSourceType>(
    fixed ? "data_source" : "knowledge_base",
  );
  const [sourceChoice, setSourceChoice] = useState("");
  const [kindChoice, setKindChoice] = useState<AgentScoringDatasetKindType | null>(null);
  const [judgeChoice, setJudgeChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (fixed) return;
    const controller = new AbortController();
    const { signal } = controller;
    // Data source và drive có thể đang tắt trên server: coi như không có, không chặn hai loại kia.
    Promise.allSettled([kbListApi(signal), dataSourceListApi(signal), driveListApi(signal)]).then(
      ([kbs, dataSources, drives]) => {
        if (signal.aborted) return;
        if (kbs.status === "rejected") setError(errorMessage(kbs.reason));
        setSources({
          knowledge_base:
            kbs.status === "fulfilled"
              ? kbs.value.map(({ id, name }) => ({ id, name, kinds: ["answer"] }))
              : [],
          data_source:
            dataSources.status === "fulfilled"
              ? dataSources.value.map(toOption)
              : [],
          drive:
            drives.status === "fulfilled"
              ? drives.value.map(({ id, name }) => ({ id, name, kinds: ["answer"] }))
              : [],
        });
      },
    );
    return () => controller.abort();
  }, [fixed]);

  const options = fixed ? [toOption(fixed)] : (sources?.[type] ?? []);
  const source = options.find((item) => item.id === sourceChoice) ?? options[0] ?? null;
  const kind = source?.kinds.find((item) => item === kindChoice) ?? source?.kinds[0] ?? "answer";
  const judge = judges.find((item) => item.value === judgeChoice) ?? judges[0] ?? null;

  const create = async () => {
    if (!source) return;
    setBusy(true);
    setError(null);
    try {
      const dataset = await scoringEvaluationCreateApi({
        source_type: type,
        source_id: source.id,
        kind,
        ...(kind === "answer" && judge
          ? { judge_provider: judge.provider, judge_model: judge.model }
          : {}),
      });
      router.push(`/dataset/${dataset.id}`); // giữ `busy` để không tạo hai lần
    } catch (err) {
      setError(errorMessage(err));
      setBusy(false);
    }
  };

  return {
    loading: !fixed && sources === null,
    type,
    setType,
    options,
    source,
    setSource: setSourceChoice,
    kind,
    setKind: setKindChoice,
    judges,
    judge,
    setJudge: setJudgeChoice,
    busy,
    error,
    ready: source !== null && (kind !== "answer" || judge !== null),
    create,
  };
};
