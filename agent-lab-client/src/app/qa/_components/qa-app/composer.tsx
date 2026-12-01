import { ArrowUp, Square } from "lucide-react";
import { Button } from "~/components/ui/button";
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
}: ComposerProps) => (
  <form
    className="studio-qa-composer rounded-2xl border border-border bg-card p-2 shadow-sm transition-shadow focus-within:border-primary/40 focus-within:shadow-md"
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
      className="field-sizing-content max-h-60 min-h-12 w-full resize-none bg-transparent px-3 py-2 text-[15px] leading-7 placeholder:text-muted-foreground focus-visible:outline-none disabled:cursor-not-allowed"
    />
    <div className="flex items-center justify-between gap-2 px-1">
      <span className="text-[11px] text-muted-foreground">Enter to send · Shift+Enter for a new line</span>
      {sending ? (
        <Button type="button" size="icon" variant="outline" className="size-8 rounded-lg" onClick={onStop} aria-label="Stop">
          <Square className="size-3.5" />
        </Button>
      ) : (
        <Button
          type="submit"
          size="icon"
          className="size-8 rounded-lg"
          disabled={disabled || !value.trim()}
          aria-label="Send"
        >
          <ArrowUp className="size-4" />
        </Button>
      )}
    </div>
  </form>
);
