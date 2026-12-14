export const formatDuration = (value: number | null | undefined) => {
  if (value === null || value === undefined) return "—";
  return value >= 1000
    ? `${(value / 1000).toLocaleString("vi-VN", { maximumFractionDigits: 2 })} s`
    : `${value.toLocaleString("vi-VN", { maximumFractionDigits: 1 })} ms`;
};

export const formatCount = (value: number | undefined) =>
  value === undefined ? "—" : value.toLocaleString("vi-VN");

export const categoryLabel = (value: string) => ({
  all: "Tất cả",
  mongodb: "MongoDB",
  postgres: "PostgreSQL",
  mysql: "MySQL",
  huggingface: "Hugging Face (CV)",
  unknown: "Chưa xác định",
}[value] ?? value);
