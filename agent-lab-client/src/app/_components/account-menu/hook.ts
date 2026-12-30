import { useState } from "react";

import { useAuth } from "~/app/_components/auth-gate/hook";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { useStudioTheme } from "~/app/_components/theme-root/hook";
import type { DatabaseStateType } from "./type";

export const useAccountMenu = () => {
  const { user, logout } = useAuth();
  const { theme, setTheme } = useStudioTheme();
  const { config, error, loading } = useStudioConfig();
  const [changingPassword, setChangingPassword] = useState(false);
  const [signingOut, setSigningOut] = useState(false);

  const db = config?.database;
  const databaseState: DatabaseStateType = loading
    ? "checking"
    : error || !db?.connected
      ? "off"
      : "on";
  const databaseLabel = loading
    ? "Checking…"
    : error
      ? "Server offline"
      : !db?.configured
        ? "DB not configured"
        : db.connected
          ? `${db.mode === "mongomock" ? "mongomock" : "MongoDB"} · ${db.database}`
          : "DB disconnected";

  return {
    username: user?.username ?? "Signed in",
    theme,
    setTheme,
    database: {
      state: databaseState,
      label: databaseLabel,
      error: db?.error ?? error,
      vectorSearch: db?.connected ? db.vector_search : null,
    },
    changingPassword,
    setChangingPassword,
    signingOut,
    signOut: () => {
      setSigningOut(true);
      void logout();
    },
  };
};
