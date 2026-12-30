import type { AgentProviderInfoModel } from "~/types";

export type LlmProviderModel = AgentProviderInfoModel & {
  /** Tên hiển thị, vd "Groq". */
  label: string;
  /** Dùng được ngay: đã có API key, hoặc server local đang trả lời. */
  ready: boolean;
  status: string;
  models: string[];
  /** Đang hỏi server local danh sách model. */
  loading: boolean;
  error: string | null;
};

export type ModelTableProps = {
  providers: LlmProviderModel[];
};

export type ProviderCardProps = {
  provider: LlmProviderModel;
};
