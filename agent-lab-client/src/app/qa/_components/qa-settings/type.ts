import type { CSSProperties } from "react";

export type QaFontType = "serif" | "sans" | "mono";
export type QaTextSizeType = "sm" | "md" | "lg" | "xl";
export type QaLineHeightType = "compact" | "normal" | "relaxed";
export type QaWidthType = "narrow" | "normal" | "wide";

export type QaSettingsType = {
  font: QaFontType;
  size: QaTextSizeType;
  lineHeight: QaLineHeightType;
  width: QaWidthType;
};

export type QaSettingOptionType<T extends string> = {
  value: T;
  label: string;
};

export type QaSettingsProps = {
  settings: QaSettingsType;
  /** CSS variables of the current settings, for the preview inside the portal. */
  style: CSSProperties;
  onChange: (patch: Partial<QaSettingsType>) => void;
  onReset: () => void;
};

export type QaSegmentedProps<T extends string> = {
  label: string;
  value: T;
  options: QaSettingOptionType<T>[];
  onChange: (value: T) => void;
};
