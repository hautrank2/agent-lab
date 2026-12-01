import { cn } from "~/lib/utils";

/** Màu avatar agent — lưu tên màu trong DB, map sang class ở đây. */
export const agentColorsData = {
  sky: "bg-sky-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  slate: "bg-slate-500",
} as const;

export type AgentColorType = keyof typeof agentColorsData;

const isAgentColor = (value: string): value is AgentColorType => value in agentColorsData;

type AgentAvatarProps = {
  name: string;
  color: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** Ô tròn màu với chữ cái đầu tên agent. */
export const AgentAvatar = ({ name, color, size = "md", className }: AgentAvatarProps) => (
  <span
    aria-hidden
    className={cn(
      "studio-agent-avatar grid shrink-0 place-items-center rounded-full font-semibold text-white",
      isAgentColor(color) ? agentColorsData[color] : agentColorsData.sky,
      size === "sm" && "size-6 text-[11px]",
      size === "md" && "size-9 text-sm",
      size === "lg" && "size-12 text-lg",
      className
    )}
  >
    {name.trim().charAt(0).toUpperCase() || "?"}
  </span>
);
