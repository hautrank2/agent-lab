"use client";

import { CircleAlert, Search } from "lucide-react";
import { ChunkCard } from "~/app/_components/chunk-card";
import { RangeField } from "~/app/_components/range-field";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { formatMs } from "~/lib/format";
import { cn } from "~/lib/utils";
import { useKbSearch } from "./hook";
import type { KbSearchProps } from "./type";

/** Thử bước Retrieval trên kho: không gọi LLM, chỉ xem chunk nào được chọn và điểm cosine. */
export const KbSearch = (props: KbSearchProps) => {
  const { disabled } = props;
  const { query, setQuery, topK, setTopK, minScore, setMinScore, loading, result, error, search } =
    useKbSearch(props);

  return (
    <section className={cn(cardVariants(), "studio-kb-search grid gap-4 p-5")}>
      <div className="grid gap-1">
        <h2 className="studio-display flex items-center gap-2 text-xl font-semibold">
          <Search className="size-5 text-primary" />
          Try Retrieval
        </h2>
        <p className="text-sm text-muted-foreground">
          This is exactly the context the agent hands to the LLM. No LLM call, so no API key needed.
        </p>
      </div>

      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          search();
        }}
      >
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={disabled ? "This knowledge base has no chunks yet" : "Ask a question, e.g. how many days of paid leave do I get?"}
          disabled={disabled}
          aria-label="Search question"
          className="bg-background"
        />
        <Button type="submit" disabled={disabled || loading || !query.trim()}>
          {loading ? <Spinner /> : <Search />}
          Search
        </Button>
      </form>
      <div className="grid gap-4 sm:grid-cols-2">
        <RangeField label="top_k" value={topK} min={1} max={20} step={1} onChange={setTopK} />
        <RangeField
          label="min_score"
          value={minScore}
          min={0}
          max={0.95}
          step={0.05}
          format={(v) => v.toFixed(2)}
          onChange={setMinScore}
        />
      </div>

      {error && (
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}

      {result && (
        <div className="grid gap-3">
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span>
              Mode <b className="font-mono text-foreground">{result.mode}</b>
            </span>
            <span>Model {result.models.join(", ")}</span>
            {result.mode === "local" && <span>So {result.n_chunks} chunk</span>}
            <span>Embed query {formatMs(result.embed_ms)}</span>
            <span>Search {formatMs(result.search_ms)}</span>
          </p>
          {result.hits.length === 0 ? (
            <p className="text-sm text-amber-600">No chunk reached min_score. Lower the threshold.</p>
          ) : (
            result.hits.map((hit) => (
              <ChunkCard key={hit.chunk_id} hit={hit} defaultOpen={hit.rank <= 2} />
            ))
          )}
        </div>
      )}
    </section>
  );
};
