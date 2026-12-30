import type { LlmProviderModel } from "./type";

/** Câu thay cho danh sách khi provider chưa có model nào để hiện. */
export const emptyText = ({ name, loading, error }: LlmProviderModel) => {
  if (name === "custom") return "Enter the server URL and model in the agent form.";
  if (loading) return "Checking the local server…";
  return error ?? "No models installed yet.";
};
