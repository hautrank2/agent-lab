export type VectorGridProps = {
  vector: number[];
  /** Số ô mỗi hàng; 768 chiều → 32 × 24. */
  columns?: number;
};

export type UseVectorGridProps = VectorGridProps;

export type VectorGridCellType = {
  dim: number;
  value: number;
};
