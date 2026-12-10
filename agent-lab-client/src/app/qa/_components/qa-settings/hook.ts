import { useSyncExternalStore, type CSSProperties } from "react";

import type {
  QaFontType,
  QaLineHeightType,
  QaSettingOptionType,
  QaSettingsType,
  QaTextSizeType,
  QaWidthType,
} from "./type";

const storageKey = "agent-lab:qa-settings";

export const defaultQaSettings: QaSettingsType = {
  font: "serif",
  size: "md",
  lineHeight: "normal",
  width: "normal",
};

export const fontOptions: QaSettingOptionType<QaFontType>[] = [
  { value: "serif", label: "Serif" },
  { value: "sans", label: "Sans" },
  { value: "mono", label: "Mono" },
];
export const sizeOptions: QaSettingOptionType<QaTextSizeType>[] = [
  { value: "sm", label: "S" },
  { value: "md", label: "M" },
  { value: "lg", label: "L" },
  { value: "xl", label: "XL" },
];
export const lineHeightOptions: QaSettingOptionType<QaLineHeightType>[] = [
  { value: "compact", label: "Compact" },
  { value: "normal", label: "Normal" },
  { value: "relaxed", label: "Relaxed" },
];
export const widthOptions: QaSettingOptionType<QaWidthType>[] = [
  { value: "narrow", label: "Narrow" },
  { value: "normal", label: "Normal" },
  { value: "wide", label: "Wide" },
];

const fontFamilies: Record<QaFontType, string> = {
  serif: "var(--font-studio-serif), ui-serif, Georgia, serif",
  sans: "var(--font-studio-sans), ui-sans-serif, system-ui, sans-serif",
  mono: "ui-monospace, SFMono-Regular, Menlo, Consolas, monospace",
};
const fontSizes: Record<QaTextSizeType, string> = {
  sm: "14px",
  md: "16px",
  lg: "18px",
  xl: "20px",
};
const lineHeights: Record<QaLineHeightType, string> = {
  compact: "1.5",
  normal: "1.75",
  relaxed: "2",
};
const widths: Record<QaWidthType, string> = {
  narrow: "42rem",
  normal: "48rem",
  wide: "64rem",
};

// Chỉ nhận giá trị còn hợp lệ: key cũ hoặc bị sửa tay trong storage rơi về mặc định.
const pick = <T extends string>(
  options: QaSettingOptionType<T>[],
  value: unknown,
  fallback: T,
) => options.find((option) => option.value === value)?.value ?? fallback;

const parse = (raw: string | null): QaSettingsType => {
  if (!raw) return defaultQaSettings;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== "object" || data === null) return defaultQaSettings;
    const record = data as Record<string, unknown>;
    return {
      font: pick(fontOptions, record.font, defaultQaSettings.font),
      size: pick(sizeOptions, record.size, defaultQaSettings.size),
      lineHeight: pick(
        lineHeightOptions,
        record.lineHeight,
        defaultQaSettings.lineHeight,
      ),
      width: pick(widthOptions, record.width, defaultQaSettings.width),
    };
  } catch {
    return defaultQaSettings;
  }
};

// Store dùng chung để nút Settings và vùng hội thoại đọc cùng một giá trị;
// SSR luôn trả mặc định để không lệch hydrate.
let cache: QaSettingsType | null = null;
const listeners = new Set<() => void>();

const read = () => {
  if (cache === null) {
    try {
      cache = parse(window.localStorage.getItem(storageKey));
    } catch {
      cache = defaultQaSettings;
    }
  }
  return cache;
};

const write = (next: QaSettingsType) => {
  cache = next;
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(next));
  } catch {
    // Storage bị chặn: vẫn áp dụng trong phiên hiện tại.
  }
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  // Đồng bộ khi đổi ở tab khác.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== storageKey) return;
    cache = parse(event.newValue);
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};

export const useQaSettings = () => {
  const settings = useSyncExternalStore(
    subscribe,
    read,
    () => defaultQaSettings,
  );

  const style = {
    "--qa-font": fontFamilies[settings.font],
    "--qa-font-size": fontSizes[settings.size],
    "--qa-line-height": lineHeights[settings.lineHeight],
    "--qa-width": widths[settings.width],
  } as CSSProperties;

  return {
    settings,
    style,
    updateSettings: (patch: Partial<QaSettingsType>) => {
      write({ ...read(), ...patch });
    },
    resetSettings: () => write(defaultQaSettings),
  };
};
