import { usePathname } from "next/navigation";
import { useState, useSyncExternalStore } from "react";

const collapsedKey = "agent-lab:sidebar-collapsed";

// Trạng thái thu nhỏ sidebar sống trong localStorage (tiện ích riêng mỗi trình duyệt);
// SSR luôn ra "mở rộng" để không lệch hydrate.
let collapsedCache: boolean | null = null;
const collapsedListeners = new Set<() => void>();

const readCollapsed = () => {
  if (collapsedCache === null) {
    try {
      collapsedCache = window.localStorage.getItem(collapsedKey) === "1";
    } catch {
      collapsedCache = false;
    }
  }
  return collapsedCache;
};

const writeCollapsed = (collapsed: boolean) => {
  collapsedCache = collapsed;
  try {
    window.localStorage.setItem(collapsedKey, collapsed ? "1" : "0");
  } catch {
    // Storage bị chặn: vẫn thu nhỏ trong phiên hiện tại.
  }
  collapsedListeners.forEach((listener) => listener());
};

const subscribeCollapsed = (listener: () => void) => {
  collapsedListeners.add(listener);
  return () => collapsedListeners.delete(listener);
};

export const useConsoleShell = () => {
  const pathname = usePathname();
  // Lưu path lúc mở drawer: chuyển trang là path đổi → drawer tự đóng, không cần effect.
  const [openedAt, setOpenedAt] = useState<string | null>(null);
  const mobileOpen = openedAt === pathname;
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  // SSR luôn render bản mở rộng: chỉ animate độ rộng sau khi người dùng bấm nút, để lúc
  // tải trang ở trạng thái thu nhỏ sidebar không co lại trước mắt người dùng.
  const [animateWidth, setAnimateWidth] = useState(false);

  const matches = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);
  const isActive = (href: string, exact = false, alsoMatch: string[] = []) =>
    exact ? pathname === href : matches(href) || alsoMatch.some(matches);

  return {
    mobileOpen,
    openMobile: () => setOpenedAt(pathname),
    closeMobile: () => setOpenedAt(null),
    collapsed,
    animateWidth,
    toggleCollapsed: () => {
      setAnimateWidth(true);
      writeCollapsed(!collapsed);
    },
    isActive,
    fullBleed: isActive("/qa"),
  };
};
