"use client";

import {
  Check,
  CircleAlert,
  Copy,
  Globe,
  Pencil,
  Plus,
  Power,
  Trash2,
} from "lucide-react";
import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import { useAgentEmbeds } from "./hook";
import type { AgentEmbedsProps, EmbedFormProps, EmbedRowProps } from "./type";

const textareaClassName =
  "resize-y rounded-md border border-input bg-transparent px-3 py-2 text-sm outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20";

/** Form tạo / sửa một khoá embed (nằm ngay trong card, không mở dialog). */
const EmbedForm = ({ draft, isNew, saving, onChange, onSubmit, onCancel }: EmbedFormProps) => (
  <form
    className="studio-embed-form grid gap-3 rounded-lg border border-border p-3"
    onSubmit={(event) => {
      event.preventDefault();
      onSubmit();
    }}
  >
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">Name</span>
      <Input
        value={draft.name}
        maxLength={80}
        onChange={(event) => onChange({ name: event.target.value })}
        placeholder="Portfolio"
      />
    </label>
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">Allowed websites</span>
      <textarea
        rows={3}
        value={draft.origins_text}
        onChange={(event) => onChange({ origins_text: event.target.value })}
        placeholder={"https://example.com\nhttp://localhost:3000"}
        spellCheck={false}
        className={cn(textareaClassName, "font-mono text-xs")}
      />
      <span className="text-xs text-muted-foreground">
        One origin per line, no path. Empty = the widget works nowhere.
      </span>
    </label>
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">Questions per minute per visitor IP</span>
      <Input
        type="number"
        min={1}
        max={120}
        value={draft.rate_limit_per_min}
        onChange={(event) => onChange({ rate_limit_per_min: Number(event.target.value) })}
      />
    </label>
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">Chat title</span>
      <Input
        value={draft.title}
        maxLength={80}
        onChange={(event) => onChange({ title: event.target.value })}
        placeholder="Empty = agent name"
      />
    </label>
    <label className="grid gap-1.5 text-sm">
      <span className="font-medium">Greeting</span>
      <textarea
        rows={2}
        value={draft.greeting}
        maxLength={500}
        onChange={(event) => onChange({ greeting: event.target.value })}
        placeholder="Hi! Ask me anything about…"
        className={textareaClassName}
      />
    </label>
    <div className="flex justify-end gap-2">
      <Button type="button" variant="ghost" size="sm" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" size="sm" disabled={saving}>
        {saving && <Spinner />}
        {isNew ? "Create key" : "Save"}
      </Button>
    </div>
  </form>
);

/** Một khoá: trạng thái, website được phép, thẻ script và các thao tác. */
const EmbedRow = ({
  embed,
  snippet,
  busy,
  copied,
  onCopy,
  onEdit,
  onToggle,
  onDelete,
}: EmbedRowProps) => (
  <li className="studio-embed-row grid gap-2 py-3 first:pt-0 last:pb-0" data-embed-id={embed.id}>
    <div className="flex items-center gap-2">
      <span className="min-w-0 flex-1 truncate font-medium">{embed.name}</span>
      <Badge variant={embed.enabled ? "default" : "outline"}>
        {embed.enabled ? "On" : "Off"}
      </Badge>
    </div>
    <p className="text-xs text-muted-foreground">
      {embed.allowed_origins.length > 0 ? embed.allowed_origins.join(", ") : "No website allowed yet"}
      {" · "}
      {embed.rate_limit_per_min}/min per IP · {embed.n_conversations} conversations
    </p>
    <pre className="overflow-x-auto rounded-lg bg-[var(--studio-code)] p-2 font-mono text-[11px] leading-5">
      {snippet}
    </pre>
    <div className="flex flex-wrap gap-1">
      <Button type="button" variant="ghost" size="sm" onClick={onCopy}>
        {copied ? <Check /> : <Copy />}
        {copied ? "Copied" : "Copy"}
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onEdit} disabled={busy}>
        <Pencil />
        Edit
      </Button>
      <Button type="button" variant="ghost" size="sm" onClick={onToggle} disabled={busy}>
        {busy ? <Spinner /> : <Power />}
        {embed.enabled ? "Turn off" : "Turn on"}
      </Button>
      <Button
        type="button"
        variant="ghost"
        size="sm"
        className="hover:text-destructive"
        onClick={onDelete}
        disabled={busy}
        aria-label={`Delete embed key ${embed.name}`}
      >
        <Trash2 />
      </Button>
    </div>
  </li>
);

/** Nhúng agent vào website khác: khoá công khai, website được phép, giới hạn, lời chào. */
export const AgentEmbeds = (props: AgentEmbedsProps) => {
  const {
    embeds,
    error,
    editingId,
    isCreating,
    draft,
    saving,
    busyId,
    copiedId,
    startCreate,
    startEdit,
    cancel,
    changeDraft,
    save,
    toggle,
    remove,
    copySnippet,
    snippetFor,
  } = useAgentEmbeds(props);

  const form = (isNew: boolean) => (
    <EmbedForm
      draft={draft}
      isNew={isNew}
      saving={saving}
      onChange={changeDraft}
      onSubmit={save}
      onCancel={cancel}
    />
  );

  return (
    <div className="studio-agent-embeds grid gap-3">
      <h2 className="studio-display flex items-center gap-2 text-lg font-semibold">
        <Globe className="size-4 text-primary" />
        Website embed
      </h2>
      <p className="text-sm text-muted-foreground">
        Add a chat bubble to another website with one script tag. Visitors chat without signing
        in; their conversations show up in your Q&A page. The agent does not use its data
        sources or drives for visitors.
      </p>

      {error && (
        <p className="flex gap-2 text-sm text-destructive">
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {error}
        </p>
      )}

      {embeds === null && !error && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading…
        </p>
      )}

      {embeds && embeds.length > 0 && (
        <ul className="studio-embed-list grid divide-y divide-border">
          {embeds.map((embed) =>
            editingId === embed.id ? (
              <li key={embed.id} className="py-3 first:pt-0 last:pb-0">
                {form(false)}
              </li>
            ) : (
              <EmbedRow
                key={embed.id}
                embed={embed}
                snippet={snippetFor(embed.key)}
                busy={busyId === embed.id}
                copied={copiedId === embed.id}
                onCopy={() => copySnippet(embed)}
                onEdit={() => startEdit(embed)}
                onToggle={() => toggle(embed)}
                onDelete={() => remove(embed)}
              />
            )
          )}
        </ul>
      )}

      {embeds && embeds.length === 0 && !isCreating && (
        <p className="text-sm text-muted-foreground">No embed key yet.</p>
      )}

      {isCreating ? (
        form(true)
      ) : (
        embeds && (
          <Button type="button" variant="outline" size="sm" className="justify-self-start" onClick={startCreate}>
            <Plus />
            New embed key
          </Button>
        )
      )}
    </div>
  );
};
