import type {
  AgentChunkInfoModel,
  AgentGuestHitModel,
  AgentGuestRetrievalModel,
} from "~/types";

export type GuestRoundModel = {
  status: "searching" | "writing" | "done" | "error";
  retrieval: AgentGuestRetrievalModel | null;
  answer: string;
  error: string | null;
};

export type GuestScoreModel = {
  right: number;
  total: number;
};

export type GuestVerdictModel = {
  tone: "right" | "close" | "miss";
  title: string;
  detail: string;
};

export type PassageCardProps = {
  chunk: AgentChunkInfoModel;
  /** Kết quả xếp hạng; null khi chưa lật bài. */
  hit: AgentGuestHitModel | null;
  /** Điểm quy về 0..1 trong lượt này, để tô đậm nhạt. */
  heat: number;
  guessed: boolean;
  disabled: boolean;
  onGuess: () => void;
};
