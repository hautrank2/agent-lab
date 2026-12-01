import type { AgentConfigModel } from "~/types";

export type StudioConfigContextModel = {
  config: AgentConfigModel | null;
  error: string | null;
  loading: boolean;
  /** Tải lại (vd sau khi bật server / sửa .env). */
  refresh: () => void;
};

export type StudioConfigProviderProps = {
  children: React.ReactNode;
};
