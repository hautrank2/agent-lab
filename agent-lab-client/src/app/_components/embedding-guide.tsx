import { BookOpenText, Check, ChevronDown, Cloud, HardDrive, X } from "lucide-react";
import { cardVariants } from "~/components/ui/card";
import {
  embeddingAltGroupsData,
  embeddingGuideData,
  embeddingTipsData,
} from "~/data/embedding-models";
import { cn } from "~/lib/utils";

type EmbeddingGuideProps = React.ComponentProps<"section">;

/** Giới thiệu model embedding cloud đang được hỗ trợ và các lựa chọn khác. */
export const EmbeddingGuide = ({ className, ...props }: EmbeddingGuideProps) => {
  const models = Object.values(embeddingGuideData).filter(
    (model) => model.name === "gemini-embedding-001"
  );

  return (
    <section
      className={cn(
        cardVariants(),
        "studio-embedding-guide grid gap-4 p-5",
        className
      )}
      {...props}
    >
      <div className="grid gap-1">
        <h2 className="flex items-center gap-2 font-semibold">
          <BookOpenText className="size-4 text-primary" />
          What is an embedding model?
        </h2>
        <p className="text-sm leading-6 text-muted-foreground">
          An embedding model turns a piece of text into a vector of numbers.
          Texts with similar meaning get nearby vectors, so documents are found
          by comparing the cosine between the question vector and each chunk
          vector. The model sets the quality of Retrieval; the LLM only reads
          what Retrieval finds.
        </p>
      </div>

      <div className="studio-embedding-guide-models grid gap-3 lg:grid-cols-2">
        {models.map((model) => (
          <article
            key={model.name}
            className={cn(
              cardVariants({ variant: "outline" }),
              "studio-embedding-model-card grid content-start gap-3 p-4"
            )}
          >
            <header className="grid gap-0.5">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium">{model.name}</span>
                <span className="font-mono text-xs text-muted-foreground">
                  {model.repo}
                </span>
              </span>
              <span className="text-sm text-muted-foreground">
                {model.tagline}
              </span>
            </header>

            <dl className="grid grid-cols-3 gap-2 text-xs">
              {[
                ["Dimensions", model.dim],
                ["Max tokens", model.maxTokens],
                ["Size", model.size],
              ].map(([label, value]) => (
                <div key={label} className="grid gap-0.5 rounded-md bg-muted px-2 py-1.5">
                  <dt className="text-muted-foreground">{label}</dt>
                  <dd className="font-medium">{value}</dd>
                </div>
              ))}
            </dl>

            <ul className="grid gap-1 text-sm">
              {model.strengths.map((item) => (
                <li key={item} className="flex gap-2">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary" />
                  {item}
                </li>
              ))}
              {model.weaknesses.map((item) => (
                <li key={item} className="flex gap-2 text-muted-foreground">
                  <X className="mt-0.5 size-4 shrink-0" />
                  {item}
                </li>
              ))}
            </ul>

            <p className="rounded-md bg-primary/8 px-3 py-2 text-xs leading-5">
              <b className="font-medium text-primary">Use when: </b>
              {model.useWhen}
            </p>
          </article>
        ))}
      </div>

      <details className="studio-embedding-guide-alternatives group rounded-lg border border-border">
        <summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-sm font-medium">
          What other embedding models are there?
          <ChevronDown className="ml-auto size-4 transition-transform group-open:rotate-180" />
        </summary>

        <div className="grid gap-4 border-t border-border px-4 py-4">
          {embeddingAltGroupsData.map((group) => (
            <div key={group.title} className="grid gap-2">
              <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                {group.title}
              </h3>
              <ul className="grid gap-2 sm:grid-cols-2">
                {group.items.map((item) => (
                  <li
                    key={item.name}
                    className="grid gap-0.5 rounded-md bg-muted px-3 py-2 text-sm"
                  >
                    <span className="flex items-center gap-2">
                      {item.kind === "api" ? (
                        <Cloud className="size-3.5 shrink-0 text-primary" />
                      ) : (
                        <HardDrive className="size-3.5 shrink-0 text-primary" />
                      )}
                      <span className="font-medium">{item.name}</span>
                      <span className="ml-auto shrink-0 font-mono text-xs text-muted-foreground">
                        {item.dim}d
                      </span>
                    </span>
                    <span className="text-xs leading-5 text-muted-foreground">
                      {item.note}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}

          <div className="grid gap-2">
            <h3 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Choosing a model for a real project
            </h3>
            <ul className="grid list-disc gap-1 pl-5 text-sm leading-6">
              {embeddingTipsData.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          </div>
        </div>
      </details>
    </section>
  );
};
