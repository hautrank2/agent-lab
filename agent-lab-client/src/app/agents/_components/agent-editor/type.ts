export type AgentEditorProps = {
  /** Không có = tạo agent mới. */
  agentId?: string;
};

export type UseAgentEditorProps = AgentEditorProps & {};

export type SnippetLanguageType = "curl" | "javascript" | "python";

export type IntegrationCardProps = {
  agentId: string;
  snippets: Record<SnippetLanguageType, string>;
  language: SnippetLanguageType;
  onLanguageChange: (language: SnippetLanguageType) => void;
  copied: boolean;
  onCopy: () => void;
};
