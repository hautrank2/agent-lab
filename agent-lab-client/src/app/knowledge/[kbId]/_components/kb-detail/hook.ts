import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  documentAddUrlApi,
  documentChunksApi,
  documentDeleteApi,
  documentListApi,
  documentReindexApi,
  documentSyncApi,
  documentUploadApi,
  kbDeleteApi,
  kbGetApi,
  kbUpdateApi,
} from "~/lib/agent-api";
import type {
  AgentDocumentChunksModel,
  AgentDocumentModel,
  AgentKnowledgeBaseModel,
  AgentUploadSkipModel,
} from "~/types";
import type { KbFormValues } from "~/app/knowledge/_components/kb-form/type";
import type { UseKbDetailProps } from "./type";

const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : "Unknown error";

const POLL_MS = 1500;

export const useKbDetail = ({ kbId }: UseKbDetailProps) => {
  const router = useRouter();
  const [kb, setKb] = useState<AgentKnowledgeBaseModel | null>(null);
  const [documents, setDocuments] = useState<AgentDocumentModel[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [version, setVersion] = useState(0);

  const [uploading, setUploading] = useState(false);
  const [uploadSkipped, setUploadSkipped] = useState<AgentUploadSkipModel[]>([]);
  const [actionError, setActionError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [addingUrl, setAddingUrl] = useState(false);

  const [editing, setEditing] = useState(false);
  const [viewing, setViewing] = useState<AgentDocumentModel | null>(null);
  const [viewerData, setViewerData] = useState<AgentDocumentChunksModel | null>(null);
  const [viewerError, setViewerError] = useState<string | null>(null);

  const pending = documents.some((d) => d.status === "queued" || d.status === "processing");

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([kbGetApi(kbId, controller.signal), documentListApi(kbId, controller.signal)])
      .then(([nextKb, nextDocs]) => {
        setKb(nextKb);
        setDocuments(nextDocs);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorMessage(err));
      });
    return () => controller.abort();
  }, [kbId, version]);

  // Tài liệu đang xử lý nền → hỏi lại server định kỳ tới khi xong hết.
  useEffect(() => {
    if (!pending) return;
    const timer = setInterval(() => setVersion((v) => v + 1), POLL_MS);
    return () => clearInterval(timer);
  }, [pending]);

  const refresh = () => setVersion((v) => v + 1);

  const run = async (action: () => Promise<void>) => {
    setActionError(null);
    try {
      await action();
    } catch (err) {
      setActionError(errorMessage(err));
    }
  };

  const upload = (files: File[]) =>
    run(async () => {
      setUploading(true);
      setNotice(null);
      try {
        const result = await documentUploadApi(kbId, files);
        setUploadSkipped(result.skipped);
        setNotice(
          result.documents.length > 0
            ? `Received ${result.documents.length} documents, processing in the background.`
            : null
        );
        refresh();
      } finally {
        setUploading(false);
      }
    });

  const addUrl = () =>
    run(async () => {
      const url = sourceUrl.trim();
      if (!url) return;
      setAddingUrl(true);
      setNotice(null);
      try {
        const doc = await documentAddUrlApi(kbId, { url });
        setSourceUrl("");
        setNotice(`Fetched ${doc.filename}, processing in the background.`);
        refresh();
      } finally {
        setAddingUrl(false);
      }
    });

  const sync = (doc: AgentDocumentModel) =>
    run(async () => {
      setBusyId(doc.id);
      setNotice(null);
      try {
        const result = await documentSyncApi(doc.id);
        setNotice(
          result.changed
            ? `${doc.filename} changed at the source, reprocessing.`
            : `${doc.filename} is up to date.`
        );
      } finally {
        setBusyId(null);
        // Sync lỗi vẫn ghi `last_sync_error` lên tài liệu → tải lại để hiển thị.
        refresh();
      }
    });

  const saveKb = async (values: KbFormValues) => {
    const result = await kbUpdateApi(kbId, values);
    setKb(result.knowledge_base);
    setEditing(false);
    setNotice(
      result.reindexed > 0 ? `Reprocessing ${result.reindexed} documents with the new settings.` : null
    );
    refresh();
  };

  const deleteKb = () => {
    if (!kb) return;
    const ok = window.confirm(
      `Delete knowledge base "${kb.name}" with its ${kb.n_documents} documents and all chunks? This cannot be undone.`
    );
    if (!ok) return;
    run(async () => {
      await kbDeleteApi(kbId);
      router.push("/knowledge");
    });
  };

  const reindex = (doc: AgentDocumentModel) =>
    run(async () => {
      setBusyId(doc.id);
      try {
        await documentReindexApi(doc.id);
        refresh();
      } finally {
        setBusyId(null);
      }
    });

  const deleteDocument = (doc: AgentDocumentModel) => {
    if (!window.confirm(`Delete "${doc.filename}" and its chunks?`)) return;
    run(async () => {
      setBusyId(doc.id);
      try {
        await documentDeleteApi(doc.id);
        refresh();
      } finally {
        setBusyId(null);
      }
    });
  };

  const openViewer = async (doc: AgentDocumentModel) => {
    setViewing(doc);
    setViewerData(null);
    setViewerError(null);
    try {
      setViewerData(await documentChunksApi(doc.id));
    } catch (err) {
      setViewerError(errorMessage(err));
    }
  };

  return {
    kb,
    documents,
    loadError,
    pending,
    uploading,
    uploadSkipped,
    actionError,
    notice,
    busyId,
    upload,
    sourceUrl,
    setSourceUrl,
    addingUrl,
    addUrl,
    sync,
    editing,
    setEditing,
    saveKb,
    deleteKb,
    reindex,
    deleteDocument,
    viewing,
    viewerData,
    viewerError,
    openViewer,
    closeViewer: () => setViewing(null),
  };
};
