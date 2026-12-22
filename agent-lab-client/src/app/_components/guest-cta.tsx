import { ArrowRight } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";

import { cn } from "~/lib/utils";
import "~/styles/guest.css";

type GuestCtaProps = {
  href: string;
  label: string;
  caption: string;
  icon: LucideIcon;
  /** lg: nút chính của landing page; md: nằm trong form đăng nhập. */
  size?: "md" | "lg";
  className?: string;
};

/** Nút mời khách dùng thử: nền gradient, viền sáng chạy quanh. */
export const GuestCta = ({
  href,
  label,
  caption,
  icon: Icon,
  size = "md",
  className,
}: GuestCtaProps) => (
  <Link
    href={href}
    className={cn(
      "guest-cta group flex items-center text-left focus-visible:outline-3 focus-visible:outline-offset-6 focus-visible:outline-primary",
      size === "lg"
        ? "gap-4 rounded-[2rem] px-5 py-5 sm:gap-6 sm:px-8 sm:py-7"
        : "gap-3.5 rounded-2xl px-4 py-3.5",
      className,
    )}
  >
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-full bg-white/18 transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-12",
        size === "lg" ? "size-14 sm:size-16" : "size-10",
      )}
    >
      <Icon className={size === "lg" ? "size-7 sm:size-8" : "size-5"} />
    </span>
    <span className="grid min-w-0 flex-1 gap-0.5">
      <span
        className={cn(
          "font-bold",
          size === "lg"
            ? "text-2xl tracking-tight sm:text-4xl"
            : "text-base leading-tight",
        )}
      >
        {label}
      </span>
      <span
        className={cn(
          "text-white/90",
          size === "lg" ? "text-sm sm:text-base" : "text-xs",
        )}
      >
        {caption}
      </span>
    </span>
    <ArrowRight
      className={cn(
        "shrink-0 transition-transform duration-300 group-hover:translate-x-1.5",
        size === "lg" ? "size-7 sm:size-9" : "size-5",
      )}
    />
  </Link>
);
