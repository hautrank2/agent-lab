import { cn } from "~/lib/utils";

type RangeFieldProps = {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  /** Cách hiện giá trị bên phải nhãn, mặc định là số nguyên gốc. */
  format?: (value: number) => string;
  hint?: string;
  disabled?: boolean;
  className?: string;
};

/** Thanh trượt có nhãn + giá trị hiện tại + gợi ý ngắn bên dưới. */
export const RangeField = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
  format = String,
  hint,
  disabled = false,
  className,
}: RangeFieldProps) => (
  <label className={cn("agent-range-field grid gap-1.5 text-sm", className)}>
    <span className="flex items-baseline justify-between gap-2">
      <span className="font-medium">{label}</span>
      <span className="font-mono text-xs tabular-nums text-primary">
        {format(value)}
      </span>
    </span>
    <input
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full cursor-pointer accent-primary disabled:cursor-not-allowed disabled:opacity-50"
    />
    {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
  </label>
);
