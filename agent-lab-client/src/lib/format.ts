/** 1536 -> "1.5 KB", 3_500_000 -> "3.3 MB". */
export const formatBytes = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb < 10 ? 1 : 0)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(mb < 10 ? 1 : 0)} MB`;
};

/** Tên file bỏ đuôi; rỗng -> "image". */
export const fileStem = (name: string): string =>
  name.replace(/\.[^.]+$/, "") || "image";

/** Đuôi file in hoa từ tên hoặc MIME, vd "PNG". */
export const fileExtLabel = (file: File): string =>
  (file.name.match(/\.([^.]+)$/)?.[1] ?? file.type.split("/")[1] ?? "?").toUpperCase();

const dateTimeFormat = new Intl.DateTimeFormat("en-US", {
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

/** Chuỗi ISO -> "Nov 29, 10:15 AM" theo giờ máy người xem. */
export const formatDateTime = (iso: string): string => dateTimeFormat.format(new Date(iso));

/** 850 -> "850 ms", 4100 -> "4.1s", 100800 -> "1m 40.8s". */
export const formatMs = (ms: number): string => {
  if (ms < 1000) return `${Math.round(ms)} ms`;
  const tenths = Math.round(ms / 100);
  const minutes = Math.floor(tenths / 600);
  const seconds = (tenths % 600) / 10;
  if (!minutes) return `${seconds.toFixed(1)}s`;
  return seconds ? `${minutes}m ${seconds}s` : `${minutes}m`;
};

/** Phần trăm thay đổi dung lượng, vd 1000 -> 370 = -63. */
export const sizeDeltaPercent = (before: number, after: number): number =>
  before > 0 ? Math.round(((after - before) / before) * 100) : 0;
