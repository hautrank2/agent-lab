"use client";

import {
  Check,
  CircleAlert,
  Database,
  Globe,
  HardDrive,
  KeyRound,
  PlugZap,
  TriangleAlert,
  Undo2,
} from "lucide-react";
import Link from "next/link";
import { AgentAvatar, agentColorsData, agentIconsData } from "~/app/_components/agent-avatar";
import { RangeField } from "~/app/_components/range-field";
import { LabelPicker } from "~/components/shared/label-picker";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { CUSTOM_LLM_VALUE, useAgentForm } from "./hook";
import type { AgentFormProps, AgentFormValues, FormSectionProps } from "./type";

const effortsData: { value: AgentFormValues["effort"]; label: string }[] = [
  { value: "default", label: "Default" },
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

const textareaClassName =
  "w-full resize-y rounded-md border border-input bg-background px-3 py-2 text-sm leading-6 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20";

const FormSection = ({ title, desc, children }: FormSectionProps) => (
  <section className={cn(cardVariants(), "studio-form-section grid gap-4 p-5")}>
    <div className="grid gap-0.5">
      <h2 className="studio-display text-lg font-semibold">{title}</h2>
      {desc && <p className="text-sm text-muted-foreground">{desc}</p>}
    </div>
    {children}
  </section>
);

export const AgentForm = (props: AgentFormProps) => {
  const { isEdit, config, knowledgeBases, dataSources, drives, labels, onCreateLabel } = props;
  const {
    form,
    values,
    submitError,
    savedAt,
    handleSubmit,
    toggleKb,
    toggleDataSource,
    toggleDrive,
    mixedModels,
    isSubmitting,
    isDirty,
    llmOptions,
    selectedLlm,
    chooseLlm,
    localModels,
    externalModels,
    checkingExternal,
    checkExternal,
    applyPreset,
    canUndoPreset,
    undoPreset,
  } = useAgentForm(props);
  const { register, formState, setValue } = form;
  const errors = formState.errors;
  const provider = config?.providers.find((p) => p.name === values.provider);
  const setNumber = (name: "temperature" | "top_k" | "min_score" | "history_turns") =>
    (next: number) => setValue(name, next, { shouldDirty: true });

  return (
    <form
      onSubmit={form.handleSubmit(handleSubmit)}
      noValidate
      className="studio-agent-form grid gap-5"
    >
      <FormSection title="Details" desc="Name and description are shown on the Q&A page.">
        <div className="flex items-start gap-4">
          <AgentAvatar name={values.name || "?"} color={values.color} icon={values.icon} size="lg" />
          <div className="grid flex-1 gap-4">
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Agent name</span>
              <Input placeholder="e.g. HR assistant" className="bg-background" {...register("name")} />
              {errors.name && <span className="text-xs text-destructive">{errors.name.message}</span>}
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Description</span>
              <Input
                placeholder="Answers questions about leave, equipment, processes…"
                className="bg-background"
                {...register("description")}
              />
            </label>
            <div className="studio-agent-labels grid gap-1.5 text-sm">
              <span className="font-medium">Labels</span>
              <LabelPicker
                placeholder="Add labels"
                options={labels}
                value={values.label_ids}
                onChange={(ids) =>
                  setValue("label_ids", ids, { shouldDirty: true, shouldValidate: true })
                }
                onCreate={onCreateLabel}
              />
              {errors.label_ids && (
                <span className="text-xs text-destructive">{errors.label_ids.message}</span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Agent icon">
              <span className="font-medium">Icon</span>
              <button type="button" aria-label="Use initial" aria-pressed={!values.icon}
                onClick={() => setValue("icon", "", { shouldDirty: true })}
                className={cn("grid size-9 place-items-center rounded-md border", !values.icon && "border-primary bg-primary/10")}>
                {values.name.trim().charAt(0).toUpperCase() || "A"}
              </button>
              {Object.entries(agentIconsData).map(([name, Icon]) => (
                <button key={name} type="button" aria-label={`Icon ${name}`} title={name}
                  aria-pressed={values.icon === name}
                  onClick={() => setValue("icon", name, { shouldDirty: true })}
                  className={cn("grid size-9 place-items-center rounded-md border hover:bg-accent", values.icon === name && "border-primary bg-primary/10")}>
                  <Icon className="size-4" />
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="font-medium">Color</span>
              {Object.entries(agentColorsData).map(([name, className]) => (
                <button
                  key={name}
                  type="button"
                  aria-label={`Color ${name}`}
                  aria-pressed={values.color === name}
                  onClick={() => setValue("color", name, { shouldDirty: true })}
                  className={cn(
                    "size-6 rounded-full ring-offset-2 ring-offset-card transition",
                    className,
                    values.color === name ? "ring-2 ring-foreground" : "opacity-70 hover:opacity-100"
                  )}
                />
              ))}
            </div>
          </div>
        </div>
      </FormSection>

      <FormSection
        title="Language model"
        desc="The Generation step: the LLM reads the retrieved chunks and writes the answer."
      >
        <div className="studio-agent-llm grid gap-1.5 text-sm">
          <span className="font-medium">LLM</span>
          <Select value={selectedLlm} onValueChange={chooseLlm}>
            <SelectTrigger aria-label="LLM" className="w-full bg-background font-mono text-xs">
              <SelectValue placeholder="Pick an LLM" />
            </SelectTrigger>
            <SelectContent>
              {llmOptions.map((option) => (
                <SelectItem key={option.value} value={option.value} className="font-mono text-xs">
                  {option.label}
                  {option.hint && <span className="text-muted-foreground">· {option.hint}</span>}
                </SelectItem>
              ))}
              <SelectItem value={CUSTOM_LLM_VALUE}>
                <Globe />
                External LLM (URL)…
              </SelectItem>
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">
            {values.provider === "custom"
              ? provider?.note
              : localModels === null
                ? "Looking for local models…"
                : localModels.error
                  ? `No local LLM found (${localModels.error}). Set AGENT_URL in agent-lab-server/.env, or use an external LLM.`
                  : "Only usable LLMs are listed: cloud providers with a key and models installed on the local LLM server."}
          </span>
        </div>

        {values.provider === "custom" && (
          <div className="studio-agent-external-llm grid gap-4 rounded-lg border border-border bg-background/40 p-4 sm:grid-cols-2">
            <label className="grid gap-1.5 text-sm sm:col-span-2">
              <span className="font-medium">Server URL</span>
              <div className="flex gap-2">
                <Input
                  placeholder="http://192.168.1.20:11434"
                  className="bg-background font-mono text-xs"
                  spellCheck={false}
                  inputMode="url"
                  {...register("base_url")}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={checkExternal}
                  disabled={checkingExternal || !values.base_url}
                >
                  {checkingExternal ? <Spinner /> : <PlugZap />}
                  Check
                </Button>
              </div>
              {errors.base_url ? (
                <span className="text-xs text-destructive">{errors.base_url.message}</span>
              ) : externalModels?.error ? (
                <span className="text-xs text-destructive">{externalModels.error}</span>
              ) : externalModels ? (
                <span className="text-xs text-emerald-600">
                  Connected · {externalModels.models.length} model(s) at{" "}
                  <code className="font-mono">{externalModels.base_url}</code>
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">
                  Any OpenAI-compatible server. A bare host gets <code className="font-mono">/v1</code>{" "}
                  added; a URL with a path is used as is.
                </span>
              )}
            </label>
            <label className="grid gap-1.5 text-sm sm:col-span-2">
              <span className="font-medium">Model</span>
              <Input
                list="studio-external-models"
                placeholder="e.g. qwen3:4b"
                className="bg-background font-mono text-xs"
                spellCheck={false}
                {...register("model")}
              />
              <datalist id="studio-external-models">
                {externalModels?.models.map((model) => <option key={model} value={model} />)}
              </datalist>
              {errors.model && <span className="text-xs text-destructive">{errors.model.message}</span>}
            </label>
          </div>
        )}

        {provider && provider.env_key && !provider.configured && (
          <p className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-5">
            <KeyRound className="mt-0.5 size-4 shrink-0 text-amber-600" />
            The server has no <code className="font-mono">{provider.env_key}</code>. Add it to{" "}
            <code className="font-mono">agent-lab-server/.env</code> and restart, otherwise the agent will fail
            when answering.
          </p>
        )}
        <RangeField
          label="temperature"
          value={values.temperature}
          min={0}
          max={1.5}
          step={0.1}
          format={(v) => v.toFixed(1)}
          onChange={setNumber("temperature")}
          hint={
            values.provider === "anthropic"
              ? "Not used by Claude: current Claude models reject sampling settings."
              : "Low = sticks to the documents. 0–0.3 suits RAG."
          }
        />
        <div className="studio-agent-effort grid gap-1.5 text-sm">
          <span className="font-medium">Effort</span>
          <Select
            value={values.effort}
            onValueChange={(value) =>
              setValue("effort", value as AgentFormValues["effort"], { shouldDirty: true })
            }
          >
            <SelectTrigger aria-label="Effort" className="w-full bg-background sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {effortsData.map((effort) => (
                <SelectItem key={effort.value} value={effort.value}>
                  {effort.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <span className="text-xs text-muted-foreground">
            How long the model thinks before it answers. Higher is slower and uses more tokens.
            Keep Default for models that cannot reason, because they may reject this setting.
          </span>
        </div>
      </FormSection>

      <FormSection
        title="System prompt"
        desc="Base instructions for the LLM. Every template forces answers from <context> only, with [n] citations, then adds the rules of a department. Edit it to see the behaviour change."
      >
        {config && config.prompt_presets.length > 0 && (
          <div className="studio-prompt-presets flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Templates</span>
            {config.prompt_presets.map((preset) => {
              const active = values.system_prompt === preset.prompt;
              return (
                <button
                  key={preset.id}
                  type="button"
                  data-preset-id={preset.id}
                  aria-pressed={active}
                  onClick={() => applyPreset(preset)}
                  className={cn(
                    "rounded-full border px-3 py-1 text-xs font-medium transition-colors",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground/80 hover:border-primary/50 hover:text-foreground"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
            {canUndoPreset && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={undoPreset}
                className="h-7 text-xs"
              >
                <Undo2 />
                Undo
              </Button>
            )}
          </div>
        )}
        <textarea
          rows={10}
          className={cn(textareaClassName, "font-mono text-xs")}
          spellCheck={false}
          {...register("system_prompt")}
        />
        {errors.system_prompt && (
          <span className="text-xs text-destructive">{errors.system_prompt.message}</span>
        )}
        <p className="text-xs leading-5 text-muted-foreground">
          For each question the server sends: this system prompt → up to {values.history_turns} previous
          Q&A pairs → the question with a <code className="font-mono">&lt;context&gt;</code> block holding chunks
          numbered [1], [2]… (if the agent has knowledge bases).
        </p>
      </FormSection>

      <FormSection
        title="Knowledge base & Retrieval"
        desc="The agent only reads the selected knowledge bases. Select none for a plain LLM chat (to compare with / without RAG)."
      >
        {knowledgeBases.length === 0 ? (
          <p className="text-sm text-muted-foreground">No knowledge bases yet.</p>
        ) : (
          <ul className="grid gap-2 sm:grid-cols-2">
            {knowledgeBases.map((kb) => {
              const checked = values.knowledge_base_ids.includes(kb.id);
              return (
                <li key={kb.id}>
                  <label
                    className={cn(
                      "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors",
                      checked ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleKb(kb.id)}
                      className="mt-0.5 size-4 accent-primary"
                    />
                    <span className="grid min-w-0 gap-0.5">
                      <span className="truncate font-medium">{kb.name}</span>
                      <span className="text-xs text-muted-foreground">
                        {kb.n_ready} documents · {kb.n_chunks} chunks ·{" "}
                        <span className="font-mono">{kb.embedding_model}</span>
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {mixedModels && (
          <p className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-5">
            <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
            These knowledge bases use different embedding models: the question is embedded once per
            model and results are merged by cosine score. The two models score on different scales,
            so the merged ranking is only indicative.
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <RangeField
            label="top_k"
            value={values.top_k}
            min={1}
            max={20}
            step={1}
            onChange={setNumber("top_k")}
            hint="Number of chunks put into the prompt."
          />
          <RangeField
            label="min_score"
            value={values.min_score}
            min={0}
            max={0.95}
            step={0.05}
            format={(v) => v.toFixed(2)}
            onChange={setNumber("min_score")}
            hint="Typical relevant scores with gemini-embedding-001: ~0.65–0.8."
          />
          <RangeField
            label="History (Q&A pairs)"
            value={values.history_turns}
            min={0}
            max={10}
            step={1}
            onChange={setNumber("history_turns")}
            hint="Helps with follow-up questions."
          />
        </div>
      </FormSection>

      {config?.data_sources_enabled && (
        <FormSection
          title="Data sources"
          desc="Databases the agent may query (read-only) for counts, lists and rankings. The LLM writes the query itself, so pick a model that is good at tool calling (Claude, or a large open model)."
        >
          {dataSources.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No data sources yet.{" "}
              <Link href="/data-sources/new" className="text-primary hover:underline">
                Add one
              </Link>
              .
            </p>
          ) : (
            <ul className="studio-agent-data-sources grid gap-2 sm:grid-cols-2">
              {dataSources.map((source) => {
                const checked = values.data_source_ids.includes(source.id);
                return (
                  <li key={source.id} data-source-id={source.id}>
                    <label
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors",
                        checked ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDataSource(source.id)}
                        className="mt-0.5 size-4 accent-primary"
                      />
                      <span className="grid min-w-0 gap-0.5">
                        <span className="flex items-center gap-1.5 truncate font-medium">
                          <Database className="size-3.5 shrink-0 text-muted-foreground" />
                          {source.name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          <span className="font-mono">{source.type}</span> ·{" "}
                          {source.all_tables
                            ? `all ${source.table_schemas.length} tables`
                            : source.tables.map((table) => table.name).join(", ")}
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          {values.data_source_ids.length > 0 && values.provider === "ollama" && (
            <p className="flex gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 p-3 text-xs leading-5">
              <TriangleAlert className="mt-0.5 size-4 shrink-0 text-amber-600" />
              Small local models handle simple counts, but often write the query as text instead of running it
              when a question needs joins or grouping.
            </p>
          )}
        </FormSection>
      )}

      {config?.drives_enabled && (
        <FormSection
          title="Drives"
          desc="OneDrive or Google Drive accounts the agent may read (read-only) from saved links or links typed in the chat. Needs an LLM that supports tool calling."
        >
          {drives.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No drives yet.{" "}
              <Link href="/drives/new" className="text-primary hover:underline">
                Add one
              </Link>
              .
            </p>
          ) : (
            <ul className="studio-agent-drives grid gap-2 sm:grid-cols-2">
              {drives.map((drive) => {
                const checked = values.drive_ids.includes(drive.id);
                return (
                  <li key={drive.id} data-drive-id={drive.id}>
                    <label
                      className={cn(
                        "flex cursor-pointer items-start gap-3 rounded-xl border p-3 text-sm transition-colors",
                        checked ? "border-primary bg-primary/5" : "border-border hover:border-primary/40"
                      )}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDrive(drive.id)}
                        className="mt-0.5 size-4 accent-primary"
                      />
                      <span className="grid min-w-0 gap-0.5">
                        <span className="flex items-center gap-1.5 truncate font-medium">
                          <HardDrive className="size-3.5 shrink-0 text-muted-foreground" />
                          {drive.name}
                        </span>
                        <span className="truncate text-xs text-muted-foreground">
                          {drive.connected ? `Signed in ${drive.owner}` : "Not signed in"} ·{" "}
                          {drive.links.length} saved links
                        </span>
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
        </FormSection>
      )}

      <FormSection title="Suggested questions" desc="Shown on the Q&A welcome screen. One per line, up to 6.">
        <textarea
          rows={4}
          className={textareaClassName}
          placeholder={"How many days of paid leave do employees get?\nWhat should I do if I lose my laptop?"}
          {...register("suggestions_text")}
        />
      </FormSection>

      <div className="studio-form-actions sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-border bg-background/95 py-4 backdrop-blur">
        <Button type="submit" disabled={isSubmitting || (isEdit && !isDirty)}>
          {isSubmitting && <Spinner />}
          {isEdit ? "Save changes" : "Create agent"}
        </Button>
        {savedAt && !isDirty && (
          <span className="flex items-center gap-1 text-sm text-emerald-600">
            <Check className="size-4" /> Saved
          </span>
        )}
        {submitError && (
          <span className="flex items-center gap-1.5 text-sm text-destructive">
            <CircleAlert className="size-4" />
            {submitError}
          </span>
        )}
      </div>
    </form>
  );
};
