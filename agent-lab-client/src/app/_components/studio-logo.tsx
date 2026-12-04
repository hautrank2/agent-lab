import { cn } from "~/lib/utils";

export const STUDIO_NAME = "Nimbus";

type StudioLogoProps = {
  /** Dòng phụ dưới tên, vd "RAG Studio". */
  caption?: string;
  className?: string;
};

/** Logo app: đám mây (nimbus) trên ô bo tròn màu primary, kèm tên. */
export const StudioLogo = ({ caption, className }: StudioLogoProps) => (
  <span className={cn("studio-logo flex items-center gap-2.5", className)}>
    <svg viewBox="0 0 32 32" aria-hidden className="size-8 shrink-0 text-primary">
      <rect width="32" height="32" rx="9" fill="currentColor" />
      <path
        d="M10.6 22.5a4.1 4.1 0 0 1-.5-8.17 6.3 6.3 0 0 1 12.04-1.4A4.8 4.8 0 0 1 21.9 22.5Z"
        className="fill-primary-foreground"
      />
      <circle cx="15.6" cy="17.4" r="1.25" className="fill-primary" />
      <circle cx="19.4" cy="17.4" r="1.25" className="fill-primary" />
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
