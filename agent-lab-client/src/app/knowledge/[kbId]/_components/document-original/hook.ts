import { useEffect, useState } from "react";
import {
  documentFileBlobUrlApi,
  documentFileOpenApi,
  documentPreviewApi,
} from "~/lib/agent-api";
import type { AgentDocumentPreviewModel } from "~/types";
import type { UseDocumentOriginalProps } from "./type";

export const useDocumentOriginal = ({ doc }: UseDocumentOriginalProps) => {
  // PDF để trình duyệt tự hiển thị từ file gốc — không cần bản xem trước.
  const isPdf = doc.ext === ".pdf";
  const [preview, setPreview] = useState<AgentDocumentPreviewModel | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [fileError, setFileError] = useState<string | null>(null);

  // PDF nhúng bằng blob: iframe không gửi được header Authorization.
  useEffect(() => {
    if (!isPdf) return;
    const controller = new AbortController();
    let url: string | null = null;
    documentFileBlobUrlApi(doc.id, controller.signal)
      .then((next) => {
        url = next;
        setPdfUrl(next);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : "Unknown error");
      });
    return () => {
      controller.abort();
      if (url) URL.revokeObjectURL(url);
    };
  }, [doc.id, isPdf]);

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
    pdfUrl,
    fileError,
    openFile: (download: boolean) => {
      setFileError(null);
      documentFileOpenApi(doc.id, doc.filename, download).catch(
        (err: unknown) => {
          setFileError(err instanceof Error ? err.message : "Unknown error");
        },
      );
    },
  };
};
