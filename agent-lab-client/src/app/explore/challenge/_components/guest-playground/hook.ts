import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";

import {
  guestAskApi,
  guestChunksApi,
  guestPlaygroundApi,
} from "~/lib/agent-api";
import type { AgentChunkInfoModel, AgentGuestPlaygroundModel } from "~/types";

import type {
  GuestRoundModel,
  GuestScoreModel,
  GuestVerdictModel,
} from "./type";

export const customSampleId = "custom";
const chunkDelayMs = 250;

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : "Something went wrong";

const verdictOf = (
  guess: number | null,
  round: GuestRoundModel | null,
): GuestVerdictModel | null => {
  const hits = round?.retrieval?.hits;
  if (!hits || guess === null) return null;
  const guessed = hits.find((hit) => hit.chunk_index === guess);
  if (!guessed) return null;
  if (guessed.rank === 1) {
    return {
      tone: "right",
      title: "You and the AI agree!",
      detail: `Passage ${guess + 1} is also its best match.`,
    };
  }
  const best = `Its best match is passage ${hits[0].chunk_index + 1}.`;
  return guessed.used
    ? {
        tone: "close",
        title: "So close!",
        detail: `The AI ranked your passage #${guessed.rank} and read it too. ${best}`,
      }
    : {
        tone: "miss",
        title: "The AI looked elsewhere",
        detail: `It ranked your passage #${guessed.rank}. ${best}`,
      };
};

export const useGuestPlayground = () => {
  const [playground, setPlayground] =
    useState<AgentGuestPlaygroundModel | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [customText, setCustomText] = useState("");
  const [size, setSize] = useState(300);
  const [overlap, setOverlap] = useState(0);
  const [split, setSplit] = useState<{
    key: string;
    chunks: AgentChunkInfoModel[];
    error: string | null;
  } | null>(null);
  const [question, setQuestion] = useState("");
  const [guess, setGuess] = useState<number | null>(null);
  const [round, setRound] = useState<GuestRoundModel | null>(null);
  const [score, setScore] = useState<GuestScoreModel>({ right: 0, total: 0 });
  const running = useRef<AbortController | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    guestPlaygroundApi(controller.signal)
      .then((data) => {
        setPlayground(data);
        setLoadError(null);
        setSampleId((current) => current ?? data.samples[0]?.id ?? null);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(err));
      });
    return () => controller.abort();
  }, [loadAttempt]);

  useEffect(() => () => running.current?.abort(), []);

  const sample = playground?.samples.find((item) => item.id === sampleId);
  const text = sampleId === customSampleId ? customText : (sample?.text ?? "");
  const hasText = text.trim().length > 0;
  const splitKey = JSON.stringify([text, size, overlap]);

  useEffect(() => {
    if (!hasText) return;
    const controller = new AbortController();
    // Chờ người dùng ngừng gõ / kéo thanh trượt rồi mới chia lại.
    const timer = window.setTimeout(() => {
      guestChunksApi(
        { text, chunk_size: size, chunk_overlap: overlap },
        controller.signal,
      )
        .then((chunks) => setSplit({ key: splitKey, chunks, error: null }))
        .catch((err: unknown) => {
          if (controller.signal.aborted) return;
          setSplit({ key: splitKey, chunks: [], error: errorText(err) });
        });
    }, chunkDelayMs);
    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [hasText, text, size, overlap, splitKey]);

  const splitting = hasText && split?.key !== splitKey;
  const chunks = hasText ? (split?.chunks ?? []) : [];
  const busy = round?.status === "searching" || round?.status === "writing";
  const hits = round?.retrieval?.hits ?? [];

  /** Đổi tài liệu, cách chia hay câu hỏi thì kết quả cũ không còn đúng. */
  const resetRound = () => {
    running.current?.abort();
    running.current = null;
    setRound(null);
    setGuess(null);
  };

  return {
    playground,
    loadError,
    retryLoad: () => {
      setLoadError(null);
      setLoadAttempt((value) => value + 1);
    },
    sample,
    sampleId,
    selectSample: (id: string) => {
      if (id === sampleId) return;
      resetRound();
      setSampleId(id);
      setQuestion("");
    },
    customText,
    changeCustomText: (value: string) => {
      resetRound();
      setCustomText(value);
    },
    size,
    changeSize: (value: number) => {
      resetRound();
      setSize(value);
    },
    overlap,
    changeOverlap: (value: number) => {
      resetRound();
      setOverlap(value);
    },
    chunks,
    splitting,
    splitError: hasText && !splitting ? (split?.error ?? null) : null,
    question,
    changeQuestion: (value: string) => {
      // Giữ lựa chọn khi đang sửa câu hỏi; chỉ xoá khi đã lật bài.
      if (round) resetRound();
      setQuestion(value);
    },
    guess,
    toggleGuess: (index: number) => {
      setGuess((current) => (current === index ? null : index));
    },
    round,
    busy,
    hitOf: (index: number) =>
      hits.find((hit) => hit.chunk_index === index) ?? null,
    heatOf: (index: number) => {
      const hit = hits.find((item) => item.chunk_index === index);
      if (!hit) return 0;
      const top = hits[0].score;
      const bottom = hits[hits.length - 1].score;
      return top > bottom ? (hit.score - bottom) / (top - bottom) : 1;
    },
    verdict: verdictOf(guess, round),
    score,
    canAsk:
      !busy && !splitting && chunks.length > 0 && question.trim().length > 0,
    ask: async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      running.current?.abort();
      const controller = new AbortController();
      running.current = controller;
      // Hỏi lại cùng câu sau khi đã lật bài thì không tính điểm nữa.
      const scored = guess !== null && !round?.retrieval;
      const update = (change: (prev: GuestRoundModel) => GuestRoundModel) => {
        if (controller.signal.aborted) return;
        setRound((prev) => (prev ? change(prev) : prev));
      };

      setRound({
        status: "searching",
        retrieval: null,
        answer: "",
        error: null,
      });
      try {
        await guestAskApi(
          {
            text,
            chunk_size: size,
            chunk_overlap: overlap,
            question: question.trim(),
          },
          (message) => {
            if (controller.signal.aborted) return;
            switch (message.event) {
              case "retrieval":
                update((prev) => ({
                  ...prev,
                  status: "writing",
                  retrieval: message.data,
                }));
                if (scored) {
                  const right = message.data.hits[0]?.chunk_index === guess;
                  setScore((prev) => ({
                    right: prev.right + (right ? 1 : 0),
                    total: prev.total + 1,
                  }));
                }
                break;
              case "delta":
                update((prev) => ({
                  ...prev,
                  answer: prev.answer + message.data.text,
                }));
                break;
              case "error":
                update((prev) => ({
                  ...prev,
                  status: "error",
                  error: message.data.detail,
                }));
                break;
              case "done":
                update((prev) => ({ ...prev, status: "done" }));
                break;
            }
          },
          controller.signal,
        );
      } catch (err) {
        update((prev) => ({ ...prev, status: "error", error: errorText(err) }));
      }
    },
  };
};
