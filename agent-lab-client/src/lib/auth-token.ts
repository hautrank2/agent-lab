/**
 * Token đăng nhập (Bearer) lưu trong localStorage, kèm kênh thông báo để giao diện
 * chuyển ngay sang màn đăng nhập khi token bị xoá (đăng xuất, server trả 401).
 */

const tokenKey = "agent-lab:auth-token";
const listeners = new Set<() => void>();

let tokenCache: string | null | undefined;

const notify = () => {
  listeners.forEach((listener) => listener());
};

export const getAuthToken = (): string | null => {
  if (tokenCache === undefined) {
    try {
      tokenCache = window.localStorage.getItem(tokenKey);
    } catch {
      tokenCache = null;
    }
  }
  return tokenCache;
};

export const setAuthToken = (token: string | null) => {
  tokenCache = token;
  try {
    if (token) {
      window.localStorage.setItem(tokenKey, token);
    } else {
      window.localStorage.removeItem(tokenKey);
    }
  } catch {
    // Storage bị chặn: token chỉ sống trong phiên hiện tại.
  }
  notify();
};

export const subscribeAuthToken = (listener: () => void) => {
  listeners.add(listener);

  // Đăng nhập / đăng xuất ở tab khác cũng áp dụng cho tab này.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== tokenKey) return;
    tokenCache = event.newValue;
    listener();
  };
  window.addEventListener("storage", onStorage);

  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
};
