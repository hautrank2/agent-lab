"use client";

import { Download, ExternalLink } from "lucide-react";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "~/components/ui/tabs";
import { cn } from "~/lib/utils";
import { useDocumentOriginal } from "./hook";
import type { DocumentOriginalProps, PreviewTableProps } from "./type";

const headingClassName: Record<number, string> = {
  1: "text-xl font-semibold",
  2: "text-lg font-semibold",
  3: "text-base font-semibold",
};

/** Bảng của DOCX / sheet XLSX; cuộn ngang khi nhiều cột. */
const PreviewTable = ({ rows }: PreviewTableProps) => {
  const [head, ...body] = rows;

  return (
    <div className="studio-preview-table overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-xs">
        {head && head.length > 0 && (
          <thead className="bg-muted text-left">
            <tr>
              {head.map((cell, i) => (
                <th
                  key={i}
                  className="border-b border-border px-2 py-1.5 font-semibold whitespace-nowrap"
                >
                  {cell}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {body.map((row, r) => (
            <tr key={r} className="border-b border-border last:border-b-0">
              {row.map((cell, c) => (
                <td key={c} className="px-2 py-1 align-top">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
};

/** File gốc: PDF nhúng thẳng, DOCX / XLSX / TXT / MD dựng lại từ bản xem trước. */
export const DocumentOriginal = (props: DocumentOriginalProps) => {
  const { doc } = props;
  const { isPdf, preview, error, pdfUrl, fileError, openFile } =
    useDocumentOriginal(props);

  return (
    <div className="studio-document-original grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-muted-foreground">
          {isPdf
            ? "The original PDF, as uploaded."
            : "A readable preview of the original file. Layout and styling are simplified; download it for the exact file."}
        </p>
        <div className="flex gap-1">
          <Button variant="ghost" size="sm" onClick={() => openFile(false)}>
            <ExternalLink />
            Open in new tab
          </Button>
          <Button variant="outline" size="sm" onClick={() => openFile(true)}>
            <Download />
            Download
          </Button>
        </div>
      </div>

      {fileError && (
        <p role="alert" className="text-sm text-destructive">
          {fileError}
        </p>
      )}

      {isPdf && error && <p className="text-sm text-destructive">{error}</p>}
      {isPdf && !pdfUrl && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading the original file…
        </p>
      )}
      {pdfUrl && (
        <iframe
          src={pdfUrl}
          title={doc.filename}
          className="studio-original-pdf h-[65vh] w-full rounded-xl border border-border bg-background"
        />
      )}

      {!isPdf && error && <p className="text-sm text-destructive">{error}</p>}
      {!isPdf && !preview && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading the original file…
        </p>
      )}

      {preview?.kind === "docx" && (
        <article className="studio-original-docx grid gap-3 rounded-xl border border-border bg-background px-5 py-4 text-sm leading-6">
          {preview.blocks.map((block, i) => {
            if (block.type === "heading") {
              return (
                <h3
                  key={i}
                  className={cn(
                    "pt-2",
                    headingClassName[block.level ?? 3] ?? "font-semibold"
                  )}
                >
                  {block.text}
                </h3>
              );
            }
            if (block.type === "list_item") {
              return (
                <p key={i} className="flex gap-2 pl-2">
                  <span className="text-muted-foreground">•</span>
                  {block.text}
                </p>
              );
            }
            if (block.type === "table") {
              return <PreviewTable key={i} rows={block.rows} />;
            }
            return <p key={i}>{block.text}</p>;
          })}
        </article>
      )}

      {preview?.kind === "xlsx" && preview.sheets.length > 0 && (
        <Tabs
          defaultValue="0"
          className="studio-original-xlsx grid grid-cols-[minmax(0,1fr)] gap-2"
        >
          <TabsList className="max-w-full justify-self-start justify-start overflow-x-auto">
            {preview.sheets.map((sheet, i) => (
              <TabsTrigger key={sheet.name} value={String(i)}>
                {sheet.name}
              </TabsTrigger>
            ))}
          </TabsList>
          {preview.sheets.map((sheet, i) => (
            <TabsContent
              key={sheet.name}
              value={String(i)}
              className="grid gap-2"
            >
              <p className="font-mono text-[11px] text-muted-foreground">
                {sheet.n_rows} rows
                {sheet.truncated && ` · showing the first ${sheet.rows.length}`}
              </p>
              <PreviewTable rows={sheet.rows} />
            </TabsContent>
          ))}
        </Tabs>
      )}

      {preview?.kind === "text" && (
        <pre className="studio-original-text max-h-[65vh] overflow-auto rounded-xl border border-border bg-background px-4 py-3 font-mono text-xs leading-5 whitespace-pre-wrap">
          {preview.text}
        </pre>
      )}

      {preview?.truncated && (
        <p className="text-xs text-muted-foreground">
          The preview is cut short. Download the file to see all of it.
        </p>
      )}
    </div>
  );
};
