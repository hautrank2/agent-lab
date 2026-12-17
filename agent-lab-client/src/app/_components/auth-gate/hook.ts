import {
  createContext,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from "react";
import type { FormEvent } from "react";

import { authLoginApi, authLogoutApi, authMeApi } from "~/lib/agent-api";
import {
  getAuthToken,
  setAuthToken,
  subscribeAuthToken,
} from "~/lib/auth-token";
import type { AgentUserModel } from "~/types";

import type { AuthContextModel, LoginFormModel } from "./type";

export const AuthContext = createContext<AuthContextModel>({
  user: null,
  logout: async () => undefined,
});

/** Tài khoản đang đăng nhập và hàm đăng xuất — dùng trong mọi trang. */
export const useAuth = () => useContext(AuthContext);

const emptyForm: LoginFormModel = { username: "", password: "" };

export const useAuthGate = () => {
  // SSR không đọc được localStorage: `undefined` = chưa biết, hiện màn chờ.
  const token = useSyncExternalStore(
    subscribeAuthToken,
    getAuthToken,
    () => undefined,
  );
  const [me, setMe] = useState<{
    token: string;
    user: AgentUserModel | null;
  } | null>(null);
  const [form, setForm] = useState<LoginFormModel>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    if (!token) return;
    const controller = new AbortController();
    authMeApi(controller.signal)
      .then((user) => setMe({ token, user }))
      .catch(() => {
        // 401 đã tự xoá token (về màn đăng nhập). Lỗi mạng: vẫn vào studio,
        // chip trạng thái server ở sidebar báo offline.
        if (!controller.signal.aborted) setMe({ token, user: null });
      });
    return () => controller.abort();
  }, [token]);

  const checked = me !== null && me.token === token;

  return {
    status:
      token === undefined || (token && !checked)
        ? ("checking" as const)
        : token
          ? ("signed-in" as const)
          : ("signed-out" as const),
    context: {
      user: checked ? me.user : null,
      logout: async () => {
        // Token bị huỷ trên server; lỗi mạng vẫn xoá ở trình duyệt.
        await authLogoutApi().catch(() => undefined);
        setAuthToken(null);
        setMe(null);
      },
    } satisfies AuthContextModel,
    form,
    setField: (field: keyof LoginFormModel, value: string) => {
      setForm((prev) => ({ ...prev, [field]: value }));
    },
    error,
    submitting,
    showPassword,
    toggleShowPassword: () => setShowPassword((value) => !value),
    submit: async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      setSubmitting(true);
      setError(null);
      try {
        const result = await authLoginApi(form);
        setMe({ token: result.token, user: result.user });
        setForm(emptyForm);
        setShowPassword(false);
        setAuthToken(result.token);
      } catch (err) {
        setError(err instanceof Error ? err.message : "Sign in failed");
      } finally {
        setSubmitting(false);
      }
    },
  };
};
