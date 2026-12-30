import { Badge } from "~/components/ui/badge";
import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";

import { emptyText } from "./empty-text";
import type { ProviderCardProps } from "./type";

/** Một nhà cung cấp LLM: trạng thái, nơi cấu hình và các model chọn được. */
export const ProviderCard = ({ provider }: ProviderCardProps) => (
  <section
    data-provider={provider.name}
    aria-labelledby={`llm-provider-${provider.name}`}
    className={cn(
      cardVariants(),
      "studio-llm-provider grid min-w-0 content-start gap-4 p-5",
    )}
  >
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between gap-3">
        <h2 id={`llm-provider-${provider.name}`} className="font-semibold">
          {provider.label}
        </h2>
        <Badge
          variant={provider.ready ? "default" : "secondary"}
          className="studio-llm-provider-status shrink-0"
        >
          {provider.status}
        </Badge>
      </div>
      <p className="text-sm leading-6 text-muted-foreground">{provider.note}</p>
    </div>

    {provider.models.length > 0 ? (
      <ul
        aria-label={`${provider.label} models`}
        className="studio-llm-model-list divide-y divide-border/60 border-y border-border/60"
      >
        {provider.models.map((model) => (
          <li
            key={model}
            className="studio-llm-model flex items-center justify-between gap-3 py-2.5"
          >
            <code className="min-w-0 font-mono text-sm break-all">{model}</code>
            {model === provider.default_model && (
              <Badge variant="outline" className="shrink-0">
                Default
              </Badge>
            )}
          </li>
        ))}
      </ul>
    ) : (
      <p className="studio-llm-model-empty text-sm break-words text-muted-foreground">
        {emptyText(provider)}
      </p>
    )}

    {(provider.base_url || provider.env_key) && (
      <dl className="studio-llm-provider-config grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-xs">
        {provider.base_url && (
          <>
            <dt className="text-muted-foreground">Endpoint</dt>
            <dd className="font-mono break-all">{provider.base_url}</dd>
          </>
        )}
        {provider.env_key && (
          <>
            <dt className="text-muted-foreground">API key</dt>
            <dd className="font-mono break-all">{provider.env_key}</dd>
          </>
        )}
      </dl>
    )}
  </section>
);
