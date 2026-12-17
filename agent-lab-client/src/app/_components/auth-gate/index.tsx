"use client";

import { Spinner } from "~/components/ui/spinner";

import { AuthContext, useAuthGate } from "./hook";
import { LoginScreen } from "./login-screen";
import type { AuthGateProps } from "./type";

/** Chặn toàn bộ studio sau màn đăng nhập; mọi API cần token Bearer. */
export const AuthGate = ({ children }: AuthGateProps) => {
  const {
    status,
    context,
    form,
    setField,
    error,
    submitting,
    showPassword,
    toggleShowPassword,
    submit,
  } = useAuthGate();

  if (status === "checking") {
    return (
      <div className="studio-auth-checking grid min-h-dvh place-items-center">
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Checking your session…
        </p>
      </div>
    );
  }

  if (status === "signed-out") {
    return (
      <LoginScreen
        form={form}
        setField={setField}
        error={error}
        submitting={submitting}
        showPassword={showPassword}
        toggleShowPassword={toggleShowPassword}
        submit={submit}
      />
    );
  }

  return <AuthContext value={context}>{children}</AuthContext>;
};
