import type { LucideIcon } from "lucide-react";

export type ConsoleShellProps = {
  children: React.ReactNode;
};

export type ConsoleNavItemModel = {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Chỉ active khi đúng path (trang Tổng quan), không phải mọi path con. */
  exact?: boolean;
  /** Các path khác cũng thuộc mục này (vd trang tài liệu `/document/:id` thuộc Knowledge base). */
  alsoMatch?: string[];
};

export type ConsoleNavLinkProps = {
  item: ConsoleNavItemModel;
  active: boolean;
  /** Sidebar đang thu nhỏ (chỉ có tác dụng từ lg). */
  collapsed: boolean;
};
