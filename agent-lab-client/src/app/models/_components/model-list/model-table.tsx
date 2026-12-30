import { Badge } from "~/components/ui/badge";
import { cardVariants } from "~/components/ui/card";
import { cn } from "~/lib/utils";

import { emptyText } from "./empty-text";
import type { ModelTableProps } from "./type";

/** Mỗi model một dòng; provider chưa có model vẫn giữ một dòng để thấy trạng thái. */
export const ModelTable = ({ providers }: ModelTableProps) => (
  <div className={cn(cardVariants(), "studio-llm-model-table overflow-x-auto")}>
    <table className="w-full min-w-[56rem] text-left text-sm">
      <caption className="sr-only">Models by provider</caption>
      <thead className="bg-muted/50 text-xs text-muted-foreground">
        <tr className="border-b border-border/60">
          <th scope="col" className="px-4 py-3 font-medium">Model</th>
          <th scope="col" className="px-4 py-3 font-medium">Provider</th>
          <th scope="col" className="px-4 py-3 font-medium">Status</th>
          <th scope="col" className="px-4 py-3 font-medium">Endpoint</th>
          <th scope="col" className="px-4 py-3 font-medium">API key</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/50">
        {providers.flatMap((provider) => {
          const rows = provider.models.length > 0 ? provider.models : [null];
          return rows.map((model) => (
            <tr
              key={`${provider.name}:${model ?? ""}`}
              data-provider={provider.name}
              className="studio-llm-model-row hover:bg-muted/30"
            >
              <td className="max-w-md px-4 py-3">
                {model ? (
                  <span className="flex items-center gap-2">
                    <code className="min-w-0 font-mono break-all">{model}</code>
                    {model === provider.default_model && (
                      <Badge variant="outline" className="shrink-0">
                        Default
                      </Badge>
                    )}
                  </span>
                ) : (
                  <span className="break-words text-muted-foreground">
                    {emptyText(provider)}
                  </span>
                )}
              </td>
              <td
                className="px-4 py-3 font-medium whitespace-nowrap"
                title={provider.note}
              >
                {provider.label}
              </td>
              <td className="px-4 py-3 whitespace-nowrap">
                <Badge variant={provider.ready ? "default" : "secondary"}>
                  {provider.status}
                </Badge>
              </td>
              <td className="max-w-72 px-4 py-3 font-mono text-xs break-all text-muted-foreground">
                {provider.base_url || "—"}
              </td>
              <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-muted-foreground">
                {provider.env_key ?? "—"}
              </td>
            </tr>
          ));
        })}
      </tbody>
    </table>
  </div>
);
