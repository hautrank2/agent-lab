"use client";

import { usePathname } from "next/navigation";

import { AuthGate } from "./auth-gate";
import { StudioConfigProvider } from "./config-provider";
import { ConsoleShell } from "./console-shell";

type StudioFrameProps = {
  children: React.ReactNode;
};

/** Trang khách xem được khi chưa đăng nhập; chỉ được gọi API `/public/...`. */
const guestPaths = ["/explore", "/explore/challenge", "/trial"];

/** Mọi trang nằm sau đăng nhập và trong console, trừ trang khách. */
export const StudioFrame = ({ children }: StudioFrameProps) => {
  const pathname = usePathname();
  if (guestPaths.includes(pathname)) return children;

  return (
    <AuthGate>
      <StudioConfigProvider>
        <ConsoleShell>{children}</ConsoleShell>
      </StudioConfigProvider>
    </AuthGate>
  );
};
