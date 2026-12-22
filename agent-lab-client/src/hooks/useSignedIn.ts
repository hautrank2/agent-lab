import { useSyncExternalStore } from "react";

import { getAuthToken, subscribeAuthToken } from "~/lib/auth-token";

/** Trình duyệt đang giữ token đăng nhập hay không (SSR luôn là false). */
export const useSignedIn = () =>
  useSyncExternalStore(
    subscribeAuthToken,
    () => Boolean(getAuthToken()),
    () => false,
  );
