import Image from "next/image";

import { cn } from "~/lib/utils";

export const STUDIO_NAME = "H2 Studio";

type StudioLogoProps = {
  /** Dòng phụ dưới tên, vd "RAG Studio". */
  caption?: string;
  className?: string;
};

/** Dùng chung SVG với favicon để monogram luôn đồng nhất. */
export const StudioLogo = ({ caption, className }: StudioLogoProps) => (
  <span className={cn("studio-logo flex items-center gap-2.5", className)}>
    <Image
      src="/icon.svg"
      alt=""
      width={36}
      height={36}
      unoptimized
      className="studio-logo-mark size-9 shrink-0"
    />
    <span className="grid leading-tight">
      {caption && (
        <span className="text-2xl font-medium uppercase text-muted-foreground">
          {caption}
        </span>
      )}
    </span>
  </span>
);
