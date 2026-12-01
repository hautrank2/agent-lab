export type KbSearchProps = {
  kbId: string;
  /** Kho chưa có chunk nào thì chưa tìm được. */
  disabled: boolean;
};

export type UseKbSearchProps = Pick<KbSearchProps, "kbId">;
