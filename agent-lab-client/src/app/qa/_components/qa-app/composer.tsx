import { ArrowUp, Square } from "lucide-react";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";
import type { ComposerProps } from "./type";

/**
 * Chữ copy từ PDF / web / Word thường kèm dòng trống, khoảng trắng thừa: bỏ khoảng trắng đầu và
 * cuối mỗi dòng, gộp các dòng trống liên tiếp thành một lần xuống dòng, trim đầu cuối.
 */
const tidyPastedText = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(/^[ \t ]+|[ \t ]+$/gm, "")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

/** Ô nhập câu hỏi: tự giãn theo nội dung, Enter gửi, Shift+Enter xuống dòng. */
export const Composer = ({
  value,
  onChange,
  onKeyDown,
  onSend,
  onStop,
  sending,
  disabled,
  placeholder,
  modelSelect,
}: ComposerProps) => (
  <form
    data-variant="elevated"
    className={cn(
      cardVariants(),
      "studio-qa-composer min-w-0 w-full rounded-3xl p-3 shadow-elevation-2 focus-within:border-primary/60 focus-within:shadow-elevation-3"
    )}
    onSubmit={(e) => {
      e.preventDefault();
      onSend();
    }}
  >
    <textarea
      value={value}
      onChange={(e) => onChange(e.target.value)}
      onKeyDown={onKeyDown}
      onPaste={(e) => {
        const pasted = e.clipboardData.getData("text/plain");
        const tidy = tidyPastedText(pasted);
        if (tidy === pasted) return; // không có gì để dọn — để trình duyệt paste bình thường
        e.preventDefault();
        const textarea = e.currentTarget;
        const { selectionStart, selectionEnd } = textarea;
        onChange(value.slice(0, selectionStart) + tidy + value.slice(selectionEnd));
        // Ô nhập là controlled: đặt lại con trỏ ngay sau đoạn vừa dán khi React đã render.
        requestAnimationFrame(() => {
          const caret = selectionStart + tidy.length;
          textarea.setSelectionRange(caret, caret);
        });
      }}
      rows={1}
      disabled={disabled}
      placeholder={placeholder}
      aria-label="Question"
      aria-describedby="qa-composer-hint"
      className="studio-qa-input field-sizing-content max-h-48 min-h-10 w-full resize-none overflow-y-auto bg-transparent px-2 py-1.5 text-base leading-7 placeholder:text-muted-foreground/80 focus-visible:outline-none disabled:cursor-not-allowed sm:text-[15px]"
    />
    <div className="studio-qa-composer-toolbar flex min-w-0 items-center justify-between gap-3 border-t border-border/60 pt-2">
      <div className="studio-qa-composer-model flex min-w-0 flex-1 items-center gap-2">
        {modelSelect}
      </div>
      <span id="qa-composer-hint" className="hidden shrink-0 text-[10px] text-muted-foreground sm:block">
        Enter to send · Shift+Enter for a new line
      </span>
      {sending ? (
        <Button type="button" size="icon" variant="outline" className="size-9" onClick={onStop} aria-label="Stop">
          <Square className="size-3.5" />
        </Button>
      ) : (
        <Button
          type="submit"
          size="icon"
          className="size-9 shadow-elevation-1"
          disabled={disabled || !value.trim()}
          aria-label="Send"
        >
          <ArrowUp className="size-4" />
        </Button>
      )}
    </div>
  </form>
);
