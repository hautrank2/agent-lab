export type StudioThemeType = "light" | "dark" | "system";

export type StudioThemeContextModel = {
  theme: StudioThemeType;
  setTheme: (theme: StudioThemeType) => void;
};

export type StudioThemeRootProps = {
  children: React.ReactNode;
  /** Class biến font (next/font) — gắn cả lên <body> để Dialog trong portal dùng được. */
  className?: string;
};

export type UseStudioThemeRootProps = Pick<StudioThemeRootProps, "className">;
