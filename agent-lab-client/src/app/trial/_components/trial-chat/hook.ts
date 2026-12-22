import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent } from "react";

import { guestPlaygroundApi, trialSendApi } from "~/lib/agent-api";
import type { AgentGuestPlaygroundModel, AgentTrialTurnModel } from "~/types";

import type { TrialMessageModel } from "./type";

const defaultAssistantId = "studio";
/** Khớp giới hạn lịch sử của server (schemas/guest.py). */
const maxHistoryMessages = 6;
const maxHistoryChars = 3000;
/** Còn cách đáy ít hơn mức này thì tự cuộn theo câu trả lời. */
const stickyPx = 80;

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong";

/** Chỉ gửi lại các cặp hỏi / đáp đã hoàn tất. */
const historyOf = (messages: TrialMessageModel[]): AgentTrialTurnModel[] =>
  messages
    .flatMap((message, index) => {
      const question = messages[index - 1];
      return message.role === "assistant" &&
        message.status === "done" &&
        message.content.trim() &&
        question
        ? [question, message]
        : [];
    })
    .slice(-maxHistoryMessages)
    .map(({ role, content }) => ({
      role,
      content: content.slice(0, maxHistoryChars),
    }));

/** Hội thoại chỉ sống trong state của trang: tải lại là mất. */
export const useTrialChat = () => {
  const [playground, setPlayground] =
    useState<AgentGuestPlaygroundModel | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [assistantId, setAssistantId] = useState(defaultAssistantId);
  const [messages, setMessages] = useState<TrialMessageModel[]>([]);
  const [input, setInput] = useState("");
  const running = useRef<AbortController | null>(null);
  const nextId = useRef(1);
  const threadRef = useRef<HTMLDivElement>(null);
  const sticky = useRef(true);

  useEffect(() => {
    const controller = new AbortController();
    guestPlaygroundApi(controller.signal)
      .then((data) => {
        setPlayground(data);
        setLoadError(null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(err));
      });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => () => running.current?.abort(), []);

  useEffect(() => {
    const thread = threadRef.current;
    if (thread && sticky.current) thread.scrollTop = thread.scrollHeight;
  }, [messages]);

  const assistants = playground
    ? [...playground.samples].sort(
        (a, b) =>
          Number(b.id === defaultAssistantId) -
          Number(a.id === defaultAssistantId),
      )
    : [];
  const assistant =
    assistants.find((item) => item.id === assistantId) ?? assistants[0] ?? null;
  const maxQuestionChars = playground?.max_question_chars ?? 300;
  const last = messages[messages.length - 1];
  const sending = last?.status === "searching" || last?.status === "writing";
  const tooLong = input.trim().length > maxQuestionChars;

  const reset = () => {
    running.current?.abort();
    running.current = null;
    sticky.current = true;
    setMessages([]);
  };

  const send = async (text = input) => {
    const question = text.trim();
    if (!assistant || !question || question.length > maxQuestionChars) return;
    if (sending) return;

    const controller = new AbortController();
    running.current = controller;
    sticky.current = true;
    const answerId = nextId.current + 1;
    const blank = { error: null, context: null };
    const history = historyOf(messages);
    setMessages((prev) => [
      ...prev,
      {
        ...blank,
        id: answerId - 1,
        role: "user",
        content: question,
        status: "done",
      },
      {
        ...blank,
        id: answerId,
        role: "assistant",
        content: "",
        status: "searching",
      },
    ]);
    nextId.current += 2;
    setInput("");

    const update = (
      change: (message: TrialMessageModel) => Partial<TrialMessageModel>,
    ) => {
      if (controller.signal.aborted) return;
      setMessages((prev) =>
        prev.map((message) =>
          message.id === answerId ? { ...message, ...change(message) } : message,
        ),
      );
    };

    try {
      await trialSendApi(
        { assistant_id: assistant.id, question, history },
        (message) => {
          switch (message.event) {
            case "sources":
              update(() => ({ status: "writing", context: message.data }));
              break;
            case "delta":
              update((prev) => ({ content: prev.content + message.data.text }));
              break;
            case "error":
              update(() => ({ status: "error", error: message.data.detail }));
              break;
            case "done":
              update(() => ({ status: "done" }));
              break;
          }
        },
        controller.signal,
      );
    } catch (err) {
      update(() => ({ status: "error", error: errorText(err) }));
    }
  };

  return {
    loadError,
    retryLoad: () => {
      setLoadError(null);
      setLoadAttempt((value) => value + 1);
    },
    assistants,
    assistant,
    chooseAssistant: (id: string) => {
      if (id === assistant?.id) return;
      reset();
      setAssistantId(id);
    },
    messages,
    input,
    setInput,
    maxQuestionChars,
    tooLong,
    sending,
    send,
    stop: () => {
      running.current?.abort();
      setMessages((prev) =>
        prev.map((message) =>
          message.id === last?.id ? { ...message, status: "stopped" } : message,
        ),
      );
    },
    newChat: () => {
      reset();
      setInput("");
    },
    threadRef,
    trackScroll: () => {
      const thread = threadRef.current;
      if (!thread) return;
      sticky.current =
        thread.scrollHeight - thread.scrollTop - thread.clientHeight < stickyPx;
    },
    handleKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => {
      // Enter đang chốt chữ của bộ gõ (tiếng Việt, Nhật…) thì không gửi.
      if (event.key !== "Enter" || event.shiftKey) return;
      if (event.nativeEvent.isComposing) return;
      event.preventDefault();
      void send();
    },
  };
};
