import type { FormEvent } from "react";

import type { AgentUserModel } from "~/types";

export type AuthContextModel = {
  /** Tài khoản đang đăng nhập; null khi chưa tải xong `/auth/me`. */
  user: AgentUserModel | null;
  logout: () => Promise<void>;
};

export type AuthGateProps = {
  children: React.ReactNode;
};

export type LoginFormModel = {
  username: string;
  password: string;
};

export type LoginScreenProps = {
  form: LoginFormModel;
  setField: (field: keyof LoginFormModel, value: string) => void;
  error: string | null;
  submitting: boolean;
  /** Hiện mật khẩu dạng chữ (nút con mắt). */
  showPassword: boolean;
  toggleShowPassword: () => void;
  submit: (event: FormEvent<HTMLFormElement>) => Promise<void>;
};
