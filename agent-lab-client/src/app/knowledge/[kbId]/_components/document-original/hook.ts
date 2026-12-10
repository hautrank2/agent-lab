import { useEffect, useState } from "react";
import { documentFileUrl, documentPreviewApi } from "~/lib/agent-api";
import type { AgentDocumentPreviewModel } from "~/types";
import type { UseDocumentOriginalProps } from "./type";

export const useDocumentOriginal = ({ doc }: UseDocumentOriginalProps) => {
  // PDF để trình duyệt tự hiển thị từ file gốc — không cần bản xem trước.
  const isPdf = doc.ext === ".pdf";
  const [preview, setPreview] = useState<AgentDocumentPreviewModel | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isPdf) return;
    const controller = new AbortController();
    documentPreviewApi(doc.id, controller.signal)
      .then(setPreview)
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Unknown error");
      });
    return () => controller.abort();
  }, [doc.id, isPdf]);

  return {
    isPdf,
    preview,
    error,
    fileUrl: documentFileUrl(doc.id),
    downloadUrl: documentFileUrl(doc.id, true),
  };
};
