"use client";

import Link from "next/link";

import { StudioLogo } from "~/app/_components/studio-logo";
import { ThemeToggle } from "~/app/_components/theme-toggle";
import { Button } from "~/components/ui/button";
import { useSignedIn } from "~/hooks";
import { cn } from "~/lib/utils";

type GuestHeaderProps = {
  /** Nội dung giữa logo và nút đăng nhập, vd chọn trợ lý. */
  children?: React.ReactNode;
  className?: string;
};

/** Thanh đầu của các trang khách xem được khi chưa đăng nhập. */
export const GuestHeader = ({ children, className }: GuestHeaderProps) => {
  const signedIn = useSignedIn();
  return (
    <header
      className={cn("guest-header shrink-0 border-b border-border/60", className)}
    >
      <div className="mx-auto flex w-full max-w-7xl items-center gap-2 px-4 py-3 sm:gap-3 sm:px-8">
        <Link href="/explore" aria-label="About H2 Studio" className="mr-auto">
          <StudioLogo
            caption="Studio"
            className="[&>span>span]:text-base max-sm:[&>span]:hidden"
          />
        </Link>
        {children}
        <ThemeToggle className="border-border" />
        <Button asChild size="sm" variant="secondary">
          <Link href="/">{signedIn ? "Open studio" : "Sign in"}</Link>
        </Button>
      </div>
    </header>
  );
};
