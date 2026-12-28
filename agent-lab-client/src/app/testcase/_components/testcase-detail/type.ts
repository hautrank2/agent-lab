export type TestcaseDetailProps = {
  caseId: string;
};

export type UseTestcaseActionsProps = {
  caseId: string;
  listHref: string;
  /** Phần `?…` hiện tại, giữ khi chuyển sang bản mới của câu. */
  query: string;
  onChanged: () => void;
};
