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
  /** Các trang con: chỉ có chữ, nằm dưới mục này; ẩn khi sidebar thu nhỏ. */
  subItems?: Pick<ConsoleNavItemModel, "href" | "label" | "alsoMatch">[];
};

export type ConsoleNavLinkProps = {
  item: ConsoleNavItemModel;
  active: boolean;
  /** Sidebar đang thu nhỏ (chỉ có tác dụng từ lg). */
  collapsed: boolean;
};
