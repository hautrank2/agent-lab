"use client";

import { cn } from "~/lib/utils";

import { useSnowfall } from "./hook";
import type { SnowfallProps } from "./type";

/**
 * Tuyết rơi vẽ bằng canvas: nhiều lớp xa / gần, gió đổi chiều, bông mềm và bông
 * gần bị nhoè. Màu lấy từ `--xmas-flake` / `--xmas-flake-halo` (đổi theo theme).
 */
export const Snowfall = ({ className }: SnowfallProps) => {
  const { canvasRef } = useSnowfall();

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className={cn(
        "studio-xmas-snowfall pointer-events-none size-full",
        className,
      )}
      // Hook đọc lại hai màu này (đã resolve theo theme) để tô bông tuyết.
      style={{
        color: "var(--xmas-flake)",
        outlineColor: "var(--xmas-flake-halo)",
      }}
    />
  );
};
