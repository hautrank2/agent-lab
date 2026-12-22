import { FileText } from "lucide-react";

import { AgentAvatar } from "~/app/_components/agent-avatar";
import { cn } from "~/lib/utils";

/** Đoạn và điểm thật của tài liệu mẫu coffee-robot với câu hỏi này (đã rút gọn). */
const passagesData = [
  {
    id: "burnt",
    text: "A bitter, smoky flavour means the water is too hot or the grind is too fine. Lower the temperature to 91 degrees…",
    score: 0.71,
    cited: true,
  },
  {
    id: "arm",
    text: "If the arm stops halfway, the safety sensor has seen a hand or a cup that is too tall…",
    score: 0.63,
    cited: false,
  },
];

const enterClassName =
  "animate-in fade-in slide-in-from-bottom-3 fill-mode-backwards duration-700 motion-reduce:animate-none";

/** Một lượt hỏi đáp minh hoạ: câu trả lời nối thẳng tới đoạn tài liệu làm bằng chứng. */
export const AnswerDemo = () => (
  <figure
    aria-label="Example: an answer linked to the passage it came from"
    className="explore-answer-demo grid gap-4 rounded-3xl border border-[var(--studio-card-border)] bg-[var(--studio-card-surface)] p-5 shadow-elevation-3 sm:p-6"
  >
    <p className="ml-auto w-fit rounded-2xl bg-[var(--studio-bubble)] px-4 py-2.5">
      Why does my drink taste burnt?
    </p>
    <div className={cn("flex gap-3 delay-200", enterClassName)}>
      <AgentAvatar
        name="Coffee robot manual"
        icon="bot"
        color="orange"
        size="sm"
        className="mt-1"
      />
      <p className="leading-7">
        The water is too hot or the grind is too fine. Set it to 91 degrees.
        <span className="ml-1.5 inline-grid min-w-6 place-items-center rounded-md bg-primary px-1.5 font-mono text-xs font-semibold text-primary-foreground">
          1
        </span>
      </p>
    </div>
    <figcaption
      className={cn(
        "flex items-center gap-2 border-t border-border/60 pt-4 text-xs text-muted-foreground delay-500",
        enterClassName,
      )}
    >
      <FileText className="size-3.5" />
      Found in Coffee robot manual
    </figcaption>
    <ol className={cn("grid gap-2 text-sm delay-500", enterClassName)}>
      {passagesData.map(({ id, text, score, cited }, index) => (
        <li
          key={id}
          className={cn(
            "flex gap-3 rounded-xl border px-3.5 py-3 leading-6",
            cited
              ? "border-primary bg-primary-container text-on-primary-container"
              : "border-border/60 text-muted-foreground",
          )}
        >
          <span className="font-mono text-xs leading-6">{index + 1}</span>
          <span className="min-w-0 flex-1">{text}</span>
          <span className="font-mono text-xs leading-6">{score}</span>
        </li>
      ))}
    </ol>
  </figure>
);
