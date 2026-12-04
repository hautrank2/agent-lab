"use client";

import { Binary, CircleAlert, Plus, Sparkles, X } from "lucide-react";
import { PanelTitle } from "~/components/layouts/panel-title";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Card, CardContent, cardVariants } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { MAX_TEXTS, useEmbeddingLab } from "./hook";
import type { EmbeddingLabProps, VectorHeatmapProps } from "./type";

/**
 * Mỗi ô là một chiều của vector: màu primary = dương, chart-4 = âm,
 * càng đậm thì |giá trị| càng lớn (so với chiều lớn nhất của chính vector đó).
 */
const VectorHeatmap = ({ vector }: VectorHeatmapProps) => {
  const maxAbs = Math.max(...vector.map(Math.abs), 1e-9);
  const columns = vector.length >= 1024 ? 64 : 48;
  return (
    <div
      className="studio-vector-heatmap grid gap-px overflow-hidden rounded-md bg-border/40 p-px"
      style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}
      role="img"
      aria-label={`Heatmap of the ${vector.length} vector dimensions`}
    >
      {vector.map((value, i) => (
        <span
          key={i}
          title={`dim ${i}: ${value}`}
          className={cn("aspect-square", value >= 0 ? "bg-primary" : "bg-chart-4")}
          style={{ opacity: 0.08 + 0.92 * (Math.abs(value) / maxAbs) }}
        />
      ))}
    </div>
  );
};

export const EmbeddingLab = (props: EmbeddingLabProps) => {
  const { config, embeddingModel } = props;
  const {
    texts,
    updateText,
    addText,
    removeText,
    kind,
    setKind,
    canRun,
    loading,
    result,
    error,
    run,
    pairs,
    low,
    high,
  } = useEmbeddingLab(props);

  const spec = config?.embeddings.find((e) => e.name === embeddingModel);

  return (
    <Card className="studio-embedding-lab">
      <CardContent className="grid gap-5">
        <PanelTitle
          icon={Binary}
          title="Embedding Lab"
          desc="Type a few sentences to see how the model tokenizes them, what the vectors look like and how close they are."
        />

        <div className="studio-embedding-inputs grid gap-2">
          {texts.map((text, i) => (
            <div key={i} className="flex items-center gap-2">
              <Badge variant="outline" className="w-8 justify-center font-mono">
                #{i + 1}
              </Badge>
              <Input
                value={text}
                onChange={(e) => updateText(i, e.target.value)}
                placeholder="Type a sentence…"
                aria-label={`Sentence ${i + 1}`}
              />
              <Button
                variant="ghost"
                size="icon"
                className="shrink-0"
                aria-label={`Remove sentence ${i + 1}`}
                disabled={texts.length <= 1}
                onClick={() => removeText(i)}
              >
                <X />
              </Button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={addText}
              disabled={texts.length >= MAX_TEXTS}
            >
              <Plus />
              Add sentence ({texts.length}/{MAX_TEXTS})
            </Button>
            <div
              className="studio-embedding-kind inline-flex rounded-full bg-surface-container-high p-1 text-sm"
              role="radiogroup"
              aria-label="Embedding kind"
            >
              {(["query", "passage"] as const).map((value) => (
                <button
                  key={value}
                  type="button"
                  role="radio"
                  aria-checked={kind === value}
                  onClick={() => setKind(value)}
                  className={cn(
                    "rounded-full px-3 py-1 font-mono text-xs transition-colors",
                    kind === value ? "bg-primary-container text-on-primary-container" : "text-muted-foreground"
                  )}
                >
                  {value}
                </button>
              ))}
            </div>
            <Button onClick={run} disabled={loading || !canRun} className="ml-auto">
              {loading ? <Spinner /> : <Sparkles />}
              Embed with {embeddingModel}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            {spec && (
              <>
                <span className="font-mono">{spec.repo}</span> · {spec.dim} dims.{" "}
              </>
            )}
            {embeddingModel === "bge-base-en"
              ? `bge-base-en is asymmetric: queries get the instruction "Represent this sentence for searching relevant passages: " in front, passages do not. Switch query / passage to see the vector change.`
              : "minilm is symmetric: no prefix, so query and passage give the same vector."}
          </p>
        </div>

        {error && (
          <p className="flex gap-2 text-sm text-destructive">
            <CircleAlert className="mt-0.5 size-4 shrink-0" />
            {error}
          </p>
        )}

        {result && (
          <div className="studio-embedding-result grid gap-6">
            <section className="studio-similarity-matrix grid gap-3">
              <h3 className="font-semibold">Cosine similarity matrix</h3>
              <p className="text-sm text-muted-foreground">
                Vectors are normalized to length 1, so cosine(a, b) is just the dot product
                a·b = Σ aᵢbᵢ. Darker = closer in meaning (relative to the other pairs).
              </p>
              <div className="overflow-x-auto">
                <table className="border-separate border-spacing-1 text-center font-mono text-xs">
                  <thead>
                    <tr>
                      <th />
                      {result.vectors.map((_, j) => (
                        <th key={j} className="px-2 font-medium text-muted-foreground">
                          #{j + 1}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.similarity.map((row, i) => (
                      <tr key={i}>
                        <th className="px-2 font-medium text-muted-foreground">#{i + 1}</th>
                        {row.map((score, j) => {
                          const strength = high > low ? (score - low) / (high - low) : 1;
                          return (
                            <td
                              key={j}
                              className="relative h-10 min-w-16 overflow-hidden rounded-md border border-border/60"
                              title={`cos(#${i + 1}, #${j + 1}) = ${score}`}
                            >
                              {i !== j && (
                                <span
                                  aria-hidden
                                  className="absolute inset-0 bg-primary"
                                  style={{ opacity: 0.1 + 0.6 * strength }}
                                />
                              )}
                              <span
                                className={cn(
                                  "relative tabular-nums",
                                  i === j && "text-muted-foreground"
                                )}
                              >
                                {score.toFixed(3)}
                              </span>
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {pairs && (
                <ul className="grid gap-1 text-sm">
                  <li>
                    Closest: <b>#{pairs.closest.a + 1}</b> ↔ <b>#{pairs.closest.b + 1}</b>{" "}
                    <span className="font-mono">({pairs.closest.score.toFixed(4)})</span>
                  </li>
                  <li>
                    Farthest: <b>#{pairs.farthest.a + 1}</b> ↔ <b>#{pairs.farthest.b + 1}</b>{" "}
                    <span className="font-mono">({pairs.farthest.score.toFixed(4)})</span>
                  </li>
                  <li className="text-xs text-muted-foreground">
                    Note: absolute scores differ per model (bge-base-en tends to sit higher
                    than minilm). What Retrieval uses is the ranking.
                  </li>
                </ul>
              )}
            </section>

            <section className="studio-vectors grid gap-4">
              <h3 className="font-semibold">
                Vector ({result.dim} dims · {result.elapsed_ms} ms)
              </h3>
              {result.vectors.map((item, i) => (
                <article
                  key={i}
                  className={cn(cardVariants(), "studio-vector-card grid gap-3 p-4")}
                >
                  <p className="text-sm">
                    <b className="font-mono text-primary">#{i + 1}</b> {item.text}
                  </p>
                  <p className="font-mono text-xs text-muted-foreground">
                    actual input: “{item.input}” · ‖v‖ = {item.norm} · {item.n_tokens} token
                  </p>
                  <div className="studio-vector-tokens flex flex-wrap gap-1">
                    {item.tokens.map((token, t) => (
                      <span
                        key={t}
                        className="rounded border border-border/60 bg-muted px-1.5 py-0.5 font-mono text-[11px]"
                      >
                        {token}
                      </span>
                    ))}
                    {item.n_tokens > item.tokens.length && (
                      <span className="text-xs text-muted-foreground">
                        … +{item.n_tokens - item.tokens.length}
                      </span>
                    )}
                  </div>
                  <VectorHeatmap vector={item.vector} />
                  <p className="overflow-x-auto whitespace-nowrap font-mono text-[11px] text-muted-foreground">
                    [{item.vector.slice(0, 8).map((v) => v.toFixed(4)).join(", ")}, … ]
                  </p>
                </article>
              ))}
              <p className="text-xs text-muted-foreground">
                Both models use WordPiece: tokens starting with “##” continue the previous word.
                Rare words split into more pieces. Each model has a token limit (bge-base-en 512,
                minilm 256), so the tail of a chunk that is too long is dropped when embedding.
              </p>
            </section>
          </div>
        )}
      </CardContent>
    </Card>
  );
};
