"use client";

import { KeyRound, LogOut, UserRound } from "lucide-react";
import { useState } from "react";

import { useAuth } from "~/app/_components/auth-gate/hook";
import { ChangePasswordDialog } from "~/app/_components/change-password-dialog";
import { cn } from "~/lib/utils";

type AccountMenuProps = {
  /** Sidebar đang thu nhỏ (chỉ có tác dụng từ lg). */
  collapsed: boolean;
};

const actionClassName =
  "grid size-8 shrink-0 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-sidebar-accent/60 hover:text-foreground";

/** Tài khoản ở chân sidebar: tên, đổi mật khẩu, đăng xuất. */
export const AccountMenu = ({ collapsed }: AccountMenuProps) => {
  const { user, logout } = useAuth();
  const [changingPassword, setChangingPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  return (
    <div
      className={cn(
        "studio-account-menu flex items-center gap-1",
        collapsed && "lg:flex-col",
      )}
    >
      <p
        className={cn(
          "flex min-w-0 flex-1 items-center gap-2 text-sm font-medium",
          collapsed && "lg:hidden",
        )}
        title={user?.username}
      >
        <UserRound className="size-4 shrink-0 text-muted-foreground" />
        <span className="truncate">{user?.username ?? "Signed in"}</span>
      </p>
      <button
        type="button"
        onClick={() => setChangingPassword(true)}
        aria-label="Change password"
        title="Change password"
        className={actionClassName}
      >
        <KeyRound className="size-4" />
      </button>
      <button
        type="button"
        disabled={signingOut}
        onClick={() => {
          setSigningOut(true);
          void logout();
        }}
        aria-label="Sign out"
        title="Sign out"
        className={cn(actionClassName, "disabled:opacity-50")}
      >
        <LogOut className="size-4" />
      </button>

      <ChangePasswordDialog
        open={changingPassword}
        onOpenChange={setChangingPassword}
      />
    </div>
  );
};
