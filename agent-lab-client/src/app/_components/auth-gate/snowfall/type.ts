export type SnowfallProps = {
  className?: string;
};

export type UseSnowfallProps = SnowfallProps;

/** Một bông tuyết; `depth` 0 = xa (nhỏ, chậm, mờ), 1 = gần (to, nhanh, nhoè). */
export type SnowflakeModel = {
  x: number;
  y: number;
  radius: number;
  depth: number;
  /** Tốc độ rơi, px / ms. */
  speed: number;
  /** Biên độ lắc ngang, px / ms. */
  sway: number;
  swayFrequency: number;
  phase: number;
  opacity: number;
};
