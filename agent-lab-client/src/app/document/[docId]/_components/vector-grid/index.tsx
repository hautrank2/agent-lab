"use client";

import { useVectorGrid } from "./hook";
import type { VectorGridProps } from "./type";

/** Cả vector xếp thành lưới (mặc định 32 cột), rê chuột để đọc từng chiều. */
export const VectorGrid = (props: VectorGridProps) => {
  const { vector, columns = 32 } = props;
  const { canvasRef, rows, scale, hover, onMove, clearHover } =
    useVectorGrid(props);

  return (
    <div className="studio-vector-grid grid gap-1.5">
      <canvas
        ref={canvasRef}
        aria-label={`Vector with ${vector.length} dimensions`}
        className="w-full cursor-crosshair rounded-md bg-muted [image-rendering:pixelated]"
        style={{ aspectRatio: `${columns} / ${rows}` }}
        onMouseMove={onMove}
        onMouseLeave={clearHover}
      />
      <p className="flex justify-between gap-2 font-mono text-[11px] text-muted-foreground">
        <span>
          {hover
            ? `dim ${hover.dim} = ${hover.value.toFixed(5)}`
            : `${columns} × ${rows} grid · hover a cell`}
        </span>
        <span>full color at |v| ≥ {scale.toFixed(3)}</span>
      </p>
    </div>
  );
};
