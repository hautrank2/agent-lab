"use client";

import { StudioConfigContext, useStudioConfigProvider } from "./hook";
import type { StudioConfigProviderProps } from "./type";

export const StudioConfigProvider = ({ children }: StudioConfigProviderProps) => {
  const value = useStudioConfigProvider();
  return <StudioConfigContext value={value}>{children}</StudioConfigContext>;
};
