export type KbSyncHookProps = {
  kbId: string;
  /** Kho đã có webhook (secret không đọc lại được, chỉ biết đã bật). */
  enabled: boolean;
};

export type UseKbSyncHookProps = KbSyncHookProps;
