"use client";

import { cn } from "~/lib/utils";
import { StudioThemeContext, useStudioThemeRoot } from "./hook";
import type { StudioThemeRootProps } from "./type";

export const StudioThemeRoot = (props: StudioThemeRootProps) => {
  const { children, className } = props;
  const value = useStudioThemeRoot(props);

  return (
    <StudioThemeContext value={value}>
      <div
        data-studio-theme={value.theme}
        className={cn(
          "studio-theme studio-root relative isolate min-h-dvh bg-background text-foreground antialiased",
          className
        )}
      >
        {children}
      </div>
    </StudioThemeContext>
  );
};
