import { cn } from "~/lib/utils";

export const STUDIO_NAME = "H2 Studio";

type StudioLogoProps = {
  /** Dòng phụ dưới tên, vd "RAG Studio". */
  caption?: string;
  className?: string;
};

/** Monogram h2 giữ rõ nét cả khi sidebar thu gọn. */
export const StudioLogo = ({ caption, className }: StudioLogoProps) => (
  <span className={cn("studio-logo flex items-center gap-2.5", className)}>
    <svg viewBox="0 0 32 32" aria-hidden className="size-8 shrink-0 text-primary">
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path
        d="M7 9v14m0-6a4 4 0 0 1 8 0v6m4-9a3.5 3.5 0 0 1 7 0c0 2-2 3.5-7 7v2h7"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="text-primary-foreground"
      />
    </svg>
    <span className="grid leading-tight">
      <span className="studio-display text-[17px] font-semibold tracking-tight">{STUDIO_NAME}</span>
      {caption && (
        <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
          {caption}
        </span>
      )}
    </span>
  </span>
);
