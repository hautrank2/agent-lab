import { ChevronLeft } from "lucide-react";
import Link from "next/link";
import { cn } from "~/lib/utils";

type PageHeadingProps = {
  title: string;
  description?: React.ReactNode;
  /** Link quay lại trang cha, vd { href: "/knowledge", label: "Knowledge base" }. */
  back?: { href: string; label: string; };
  /** Nút hành động bên phải. */
  children?: React.ReactNode;
  className?: string;
};

/** Tiêu đề trang trong console: chữ sans, mô tả, nút hành động. */
export const PageHeading = ({ title, description, back, children, className }: PageHeadingProps) => (
  <header className={cn("studio-page-heading grid gap-3", className)}>
    {back && (
      <Link
        href={back.href}
        className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ChevronLeft className="size-4" />
        {back.label}
      </Link>
    )}
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div className="grid min-w-0 gap-1.5">
        <h1 className="studio-display text-3xl font-semibold tracking-tight">{title}</h1>
        {description && (
          <p className="max-w-2xl text-sm leading-6 text-muted-foreground">{description}</p>
        )}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </div>
  </header>
);
