import { UsersRound } from "lucide-react";

import { cn } from "~/lib/utils";
import type { AgentOwnerScopeType } from "~/types";

type OwnerScopeFilterProps = {
  value: AgentOwnerScopeType;
  onChange: (value: AgentOwnerScopeType) => void;
  className?: string;
};

const scopesData: { value: AgentOwnerScopeType; label: string }[] = [
  { value: "mine", label: "Mine" },
  { value: "all", label: "All" },
];

/** Bộ lọc danh sách: của tôi (mặc định) / của mọi người. */
export const OwnerScopeFilter = ({
  value,
  onChange,
  className,
}: OwnerScopeFilterProps) => (
  <div
    role="radiogroup"
    aria-label="Show items"
    className={cn(
      "studio-owner-scope inline-flex w-fit rounded-full bg-surface-container-high p-0.5 text-sm",
      className,
    )}
  >
    {scopesData.map((scope) => (
      <button
        key={scope.value}
        type="button"
        role="radio"
        aria-checked={value === scope.value}
        onClick={() => onChange(scope.value)}
        className={cn(
          "rounded-full px-3.5 py-1 font-medium transition-colors focus-visible:outline-2 focus-visible:outline-primary",
          value === scope.value
            ? "bg-[var(--studio-card-surface)] text-foreground shadow-elevation-1"
            : "text-muted-foreground hover:text-foreground",
        )}
      >
        {scope.label}
      </button>
    ))}
  </div>
);

type SharedBadgeProps = {
  className?: string;
};

/** Đánh dấu mục của người khác: xem / dùng được, không sửa được. */
export const SharedBadge = ({ className }: SharedBadgeProps) => (
  <span
    title="Owned by another user — view only"
    className={cn(
      "studio-shared-badge inline-flex shrink-0 items-center gap-1 rounded-full bg-secondary px-2 py-0.5 text-[11px] font-medium text-secondary-foreground",
      className,
    )}
  >
    <UsersRound className="size-3" />
    Shared
  </span>
);

type ReadOnlyNoticeProps = {
  /** Tên loại dữ liệu, vd "knowledge base". */
  what: string;
};

/** Trang chi tiết của mục người khác sở hữu: xem được, không lưu / xoá được. */
export const ReadOnlyNotice = ({ what }: ReadOnlyNoticeProps) => (
  <p
    role="note"
    className="studio-read-only-notice flex items-center gap-2 rounded-xl bg-secondary px-4 py-3 text-sm text-secondary-foreground"
  >
    <UsersRound className="size-4 shrink-0" />
    This {what} belongs to another user. You can view it, but only its owner can
    change or delete it.
  </p>
);
