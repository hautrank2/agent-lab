"use client";

import { Binary, Scissors } from "lucide-react";
import { PageHeading } from "~/app/_components/page-heading";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/tabs";
import { ChunkingLab } from "../chunking-lab";
import { EmbeddingLab } from "../embedding-lab";
import { useLabWorkspace } from "./hook";

// forceMount + ẩn tab không active: chuyển tab không mất kết quả đã chạy.
const tabContentClassName = "mt-4 data-[state=inactive]:hidden";

/** Lab: thử từng bước của RAG mà không lưu gì vào database. */
export const LabWorkspace = () => {
  const { config, model, setModel, tab, setTab } = useLabWorkspace();

  return (
    <>
      <PageHeading
        title="Lab"
        description="Try chunking and embedding live. Nothing is saved to the database. Use it to pick chunk_size, overlap and a model before creating a knowledge base."
      >
        <label className="flex items-center gap-2 text-sm">
          <span className="text-muted-foreground">Embedding model</span>
          <Select
            value={model}
            onValueChange={setModel}
          >
            <SelectTrigger className="w-52 bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {(config?.embeddings ?? []).map((item) => (
                <SelectItem key={item.name} value={item.name}>
                  {item.name} · {item.dim}d
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </label>
      </PageHeading>

      <Tabs value={tab} onValueChange={setTab} className="studio-lab-tabs min-w-0">
        <TabsList>
          <TabsTrigger value="embedding" className="gap-1.5">
            <Binary className="size-4" />
            Embedding
          </TabsTrigger>
          <TabsTrigger value="chunking" className="gap-1.5">
            <Scissors className="size-4" />
            Chunking
          </TabsTrigger>
        </TabsList>
        <TabsContent value="embedding" forceMount className={tabContentClassName}>
          <EmbeddingLab config={config} embeddingModel={model} />
        </TabsContent>
        <TabsContent value="chunking" forceMount className={tabContentClassName}>
          <ChunkingLab config={config} />
        </TabsContent>
      </Tabs>
    </>
  );
};
