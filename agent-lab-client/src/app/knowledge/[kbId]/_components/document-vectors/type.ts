export type DocumentVectorsProps = {
  documentId: string;
  filename: string;
};

export type UseDocumentVectorsProps = DocumentVectorsProps;

/** Ô đang rê chuột trên heatmap. */
export type VectorCellType = {
  row: number;
  dim: number;
  value: number;
};
