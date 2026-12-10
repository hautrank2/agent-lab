import { cn } from "~/lib/utils";
import type {
  ReaderPageType,
  ReaderSegmentType,
} from "./document-reader/type";

type ReaderPageProps = {
  page: ReaderPageType;
  /** Thứ tự của chunk trong tài liệu → xen kẽ 2 tông màu cho các vùng kề nhau. */
  toneOf: (index: number) => number;
  selected: number | null;
  hovered: number | null;
  onSelect: (chunks: number[]) => void;
  onHover: (index: number | null) => void;
};

const toneClassName = ["bg-sky-500/12", "bg-violet-500/12"];

const PARAGRAPH_BREAK = /\n{2,}/;

/**
 * Dòng trống giữa các đoạn ("\n\n") thành một khoảng nhỏ thay vì cả một dòng —
 * vừa gọn hơn, vừa không còn dòng trống bị tô màu như một vạch.
 */
const renderText = (text: string) =>
  text.split(PARAGRAPH_BREAK).map((part, i) => (
    <span key={i}>
      {i > 0 && <span aria-hidden className="block h-1.5" />}
      {part}
    </span>
  ));

const segmentClassName = (
  segment: ReaderSegmentType,
  toneOf: (index: number) => number,
  selected: number | null,
  hovered: number | null
) => {
  const [first] = segment.chunks;
  if (first === undefined) return "";
  const isSelected = selected !== null && segment.chunks.includes(selected);
  const isHovered = hovered !== null && segment.chunks.includes(hovered);
  const isOverlap = segment.chunks.length > 1;

  return cn(
    // py lấp kín chiều cao dòng → nền các dòng liền nhau, không còn khe trắng.
    "cursor-pointer py-[0.2em] transition-colors [box-decoration-break:clone]",
    isOverlap ? "bg-amber-500/25" : toneClassName[toneOf(first) % 2],
    isHovered &&
      "underline decoration-primary decoration-2 underline-offset-[3px]",
    isSelected && (isOverlap ? "bg-primary/40" : "bg-primary/25")
  );
};

/** Một trang của trình đọc: chữ đã tách, mỗi chunk là một vùng bấm được. */
export const ReaderPage = ({
  page,
  toneOf,
  selected,
  hovered,
  onSelect,
  onHover,
}: ReaderPageProps) => (
  <article
    data-reader-page={page.key}
    className="studio-reader-page mx-auto w-full max-w-4xl rounded-xl border border-border bg-card px-4 py-3 shadow-sm sm:px-6 sm:py-4"
  >
    {page.label && (
      <p className="mb-1.5 font-mono text-[10px] tracking-wide text-muted-foreground uppercase">
        {page.label}
      </p>
    )}
    <div className="text-sm leading-6 whitespace-pre-wrap text-foreground/90">
      {page.segments.map((segment) => {
        const [first] = segment.chunks;
        if (first === undefined) {
          return <span key={segment.start}>{renderText(segment.text)}</span>;
        }

        return (
          <span
            key={segment.start}
            data-chunk-start={segment.startsChunks[0]}
            role="button"
            // Mỗi chunk một điểm dừng Tab: ở đoạn mở đầu của nó.
            tabIndex={segment.startsChunks.length > 0 ? 0 : -1}
            aria-label={`Chunk ${segment.chunks.map((i) => `#${i}`).join(" and ")}`}
            aria-pressed={selected !== null && segment.chunks.includes(selected)}
            className={cn(
              segmentClassName(segment, toneOf, selected, hovered),
              "focus-visible:outline-2 focus-visible:outline-ring"
            )}
            onClick={() => onSelect(segment.chunks)}
            onMouseEnter={() => onHover(first)}
            onMouseLeave={() => onHover(null)}
            onKeyDown={(event) => {
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                onSelect(
                  segment.startsChunks.length > 0
                    ? segment.startsChunks
                    : segment.chunks
                );
              }
            }}
          >
            {segment.startsChunks.map((index) => (
              <sup
                key={index}
                className={cn(
                  "mr-0.5 rounded px-1 font-mono text-[9px] font-semibold no-underline",
                  selected === index
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                )}
              >
                #{index}
              </sup>
            ))}
            {renderText(segment.text)}
          </span>
        );
      })}
    </div>
  </article>
);
