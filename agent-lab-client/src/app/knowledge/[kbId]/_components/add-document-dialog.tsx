"use client";

import { CircleAlert, Globe, Link2, Search, Upload } from "lucide-react";

import { FileDropzone } from "~/components/shared/file-dropzone";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import type {
  AgentUploadSkipModel,
  AgentUrlDiscoverItemModel,
} from "~/types";

export type AddDocumentTab = "upload" | "url";

export type AddDocumentDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  tab: AddDocumentTab;
  onTabChange: (tab: AddDocumentTab) => void;
  exts: string[];
  limits: string;
  uploading: boolean;
  uploadSkipped: AgentUploadSkipModel[];
  onUpload: (files: File[]) => void;
  sourceUrl: string;
  onSourceUrlChange: (value: string) => void;
  addingUrl: boolean;
  onAddUrl: () => void;
  includeSubpaths: boolean;
  onIncludeSubpathsChange: (value: boolean) => void;
  maxPages: number;
  onMaxPagesChange: (value: number) => void;
  maxDepth: number;
  onMaxDepthChange: (value: number) => void;
  discovering: boolean;
  discoveredItems: AgentUrlDiscoverItemModel[] | null;
  discoverTruncated: boolean;
  selectedUrls: string[];
  onDiscoverUrls: () => void;
  onToggleUrl: (url: string) => void;
  onToggleAllUrls: () => void;
  onImportSelectedUrls: () => void;
  error: string | null;
};

/** Dialog thêm tài liệu vào knowledge base bằng upload file hoặc dán URL / quét subpath. */
export const AddDocumentDialog = ({
  open,
  onOpenChange,
  tab,
  onTabChange,
  exts,
  limits,
  uploading,
  uploadSkipped,
  onUpload,
  sourceUrl,
  onSourceUrlChange,
  addingUrl,
  onAddUrl,
  includeSubpaths,
  onIncludeSubpathsChange,
  maxPages,
  onMaxPagesChange,
  maxDepth,
  onMaxDepthChange,
  discovering,
  discoveredItems,
  discoverTruncated,
  selectedUrls,
  onDiscoverUrls,
  onToggleUrl,
  onToggleAllUrls,
  onImportSelectedUrls,
  error,
}: AddDocumentDialogProps) => {
  const busy = uploading || addingUrl || discovering;
  const selectableCount =
    discoveredItems?.filter((item) => !item.already_in_kb).length ?? 0;
  const allSelected =
    selectableCount > 0 && selectedUrls.length >= selectableCount;

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!busy) onOpenChange(next);
      }}
    >
      <DialogContent className="studio-add-document-dialog sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Add documents</DialogTitle>
          <DialogDescription>
            Upload files, add a single web page or file URL, or scan subpaths of
            a website.
          </DialogDescription>
        </DialogHeader>

        <Tabs
          value={tab}
          onValueChange={(value) => {
            if (value === "upload" || value === "url") onTabChange(value);
          }}
          className="grid gap-4"
        >
          <TabsList className="w-fit">
            <TabsTrigger value="upload" disabled={busy} className="gap-1.5">
              <Upload className="size-3.5" />
              Upload files
            </TabsTrigger>
            <TabsTrigger value="url" disabled={busy} className="gap-1.5">
              <Link2 className="size-3.5" />
              From URL
            </TabsTrigger>
          </TabsList>

          <TabsContent value="upload" className="mt-0 grid gap-3">
            <FileDropzone
              accept={exts.join(",")}
              multiple
              disabled={uploading}
              onFiles={onUpload}
              title={uploading ? "Uploading…" : "Drop documents here"}
              dropTitle="Drop to upload"
              hint={`${exts.join(", ")}${limits}`}
              className="border-border bg-muted/20 py-10"
            />
          </TabsContent>

          <TabsContent value="url" className="mt-0 grid gap-4">
            <form
              className="studio-kb-url-form grid gap-3"
              onSubmit={(event) => {
                event.preventDefault();
                if (includeSubpaths) {
                  onDiscoverUrls();
                } else {
                  onAddUrl();
                }
              }}
            >
              <div className="grid gap-1.5">
                <label htmlFor="kb-source-url" className="text-sm font-medium">
                  Website or document URL
                </label>
                <Input
                  id="kb-source-url"
                  type="url"
                  value={sourceUrl}
                  onChange={(event) => onSourceUrlChange(event.target.value)}
                  placeholder="https://docs.example.com/guide"
                  disabled={busy}
                  autoFocus
                />
                <p className="text-xs text-muted-foreground">
                  Supports web pages (HTML cleaned to Markdown) and direct file
                  links ({exts.join(", ")}).
                </p>
              </div>

              <div className="grid gap-3 rounded-xl border border-border/70 bg-muted/20 p-3">
                <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                  <input
                    type="checkbox"
                    checked={includeSubpaths}
                    disabled={busy}
                    onChange={(event) =>
                      onIncludeSubpathsChange(event.target.checked)
                    }
                    className="size-4 accent-primary"
                  />
                  <Globe className="size-4 text-muted-foreground" />
                  <span>Include subpaths (scan pages under this URL)</span>
                </label>

                {includeSubpaths && (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="grid gap-1 text-xs">
                      <span className="text-muted-foreground">
                        Max pages (1–50)
                      </span>
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        value={maxPages}
                        disabled={busy}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          if (!Number.isNaN(next)) {
                            onMaxPagesChange(Math.min(50, Math.max(1, next)));
                          }
                        }}
                      />
                    </label>
                    <label className="grid gap-1 text-xs">
                      <span className="text-muted-foreground">
                        Max depth (0–3)
                      </span>
                      <Input
                        type="number"
                        min={0}
                        max={3}
                        value={maxDepth}
                        disabled={busy}
                        onChange={(event) => {
                          const next = Number(event.target.value);
                          if (!Number.isNaN(next)) {
                            onMaxDepthChange(Math.min(3, Math.max(0, next)));
                          }
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              {!includeSubpaths ? (
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => onOpenChange(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    disabled={busy || !sourceUrl.trim()}
                  >
                    {addingUrl ? <Spinner /> : <Link2 />}
                    {addingUrl ? "Fetching…" : "Add from URL"}
                  </Button>
                </div>
              ) : (
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    disabled={busy}
                    onClick={() => onOpenChange(false)}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="submit"
                    variant={discoveredItems ? "outline" : "default"}
                    disabled={busy || !sourceUrl.trim()}
                  >
                    {discovering ? <Spinner /> : <Search />}
                    {discovering ? "Scanning…" : "Scan pages"}
                  </Button>
                </div>
              )}
            </form>

            {includeSubpaths && discoveredItems && (
              <div className="studio-url-discover-results grid gap-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-muted-foreground">
                    Found <b className="text-foreground">{discoveredItems.length}</b>{" "}
                    page{discoveredItems.length === 1 ? "" : "s"}
                    {discoverTruncated ? " (limit reached)" : ""} ·{" "}
                    <b className="text-foreground">{selectedUrls.length}</b>{" "}
                    selected
                  </span>
                  {selectableCount > 0 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={onToggleAllUrls}
                      className="font-medium text-primary underline-offset-2 hover:underline"
                    >
                      {allSelected ? "Deselect all" : "Select all"}
                    </button>
                  )}
                </div>

                <ul className="max-h-60 divide-y divide-border/50 overflow-y-auto rounded-xl border border-border bg-card">
                  {discoveredItems.map((item) => {
                    const checked = selectedUrls.includes(item.url);
                    return (
                      <li key={item.url} className="px-3 py-2">
                        <label
                          className={`flex items-start gap-2.5 text-xs ${
                            item.already_in_kb
                              ? "opacity-60"
                              : "cursor-pointer"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={busy || item.already_in_kb}
                            onChange={() => onToggleUrl(item.url)}
                            className="mt-0.5 size-3.5 shrink-0 accent-primary"
                          />
                          <span className="grid min-w-0 flex-1 gap-0.5">
                            {item.title && (
                              <span className="truncate font-medium text-foreground">
                                {item.title}
                              </span>
                            )}
                            <span
                              className="truncate font-mono text-[11px] text-muted-foreground"
                              title={item.url}
                            >
                              {item.url}
                            </span>
                          </span>
                          {item.already_in_kb && (
                            <Badge variant="secondary" className="shrink-0 text-[10px]">
                              Already in KB
                            </Badge>
                          )}
                        </label>
                      </li>
                    );
                  })}
                </ul>

                <div className="flex justify-end">
                  <Button
                    type="button"
                    disabled={busy || selectedUrls.length === 0}
                    onClick={onImportSelectedUrls}
                  >
                    {addingUrl ? <Spinner /> : <Link2 />}
                    {addingUrl
                      ? "Adding pages…"
                      : `Add ${selectedUrls.length} page${selectedUrls.length === 1 ? "" : "s"}`}
                  </Button>
                </div>
              </div>
            )}
          </TabsContent>
        </Tabs>

        {uploadSkipped.length > 0 && (
          <div className="grid max-h-32 gap-1 overflow-y-auto rounded-xl border border-destructive/30 bg-destructive/5 p-3">
            {uploadSkipped.map((skip) => (
              <p key={skip.filename} className="text-xs text-destructive">
                Skipped <b className="break-all">{skip.filename}</b>:{" "}
                {skip.reason}
              </p>
            ))}
          </div>
        )}

        {error && (
          <p className="flex gap-2 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
};
