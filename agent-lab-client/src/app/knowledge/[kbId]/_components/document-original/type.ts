import type { AgentDocumentModel } from "~/types";

export type DocumentOriginalProps = {
  doc: AgentDocumentModel;
};

export type UseDocumentOriginalProps = DocumentOriginalProps;

export type PreviewTableProps = {
  /** Hàng đầu là tiêu đề cột. */
  rows: string[][];
};
