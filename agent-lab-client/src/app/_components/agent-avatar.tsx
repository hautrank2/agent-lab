import { Bot, Brain, Sparkles, BookOpen, Code, Headphones, Briefcase, GraduationCap, Heart, Shield, Database, Rocket } from "lucide-react";
import { cn } from "~/lib/utils";

/** Màu avatar agent — lưu tên màu trong DB, map sang class ở đây. */
export const agentColorsData = {
  sky: "bg-sky-500",
  violet: "bg-violet-500",
  emerald: "bg-emerald-500",
  amber: "bg-amber-500",
  rose: "bg-rose-500",
  slate: "bg-slate-500",
  blue: "bg-blue-500",
  cyan: "bg-cyan-600",
  teal: "bg-teal-600",
  lime: "bg-lime-600",
  orange: "bg-orange-500",
  pink: "bg-pink-500",
  indigo: "bg-indigo-500",
  fuchsia: "bg-fuchsia-600",
} as const;

export const agentIconsData = {
  bot: Bot, brain: Brain, sparkles: Sparkles, book: BookOpen, code: Code,
  headphones: Headphones, briefcase: Briefcase, graduation: GraduationCap,
  heart: Heart, shield: Shield, database: Database, rocket: Rocket,
} as const;

export type AgentColorType = keyof typeof agentColorsData;

const isAgentColor = (value: string): value is AgentColorType => value in agentColorsData;

type AgentAvatarProps = {
  name: string;
  color: string;
  icon?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
};

/** Ô tròn màu với chữ cái đầu tên agent. */
export const AgentAvatar = ({ name, color, icon = "", size = "md", className }: AgentAvatarProps) => {
  const Icon = Object.hasOwn(agentIconsData, icon) ? agentIconsData[icon as keyof typeof agentIconsData] : null;
  return (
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
    {Icon ? (
      <Icon
        className={cn(
          "text-white",
          size === "sm" ? "size-3.5" : size === "lg" ? "size-6" : "size-4.5",
        )}
      />
    ) : name.trim().charAt(0).toUpperCase() || "?"}
  </span>
);
}
