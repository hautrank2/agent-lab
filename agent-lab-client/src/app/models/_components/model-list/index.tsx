"use client";

import { RefreshCw } from "lucide-react";

import { PageHeading } from "~/app/_components/page-heading";
import { ErrorNotice } from "~/app/scoring/_components/error-notice";
import { ViewModeToggle } from "~/components/shared/view-mode-toggle";
import { Button } from "~/components/ui/button";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { useModelList } from "./hook";
import { ModelTable } from "./model-table";
import { ProviderCard } from "./provider-card";

export const ModelList = () => {
  const { providers, error, viewMode, setViewMode, refreshing, refresh } =
    useModelList();

  return (
    <>
      <PageHeading
        title="Models"
        description={
          <>
            LLMs your agents can use. Add API keys in{" "}
            <code className="font-mono">agent-lab-server/.env</code>, then restart
            the server.
          </>
        }
      >
        <ViewModeToggle value={viewMode} onChange={setViewMode} />
        <Button
          variant="outline"
          color="border"
          onClick={refresh}
          disabled={refreshing}
        >
          <RefreshCw className={cn(refreshing && "animate-spin")} />
          Refresh
        </Button>
      </PageHeading>

      {error && <ErrorNotice message={error} onRetry={refresh} />}
      {!providers && !error && <Spinner />}
      {providers && viewMode === "table" && (
        <ModelTable providers={providers} />
      )}
      {providers && viewMode === "grid" && (
        <div className="studio-llm-provider-list grid items-start gap-4 lg:grid-cols-2">
          {providers.map((provider) => (
            <ProviderCard key={provider.name} provider={provider} />
          ))}
        </div>
      )}
    </>
  );
};
