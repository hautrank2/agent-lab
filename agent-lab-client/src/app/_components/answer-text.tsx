import { Fragment } from "react";

type AnswerTextProps = {
  text: string;
  /** Tiền tố id của các ChunkCard nguồn — `[n]` thành link tới `#${anchorPrefix}-${n}`. */
  anchorPrefix: string;
  /** Phần tử chèn ngay sau chữ cuối (vd con trỏ nhấp nháy khi đang stream). */
  trailing?: React.ReactNode;
};

// [1] hoặc [1, 2] → trích nguồn; **đậm**; `code`. Không kéo cả thư viện markdown cho 3 dạng này.
const tokenPattern = /(\[\d+(?:\s*,\s*\d+)*\]|\*\*[^*\n]+\*\*|`[^`\n]+`)/g;

const renderInline = (line: string, anchorPrefix: string) =>
  line.split(tokenPattern).map((part, i) => {
    if (/^\[\d/.test(part)) {
      const numbers = part.slice(1, -1).split(",").map((n) => n.trim());
      return (
        <Fragment key={i}>
          {numbers.map((n) => (
            <a
              key={n}
              href={`#${anchorPrefix}-${n}`}
              className="studio-citation mx-0.5 inline-grid min-w-5 place-items-center rounded-md bg-primary/15 px-1 align-baseline font-mono text-[11px] font-semibold text-primary no-underline transition-colors hover:bg-primary hover:text-primary-foreground"
              title={`View source [${n}]`}
            >
              {n}
            </a>
          ))}
        </Fragment>
      );
    }
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={i} className="rounded bg-muted px-1 font-mono text-[0.9em]">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });

/** Câu trả lời của LLM: giữ xuống dòng, biến [n] thành link nhảy tới chunk nguồn. Cỡ chữ theo cha. */
export const AnswerText = ({ text, anchorPrefix, trailing }: AnswerTextProps) => {
  const paragraphs = text.split(/\n{2,}/);
  return (
    <div className="studio-answer-text [&>p+p]:mt-3">
      {paragraphs.map((paragraph, i) => (
        <p key={i} className="whitespace-pre-wrap">
          {renderInline(paragraph, anchorPrefix)}
          {i === paragraphs.length - 1 && trailing}
        </p>
      ))}
    </div>
  );
};
