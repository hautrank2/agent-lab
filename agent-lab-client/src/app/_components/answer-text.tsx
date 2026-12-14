import Markdown from "react-markdown";
import remarkGfm from "remark-gfm";

type AnswerTextProps = {
  text: string;
  /** Tiền tố id của các ChunkCard nguồn. */
  anchorPrefix: string;
  trailing?: React.ReactNode;
};

type MarkdownNode = {
  type: string;
  value?: string;
  url?: string;
  title?: string;
  children?: MarkdownNode[];
};

/** Đổi trích nguồn thành link trong AST, tránh sửa code và link Markdown có sẵn. */
function remarkCitations({ anchorPrefix }: { anchorPrefix: string }) {
  return (tree: MarkdownNode) => {
    const visit = (node: MarkdownNode) => {
      if (!node.children || ["link", "linkReference"].includes(node.type)) return;
      node.children = node.children.flatMap((child): MarkdownNode[] => {
        if (child.type !== "text" || !child.value) {
          visit(child);
          return [child];
        }
        return child.value.split(/(\[\d+(?:\s*,\s*\d+)*\])/g).flatMap((part): MarkdownNode[] => {
          if (!/^\[\d+(?:\s*,\s*\d+)*\]$/.test(part)) {
            return [{ type: "text", value: part }];
          }
          return part.slice(1, -1).split(",").map((number) => {
            const n = number.trim();
            return {
              type: "link",
              url: `#${anchorPrefix}-${n}`,
              title: `View source [${n}]`,
              children: [{ type: "text", value: n }],
            };
          });
        });
      });
    };
    visit(tree);
  };
}

/** Markdown của LLM, gồm bảng GFM và link tới chunk nguồn. Không render HTML thô. */
export const AnswerText = ({ text, anchorPrefix, trailing }: AnswerTextProps) => (
  <div className="studio-answer-text min-w-0 space-y-3">
    <Markdown
      remarkPlugins={[remarkGfm, [remarkCitations, { anchorPrefix }]]}
      components={{
        p: ({ children }) => <p className="whitespace-pre-wrap">{children}</p>,
        h1: ({ children }) => <h1 className="text-xl font-semibold">{children}</h1>,
        h2: ({ children }) => <h2 className="text-lg font-semibold">{children}</h2>,
        h3: ({ children }) => <h3 className="font-semibold">{children}</h3>,
        ul: ({ children }) => <ul className="list-disc space-y-1 pl-6">{children}</ul>,
        ol: ({ children, start }) => <ol start={start} className="list-decimal space-y-1 pl-6">{children}</ol>,
        blockquote: ({ children }) => <blockquote className="space-y-2 border-l-2 border-primary/40 pl-4 text-muted-foreground">{children}</blockquote>,
        a: ({ href, children, title }) => (
          <a
            href={href}
            title={title}
            className={href?.startsWith(`#${anchorPrefix}-`)
              ? "studio-citation mx-0.5 inline-grid min-w-5 place-items-center rounded-md bg-primary/15 px-1 align-baseline font-mono text-[11px] font-semibold text-primary no-underline transition-colors hover:bg-primary hover:text-primary-foreground"
              : "text-primary underline underline-offset-2"}
          >
            {children}
          </a>
        ),
        pre: ({ children }) => <pre className="max-w-full overflow-x-auto rounded-lg bg-muted p-3 text-sm">{children}</pre>,
        code: ({ children, className }) => <code className={`rounded bg-muted px-1 font-mono text-[0.9em] ${className ?? ""}`}>{children}</code>,
        table: ({ children }) => (
          <div role="region" aria-label="Answer table" tabIndex={0} className="max-w-full overflow-x-auto rounded-lg border border-border focus-visible:outline-2 focus-visible:outline-primary">
            <table className="w-full border-collapse text-left font-sans text-sm leading-6">{children}</table>
          </div>
        ),
        thead: ({ children }) => <thead className="bg-muted/70">{children}</thead>,
        tr: ({ children }) => <tr className="border-b border-border last:border-b-0 even:bg-muted/20">{children}</tr>,
        th: ({ children, style }) => <th scope="col" style={style} className="min-w-28 border-r border-border px-3 py-2 align-top font-semibold last:border-r-0">{children}</th>,
        td: ({ children, style }) => <td style={style} className="min-w-28 border-r border-border px-3 py-2 align-top last:border-r-0">{children}</td>,
      }}
    >
      {text}
    </Markdown>
    {trailing && <span className="inline-block">{trailing}</span>}
  </div>
);
