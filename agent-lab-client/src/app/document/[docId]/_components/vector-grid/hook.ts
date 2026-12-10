import { useEffect, useRef, useState } from "react";
import { resolveColor } from "~/lib/css-color";
import type { UseVectorGridProps, VectorGridCellType } from "./type";

/** |giá trị| ở phân vị này được tô đậm nhất — vài chiều ngoại lai không làm nhạt cả lưới. */
const SCALE_PERCENTILE = 0.99;

export const useVectorGrid = ({ vector, columns = 32 }: UseVectorGridProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [hover, setHover] = useState<VectorGridCellType | null>(null);

  const rows = Math.ceil(vector.length / columns);
  const magnitudes = vector.map(Math.abs).sort((a, b) => a - b);
  const scale =
    magnitudes[Math.floor((magnitudes.length - 1) * SCALE_PERCENTILE)] || 1;

  // Mỗi chiều một ô: xanh dương, đỏ âm, đậm nhạt theo độ lớn.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const positive = resolveColor("text-primary");
    const negative = resolveColor("text-destructive");
    canvas.width = columns;
    canvas.height = rows;
    ctx.clearRect(0, 0, columns, rows);
    vector.forEach((value, dim) => {
      ctx.globalAlpha = Math.min(Math.abs(value) / scale, 1);
      ctx.fillStyle = value >= 0 ? positive : negative;
      ctx.fillRect(dim % columns, Math.floor(dim / columns), 1, 1);
    });
  }, [vector, columns, rows, scale]);

  const onMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    const col = Math.floor(((event.clientX - rect.left) / rect.width) * columns);
    const row = Math.floor(((event.clientY - rect.top) / rect.height) * rows);
    const dim = row * columns + col;
    const value = vector[dim];
    setHover(value === undefined ? null : { dim, value });
  };

  return {
    canvasRef,
    rows,
    scale,
    hover,
    onMove,
    clearHover: () => setHover(null),
  };
};
