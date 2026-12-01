import { createContext, useContext, useEffect, useSyncExternalStore } from "react";
import type {
  StudioThemeContextModel,
  StudioThemeType,
  UseStudioThemeRootProps,
} from "./type";

const storageKey = "agent-lab:theme";
const themes: StudioThemeType[] = ["light", "dark", "system"];

// Lựa chọn theme sống trong localStorage; SSR luôn ra "system" để không lệch hydrate.
let cached: StudioThemeType | null = null;
const listeners = new Set<() => void>();

const readTheme = (): StudioThemeType => {
  if (cached) return cached;
  try {
    const raw = window.localStorage.getItem(storageKey);
    cached = themes.find((theme) => theme === raw) ?? "system";
  } catch {
    cached = "system";
  }
  return cached;
};

const writeTheme = (theme: StudioThemeType) => {
  cached = theme;
  try {
    window.localStorage.setItem(storageKey, theme);
  } catch {
    // Storage bị chặn: vẫn đổi theme trong phiên hiện tại.
  }
  listeners.forEach((listener) => listener());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const StudioThemeContext = createContext<StudioThemeContextModel>({
  theme: "system",
  setTheme: writeTheme,
});

export const useStudioTheme = () => useContext(StudioThemeContext);

export const useStudioThemeRoot = ({ className }: UseStudioThemeRootProps) => {
  const theme = useSyncExternalStore(subscribe, readTheme, () => "system" as const);

  // Dialog / Select render qua portal ra <body> — gắn theme + font lên body khi đang
  // ở studio, gỡ khi rời đi để phần còn lại của app giữ theme tối của nó.
  useEffect(() => {
    const body = document.body;
    const classes = ["studio-theme", ...(className?.split(" ").filter(Boolean) ?? [])];
    body.classList.add(...classes);
    body.dataset.studioTheme = theme;
    return () => {
      body.classList.remove(...classes);
      delete body.dataset.studioTheme;
    };
  }, [theme, className]);

  return { theme, setTheme: writeTheme };
};
