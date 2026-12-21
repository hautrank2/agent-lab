import type {
  AgentConversationModel,
  AgentMessageModel,
  AgentProfileModel,
  AgentDriveReadModel,
  AgentToolCallModel,
} from "~/types";

/** Tin nhắn trên màn hình: bản đã lưu, hoặc bản tạm đang stream. */
export type QaMessageModel = AgentMessageModel & {
  streaming?: boolean;
  /** Agent đang chờ một tool (truy vấn data source, đọc Drive) chạy xong. */
  runningTool?: string;
};

export type DriveReadListProps = {
  reads: AgentDriveReadModel[];
  open: boolean;
};

export type ToolCallListProps = {
  calls: AgentToolCallModel[];
  /** Đang stream: mở sẵn để thấy truy vấn ngay khi chạy. */
  open: boolean;
};

export type QaConversationGroupModel = {
  label: string;
  items: AgentConversationModel[];
};

export type QaConversationCopyState =
  | { id: string; status: "copying" | "copied"; }
  | { id: string; status: "error"; error: string; };

export type ConversationSidebarProps = {
  agents: AgentProfileModel[] | null;
  groups: QaConversationGroupModel[];
  activeId: string | null;
  open: boolean;
  collapsed: boolean;
  loading: boolean;
  copyState: QaConversationCopyState | null;
  selecting: boolean;
  selectedIds: Set<string>;
  actionPending: boolean;
  onToggleSelecting: () => void;
  onToggleSelected: (id: string) => void;
  onToggleSelectAll: () => void;
  onDeleteSelected: () => void;
  onClose: () => void;
  onToggleCollapsed: () => void;
  onNewChat: () => void;
  onSelect: (conversation: AgentConversationModel) => void;
  onRename: (conversation: AgentConversationModel) => void;
  onDelete: (conversation: AgentConversationModel) => void;
  onCopyJson: (conversation: AgentConversationModel) => void;
};

export type ConversationActionsProps = Pick<
  ConversationSidebarProps,
  "copyState" | "onRename" | "onDelete" | "onCopyJson"
> & {
  conversation: AgentConversationModel;
};

export type MessageItemProps = {
  message: QaMessageModel;
  agent: AgentProfileModel | null;
  copied: boolean;
  onCopy: () => void;
};

export type ComposerProps = {
  value: string;
  onChange: (value: string) => void;
  onKeyDown: (e: React.KeyboardEvent<HTMLTextAreaElement>) => void;
  onSend: () => void;
  onStop: () => void;
  sending: boolean;
  disabled: boolean;
  placeholder: string;
  modelSelect?: React.ReactNode;
};
