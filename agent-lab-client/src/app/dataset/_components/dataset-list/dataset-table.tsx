import { ExternalLink } from "lucide-react";
import Link from "next/link";

import { kindLabel, sourceHref } from "~/app/scoring/_components/format";

import type { DatasetTableProps } from "./type";

/** Các bộ đề, bấm một dòng để mở testcase của bộ đó ở `/dataset/:id`. */
export const DatasetTable = ({ datasets }: DatasetTableProps) => (
  <div className="studio-dataset-table relative min-h-0 max-h-[70dvh] overflow-auto lg:max-h-none">
    <table className="w-full min-w-[44rem] text-left text-sm">
      <caption className="sr-only">Datasets</caption>
      <thead className="sticky top-0 z-10 bg-muted text-xs [&_th]:shadow-[inset_0_-1px_0_var(--border)] text-muted-foreground">
        <tr>
          <th scope="col" className="px-4 py-3 font-medium">Dataset</th>
          <th scope="col" className="px-3 py-3 font-medium">Graded by</th>
          <th scope="col" className="px-3 py-3 font-medium">Data</th>
          <th scope="col" className="px-3 py-3 text-right font-medium">Test cases</th>
          <th scope="col" className="px-4 py-3 text-right font-medium">Source</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border/50">
        {datasets.map((item) => (
          <tr key={item.id} className="studio-dataset-row relative align-top hover:bg-muted/30">
            <td className="px-4 py-3">
              {/* after:inset-0 phủ link lên cả dòng: bấm đâu cũng mở bộ đề. */}
              <Link
                href={`/dataset/${item.id}`}
                className="studio-dataset-link font-medium after:absolute after:inset-0 hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {item.name}
              </Link>
              <p className="studio-dataset-description max-w-xl text-xs leading-5 text-muted-foreground">
                {item.description}
              </p>
            </td>
            <td className="studio-dataset-kind px-3 py-3">{kindLabel[item.kind]}</td>
            <td className="studio-dataset-engine px-3 py-3">{item.engine}</td>
            <td className="studio-dataset-case-count px-3 py-3 text-right tabular-nums">
              {item.n_cases}
            </td>
            <td className="px-4 py-3 text-right">
              {item.source_type && item.source_id ? (
                <Link
                  href={sourceHref(item.source_type, item.source_id)}
                  aria-label={`Source of ${item.name}`}
                  className="studio-dataset-source relative z-1 text-primary hover:underline"
                >
                  Source
                </Link>
              ) : (
                <a
                  href={item.source_url}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`Source of ${item.name}`}
                  className="studio-dataset-source relative z-1 inline-flex items-center gap-1 text-primary hover:underline"
                >
                  Source <ExternalLink className="size-3.5" />
                </a>
              )}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
