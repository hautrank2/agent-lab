import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  documentAddUrlApi,
  documentAddUrlBatchApi,
  documentChunksApi,
  documentDeleteApi,
  documentDiscoverUrlsApi,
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
  AgentUrlDiscoverItemModel,
} from "~/types";
import type { KbFormValues } from "~/app/knowledge/_components/kb-form/type";
import type { AddDocumentTab } from "../add-document-dialog";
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
  const [dialogError, setDialogError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sourceUrl, setSourceUrl] = useState("");
  const [addingUrl, setAddingUrl] = useState(false);
  const [includeSubpaths, setIncludeSubpaths] = useState(false);
  const [maxPages, setMaxPages] = useState(20);
  const [maxDepth, setMaxDepth] = useState(2);
  const [discovering, setDiscovering] = useState(false);
  const [discoveredItems, setDiscoveredItems] = useState<AgentUrlDiscoverItemModel[] | null>(null);
  const [discoverTruncated, setDiscoverTruncated] = useState(false);
  const [selectedUrls, setSelectedUrls] = useState<string[]>([]);
  const [addDialogOpen, setAddDialogOpen] = useState(false);
  const [addDialogTab, setAddDialogTab] = useState<AddDocumentTab>("upload");

  const [editing, setEditing] = useState(false);
  const [confirmDeleteKb, setConfirmDeleteKb] = useState(false);
  const [deletingKb, setDeletingKb] = useState(false);
  const [deletingDoc, setDeletingDoc] = useState<AgentDocumentModel | null>(null);
  const [processingDocId, setProcessingDocId] = useState<string | null>(null);
  const [viewing, setViewing] = useState<AgentDocumentModel | null>(null);
  const [viewerData, setViewerData] = useState<AgentDocumentChunksModel | null>(null);
  const [viewerError, setViewerError] = useState<string | null>(null);

  const pending = documents.some((d) => d.status === "queued" || d.status === "processing");
  const processingDoc = processingDocId
    ? (documents.find((d) => d.id === processingDocId) ?? null)
    : null;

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

  const resetDiscover = () => {
    setDiscoveredItems(null);
    setDiscoverTruncated(false);
    setSelectedUrls([]);
  };

  const openAddDialog = (tab: AddDocumentTab) => {
    setDialogError(null);
    setUploadSkipped([]);
    resetDiscover();
    setAddDialogTab(tab);
    setAddDialogOpen(true);
  };

  const changeSourceUrl = (value: string) => {
    setSourceUrl(value);
    if (discoveredItems) resetDiscover();
  };

  const discoverUrls = async () => {
    const url = sourceUrl.trim();
    if (!url) return;
    setDialogError(null);
    setUploadSkipped([]);
    setDiscovering(true);
    try {
      const result = await documentDiscoverUrlsApi(kbId, {
        url,
        max_pages: maxPages,
        max_depth: maxDepth,
      });
      setDiscoveredItems(result.items);
      setDiscoverTruncated(result.truncated);
      setSelectedUrls(
        result.items.filter((item) => !item.already_in_kb).map((item) => item.url),
      );
    } catch (err) {
      setDialogError(errorMessage(err));
    } finally {
      setDiscovering(false);
    }
  };

  const toggleUrl = (url: string) => {
    setSelectedUrls((prev) =>
      prev.includes(url) ? prev.filter((item) => item !== url) : [...prev, url],
    );
  };

  const toggleAllUrls = () => {
    if (!discoveredItems) return;
    const selectable = discoveredItems
      .filter((item) => !item.already_in_kb)
      .map((item) => item.url);
    const allSelected =
      selectable.length > 0 && selectable.every((url) => selectedUrls.includes(url));
    setSelectedUrls(allSelected ? [] : selectable);
  };

  const importSelectedUrls = async () => {
    if (selectedUrls.length === 0) return;
    setDialogError(null);
    setAddingUrl(true);
    setNotice(null);
    try {
      const result = await documentAddUrlBatchApi(kbId, { urls: selectedUrls });
      setUploadSkipped(result.skipped);
      setNotice(
        result.documents.length > 0
          ? `Fetched ${result.documents.length} pages, processing in the background.`
          : null,
      );
      refresh();
      if (result.skipped.length === 0) {
        setSourceUrl("");
        resetDiscover();
        setAddDialogOpen(false);
      }
    } catch (err) {
      setDialogError(errorMessage(err));
    } finally {
      setAddingUrl(false);
    }
  };

  const upload = async (files: File[]) => {
    setDialogError(null);
    setUploading(true);
    setNotice(null);
    try {
      const result = await documentUploadApi(kbId, files);
      setUploadSkipped(result.skipped);
      setNotice(
        result.documents.length > 0
          ? `Received ${result.documents.length} documents, processing in the background.`
          : null,
      );
      refresh();
      if (result.skipped.length === 0) {
        setAddDialogOpen(false);
      }
    } catch (err) {
      setDialogError(errorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  const addUrl = async () => {
    const url = sourceUrl.trim();
    if (!url) return;
    setDialogError(null);
    setAddingUrl(true);
    setNotice(null);
    try {
      const doc = await documentAddUrlApi(kbId, { url });
      setSourceUrl("");
      setNotice(`Fetched ${doc.filename}, processing in the background.`);
      setAddDialogOpen(false);
      refresh();
    } catch (err) {
      setDialogError(errorMessage(err));
    } finally {
      setAddingUrl(false);
    }
  };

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
    setConfirmDeleteKb(true);
  };

  const confirmDeleteKbAction = () => {
    if (!kb) return;
    run(async () => {
      setDeletingKb(true);
      try {
        await kbDeleteApi(kbId);
        setConfirmDeleteKb(false);
        router.push("/knowledge");
      } finally {
        setDeletingKb(false);
      }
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
    setDeletingDoc(doc);
  };

  const confirmDeleteDocumentAction = () => {
    if (!deletingDoc) return;
    const doc = deletingDoc;
    run(async () => {
      setBusyId(doc.id);
      try {
        await documentDeleteApi(doc.id);
        setDeletingDoc(null);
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
    dialogError,
    notice,
    busyId,
    upload,
    sourceUrl,
    setSourceUrl: changeSourceUrl,
    addingUrl,
    addUrl,
    includeSubpaths,
    setIncludeSubpaths,
    maxPages,
    setMaxPages,
    maxDepth,
    setMaxDepth,
    discovering,
    discoveredItems,
    discoverTruncated,
    selectedUrls,
    discoverUrls,
    toggleUrl,
    toggleAllUrls,
    importSelectedUrls,
    addDialogOpen,
    setAddDialogOpen,
    addDialogTab,
    setAddDialogTab,
    openAddDialog,
    sync,
    editing,
    setEditing,
    saveKb,
    deleteKb,
    confirmDeleteKb,
    setConfirmDeleteKb,
    deletingKb,
    confirmDeleteKbAction,
    reindex,
    deleteDocument,
    deletingDoc,
    setDeletingDoc,
    confirmDeleteDocumentAction,
    processingDoc,
    openProcessing: (doc: AgentDocumentModel) => setProcessingDocId(doc.id),
    closeProcessing: () => setProcessingDocId(null),
    viewing,
    viewerData,
    viewerError,
    openViewer,
    closeViewer: () => setViewing(null),
  };
};
