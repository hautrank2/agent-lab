import { useEffect, useRef, useState } from "react";
import { documentVectorsApi } from "~/lib/agent-api";
import { resolveColor } from "~/lib/css-color";
import type { AgentDocumentVectorsModel } from "~/types";
import type { UseDocumentVectorsProps, VectorCellType } from "./type";

/** |giá trị| ở phân vị này được tô đậm nhất — vài chiều ngoại lai không làm nhạt cả bảng. */
const SCALE_PERCENTILE = 0.99;

export const useDocumentVectors = ({
  documentId,
  filename,
}: UseDocumentVectorsProps) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [data, setData] = useState<AgentDocumentVectorsModel | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState<VectorCellType | null>(null);
  const [selected, setSelected] = useState(0);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    documentVectorsApi(documentId, controller.signal)
      .then(setData)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Unknown error");
      });
    return () => controller.abort();
  }, [documentId]);

  const magnitudes = (data?.chunks ?? [])
    .flatMap((c) => c.vector.map(Math.abs))
    .sort((a, b) => a - b);
  const scale =
    magnitudes[Math.floor((magnitudes.length - 1) * SCALE_PERCENTILE)] ?? 1;

  // Vẽ ma trận: mỗi hàng một chunk, mỗi cột một chiều; 1 pixel một ô, CSS phóng to.
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !data || data.dim === 0) return;

    const positive = resolveColor("text-primary");
    const negative = resolveColor("text-destructive");
    canvas.width = data.dim;
    canvas.height = data.chunks.length;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    data.chunks.forEach((chunk, row) => {
      chunk.vector.forEach((value, dim) => {
        ctx.globalAlpha = Math.min(Math.abs(value) / (scale || 1), 1);
        ctx.fillStyle = value >= 0 ? positive : negative;
        ctx.fillRect(dim, row, 1, 1);
      });
    });
  }, [data, scale]);

  const cellAt = (event: React.MouseEvent<HTMLCanvasElement>) => {
    if (!data || data.dim === 0) return null;
    const rect = event.currentTarget.getBoundingClientRect();
    const dim = Math.floor(
      ((event.clientX - rect.left) / rect.width) * data.dim
    );
    const row = Math.floor(
      ((event.clientY - rect.top) / rect.height) * data.chunks.length
    );
    const value = data.chunks[row]?.vector[dim];
    return value === undefined ? null : { row, dim, value };
  };

  const onMove = (event: React.MouseEvent<HTMLCanvasElement>) => {
    setHover(cellAt(event));
  };

  const onClick = (event: React.MouseEvent<HTMLCanvasElement>) => {
    const cell = cellAt(event);
    if (cell) {
      setSelected(cell.row);
      setCopied(false);
    }
  };

  const selectedChunk = data?.chunks[selected] ?? null;

  const copySelected = async () => {
    if (!selectedChunk) return;
    await navigator.clipboard.writeText(JSON.stringify(selectedChunk.vector));
    setCopied(true);
  };

  const downloadAll = () => {
    if (!data) return;
    const blob = new Blob([JSON.stringify(data, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${filename.replace(/\.[^.]+$/, "")}-vectors.json`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return {
    canvasRef,
    data,
    error,
    scale,
    hover,
    clearHover: () => setHover(null),
    onMove,
    onClick,
    selected,
    selectChunk: (row: number) => {
      setSelected(row);
      setCopied(false);
    },
    selectedChunk,
    copied,
    copySelected,
    downloadAll,
  };
};
