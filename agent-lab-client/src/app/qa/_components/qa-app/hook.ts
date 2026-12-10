import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useStudioConfig } from "~/app/_components/config-provider/hook";
import { llmOptionValue, useLlmOptions } from "~/hooks";
import {
  agentListApi,
  conversationCreateApi,
  conversationDeleteApi,
  conversationGetApi,
  conversationListApi,
  conversationRenameApi,
  conversationSendApi,
} from "~/lib/agent-api";
import type {
  AgentChatEventType,
  AgentConversationModel,
  AgentMessageModel,
  AgentProfileModel,
} from "~/types";
import { useQaSettings } from "../qa-settings/hook";
import type { QaConversationCopyState, QaConversationGroupModel, QaMessageModel } from "./type";

const errorMessage = (err: unknown): string =>
  err instanceof Error ? err.message : "Unknown error";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Nhóm hội thoại theo thời điểm cập nhật: Hôm nay / 7 ngày qua / Cũ hơn. */
const groupConversations = (items: AgentConversationModel[]): QaConversationGroupModel[] => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const today = startOfToday.getTime();
  const groups: QaConversationGroupModel[] = [
    { label: "Today", items: [] },
    { label: "Previous 7 days", items: [] },
    { label: "Older", items: [] },
  ];
  items.forEach((item) => {
    const time = new Date(item.updated_at).getTime();
    const index = time >= today ? 0 : time >= today - 7 * DAY_MS ? 1 : 2;
    groups[index].items.push(item);
  });
  return groups.filter((group) => group.items.length > 0);
};

const localMessage = (
  id: string,
  role: "user" | "assistant",
  content: string,
  streaming = false
): QaMessageModel => ({
  id,
  conversation_id: "",
  role,
  content,
  status: "done",
  error: null,
  meta: null,
  created_at: new Date().toISOString(),
  streaming,
});

export const useQaApp = () => {
  const router = useRouter();
  const searchParams = useSearchParams();

  const [agents, setAgents] = useState<AgentProfileModel[] | null>(null);
  const [conversations, setConversations] = useState<AgentConversationModel[]>([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [listVersion, setListVersion] = useState(0);

  const [conversationId, setConversationId] = useState<string | null>(() => searchParams.get("c"));
  const [chosenAgentId, setChosenAgentId] = useState<string | null>(() => searchParams.get("agent"));
  // Hội thoại cần tải từ server (mở từ URL hoặc bấm ở sidebar); hội thoại vừa tạo khi gửi thì không.
  const [threadToLoad, setThreadToLoad] = useState<string | null>(() => searchParams.get("c"));
  const [messages, setMessages] = useState<QaMessageModel[]>([]);
  const [threadLoading, setThreadLoading] = useState(() => Boolean(searchParams.get("c")));
  const [threadError, setThreadError] = useState<string | null>(null);

  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [conversationCopyState, setConversationCopyState] = useState<QaConversationCopyState | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [conversationAction, setConversationAction] = useState<{
    type: "rename" | "delete";
    conversation: AgentConversationModel;
  } | { type: "deleteMany"; conversations: AgentConversationModel[] } | null>(null);
  const [conversationTitle, setConversationTitle] = useState("");
  const [actionPending, setActionPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const controllerRef = useRef<AbortController | null>(null);
  const threadRef = useRef<HTMLDivElement>(null);

  useEffect(() => () => controllerRef.current?.abort(), []);

  useEffect(() => {
    const controller = new AbortController();
    Promise.all([agentListApi(controller.signal), conversationListApi(undefined, controller.signal)])
      .then(([nextAgents, nextConversations]) => {
        setAgents(nextAgents);
        setConversations(nextConversations);
        setListError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setListError(errorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) setListLoading(false);
      });
    return () => controller.abort();
  }, [listVersion]);

  useEffect(() => {
    if (!threadToLoad) return;
    const controller = new AbortController();
    conversationGetApi(threadToLoad, controller.signal)
      .then((detail) => {
        setMessages(detail.messages);
        setChosenAgentId(detail.conversation.agent_id);
        setThreadError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setThreadError(errorMessage(err));
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setThreadLoading(false);
          setThreadToLoad(null);
        }
      });
    return () => controller.abort();
  }, [threadToLoad]);

  // Chữ stream tới đâu cuộn khung hội thoại tới đó.
  useEffect(() => {
    const thread = threadRef.current;
    if (thread) thread.scrollTop = thread.scrollHeight;
  }, [messages]);

  const agentId = chosenAgentId ?? agents?.[0]?.id ?? null;
  const agent = agents?.find((item) => item.id === agentId) ?? null;

  // LLM cho các câu hỏi tiếp theo: mặc định là LLM của agent, đổi được ngay tại đây để so sánh
  // model trên cùng knowledge base + prompt. Lựa chọn gắn với agent — đổi agent là về mặc định.
  const { config } = useStudioConfig();
  const { options: llmOptions } = useLlmOptions(config);
  const [llmChoice, setLlmChoice] = useState<{ agentId: string; value: string; } | null>(null);
  const agentDefaultModel =
    agent?.model ||
    config?.providers.find((provider) => provider.name === agent?.provider)?.default_model ||
    "";
  const agentLlmValue = agent ? llmOptionValue(agent.provider, agentDefaultModel) : "";
  const selectedLlm =
    llmChoice && llmChoice.agentId === agentId ? llmChoice.value : agentLlmValue;
  const llmOverride =
    selectedLlm === agentLlmValue
      ? null
      : (llmOptions.find((option) => option.value === selectedLlm) ?? null);
  const chooseLlm = (value: string) => {
    if (agentId) setLlmChoice({ agentId, value });
  };
  const refreshList = () => setListVersion((v) => v + 1);

  const syncUrl = (nextConversation: string | null, nextAgent: string | null) => {
    const params = new URLSearchParams();
    if (nextConversation) params.set("c", nextConversation);
    else if (nextAgent) params.set("agent", nextAgent);
    const query = params.toString();
    router.replace(query ? `/qa?${query}` : "/qa", { scroll: false });
  };

  const patchMessage = (id: string, patch: (message: QaMessageModel) => QaMessageModel) => {
    setMessages((prev) => prev.map((message) => (message.id === id ? patch(message) : message)));
  };

  const replaceMessage = (id: string, next: AgentMessageModel) => {
    setMessages((prev) => prev.map((message) => (message.id === id ? next : message)));
  };

  const send = async (text: string = input) => {
    const content = text.trim();
    if (!content || sending || !agentId) return;

    const stamp = Date.now().toString(36);
    const questionId = `local-q-${stamp}`;
    const replyId = `local-a-${stamp}`;
    setMessages((prev) => [
      ...prev,
      localMessage(questionId, "user", content),
      localMessage(replyId, "assistant", "", true),
    ]);
    setInput("");
    setSending(true);
    setThreadError(null);

    const controller = new AbortController();
    controllerRef.current = controller;
    const onEvent = (event: AgentChatEventType) => {
      switch (event.event) {
        case "message":
          replaceMessage(questionId, event.data);
          break;
        case "context":
          patchMessage(replyId, (message) => ({
            ...message,
            meta: { ...event.data, llm_ms: null, temperature: null },
          }));
          break;
        case "delta":
          patchMessage(replyId, (message) => ({
            ...message,
            content: message.content + event.data.text,
          }));
          break;
        case "tool_start":
          patchMessage(replyId, (message) => ({ ...message, runningTool: event.data.tool }));
          break;
        case "tool_result":
          patchMessage(replyId, (message) => ({
            ...message,
            runningTool: undefined,
            meta: message.meta && {
              ...message.meta,
              tool_calls: [...(message.meta.tool_calls ?? []), event.data],
            },
          }));
          break;
        case "drive_result":
          patchMessage(replyId, (message) => ({
            ...message,
            runningTool: undefined,
            meta: message.meta && {
              ...message.meta,
              drive_reads: [...(message.meta.drive_reads ?? []), event.data],
            },
          }));
          break;
        case "error":
          patchMessage(replyId, (message) => ({
            ...message,
            status: "error",
            error: event.data.detail,
          }));
          break;
        case "done":
          replaceMessage(replyId, event.data.message);
          break;
      }
    };

    try {
      let id = conversationId;
      if (!id) {
        const created = await conversationCreateApi(agentId);
        id = created.id;
        setConversationId(id);
        syncUrl(id, null);
      }
      await conversationSendApi(
        id,
        content,
        onEvent,
        controller.signal,
        llmOverride && { provider: llmOverride.provider, model: llmOverride.model }
      );
    } catch (err) {
      const stopped = controller.signal.aborted;
      patchMessage(replyId, (message) => ({
        ...message,
        streaming: false,
        status: stopped ? "stopped" : "error",
        error: stopped ? null : errorMessage(err),
      }));
    } finally {
      // Kết thúc mà chưa nhận `done` (vd lỗi trước khi stream) — tắt con trỏ nhấp nháy.
      patchMessage(replyId, (message) => ({ ...message, streaming: false }));
      setSending(false);
      controllerRef.current = null;
      refreshList();
    }
  };

  const stop = () => controllerRef.current?.abort();

  const newChat = () => {
    controllerRef.current?.abort();
    setConversationId(null);
    setThreadToLoad(null);
    setThreadLoading(false);
    setMessages([]);
    setThreadError(null);
    setSidebarOpen(false);
    syncUrl(null, agentId);
  };

  const selectConversation = (conversation: AgentConversationModel) => {
    setSidebarOpen(false);
    if (conversation.id === conversationId) return;
    controllerRef.current?.abort();
    setConversationId(conversation.id);
    setChosenAgentId(conversation.agent_id);
    setMessages([]);
    setThreadLoading(true);
    setThreadToLoad(conversation.id);
    syncUrl(conversation.id, null);
  };

  const chooseAgent = (id: string) => {
    setChosenAgentId(id);
    syncUrl(null, id);
  };

  const renameConversation = (conversation: AgentConversationModel) => {
    setConversationAction({ type: "rename", conversation });
    setConversationTitle(conversation.title);
    setActionError(null);
  };

  const deleteConversation = (conversation: AgentConversationModel) => {
    setConversationAction({ type: "delete", conversation });
    setActionError(null);
  };

  const toggleSelecting = () => {
    if (actionPending) return;
    setSelecting((value) => !value);
    setSelectedIds(new Set());
  };

  const toggleSelected = (id: string) => {
    if (actionPending) return;
    setSelectedIds((previous) => {
      const next = new Set(previous);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (actionPending) return;
    setSelectedIds((previous) =>
      conversations.every((item) => previous.has(item.id))
        ? new Set()
        : new Set(conversations.map((item) => item.id)),
    );
  };

  const deleteSelected = () => {
    const selected = conversations.filter((item) => selectedIds.has(item.id));
    if (selected.length === 0 || actionPending) return;
    setConversationAction({ type: "deleteMany", conversations: selected });
    setActionError(null);
  };

  const closeConversationAction = () => {
    if (actionPending) return;
    setConversationAction(null);
    setActionError(null);
  };

  const submitConversationAction = async () => {
    if (!conversationAction || actionPending) return;
    if (conversationAction.type === "deleteMany") {
      setActionPending(true);
      setActionError(null);
      const deleted = new Set<string>();
      const failed: AgentConversationModel[] = [];
      const errors: string[] = [];
      for (const conversation of conversationAction.conversations) {
        try {
          await conversationDeleteApi(conversation.id);
          deleted.add(conversation.id);
        } catch (err) {
          failed.push(conversation);
          errors.push(`${conversation.title}: ${errorMessage(err)}`);
        }
      }
      setConversations((previous) => previous.filter((item) => !deleted.has(item.id)));
      setSelectedIds(new Set(failed.map((item) => item.id)));
      if (conversationId && deleted.has(conversationId)) newChat();
      if (failed.length > 0) {
        setConversationAction({ type: "deleteMany", conversations: failed });
        setActionError(`Deleted ${deleted.size} conversation(s). Could not delete ${failed.length}: ${errors.join("; ")}`);
      } else {
        setConversationAction(null);
        setSelecting(false);
      }
      setActionPending(false);
      return;
    }
    const { type, conversation } = conversationAction;
    const title = conversationTitle.trim();
    if (type === "rename") {
      if (!title) return;
      if (title === conversation.title) {
        closeConversationAction();
        return;
      }
    }
    setActionPending(true);
    setActionError(null);
    try {
      if (type === "rename") {
        await conversationRenameApi(conversation.id, title);
      } else {
        await conversationDeleteApi(conversation.id);
        if (conversation.id === conversationId) newChat();
      }
      setConversationAction(null);
      refreshList();
    } catch (err) {
      setActionError(errorMessage(err));
    } finally {
      setActionPending(false);
    }
  };

  const copyConversationJson = async (conversation: AgentConversationModel) => {
    if (conversationCopyState?.status === "copying") return;
    setConversationCopyState({ id: conversation.id, status: "copying" });
    try {
      // Lấy toàn bộ bản đã lưu, kể cả prompt, retrieval, tool calls và lỗi trong meta.
      const detail = await conversationGetApi(conversation.id);
      await navigator.clipboard.writeText(JSON.stringify(detail, null, 2));
      setConversationCopyState({ id: conversation.id, status: "copied" });
    } catch (err) {
      setConversationCopyState({
        id: conversation.id,
        status: "error",
        error: `Could not copy conversation JSON: ${errorMessage(err)}`,
      });
    }
  };

  const copyMessage = async (message: QaMessageModel) => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopiedId(message.id);
      setTimeout(() => setCopiedId((prev) => (prev === message.id ? null : prev)), 1500);
    } catch {
      // Clipboard bị chặn: người dùng vẫn bôi đen copy được.
    }
  };

  /** Enter gửi, Shift+Enter xuống dòng (bỏ qua khi đang gõ dấu bằng bộ gõ). */
  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      send();
    }
  };

  const activeConversation = conversations.find((c) => c.id === conversationId) ?? null;
  // Hội thoại của agent đã bị xoá thì không gửi tiếp được.
  const agentMissing = Boolean(conversationId && agents && !agent);
  const {
    settings: readingSettings,
    style: readingStyle,
    updateSettings: updateReadingSettings,
    resetSettings: resetReadingSettings,
  } = useQaSettings();

  return {
    readingSettings,
    readingStyle,
    updateReadingSettings,
    resetReadingSettings,
    llmOptions,
    selectedLlm,
    agentLlmValue,
    agentLlmLabel: agent ? `${agent.provider} · ${agentDefaultModel}` : "",
    chooseLlm,
    agents,
    agent,
    agentId,
    agentMissing,
    chooseAgent,
    groups: groupConversations(conversations),
    listLoading,
    listError,
    conversationId,
    activeConversation,
    messages,
    threadLoading,
    threadError,
    threadRef,
    input,
    setInput,
    sending,
    send,
    stop,
    newChat,
    selectConversation,
    renameConversation,
    deleteConversation,
    selecting,
    selectedIds,
    toggleSelecting,
    toggleSelected,
    toggleSelectAll,
    deleteSelected,
    conversationCopyState,
    copyConversationJson,
    conversationAction,
    conversationTitle,
    setConversationTitle,
    actionPending,
    actionError,
    closeConversationAction,
    submitConversationAction,
    copiedId,
    copyMessage,
    handleKeyDown,
    sidebarOpen,
    sidebarCollapsed,
    toggleSidebarCollapsed: () => setSidebarCollapsed((collapsed) => !collapsed),
    openSidebar: () => setSidebarOpen(true),
    closeSidebar: () => setSidebarOpen(false),
  };
};
