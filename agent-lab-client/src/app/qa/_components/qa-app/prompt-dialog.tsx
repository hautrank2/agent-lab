import { ScrollText } from "lucide-react";
import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "~/components/ui/dialog";
import type { AgentMessageMetaModel } from "~/types";

/** Xem đúng các message đã gửi cho LLM ở lượt trả lời này. */
export const PromptDialog = ({ meta }: { meta: AgentMessageMetaModel }) => (
  <Dialog>
    <DialogTrigger asChild>
      <Button variant="ghost" size="sm" className="h-7 gap-1 px-2 text-xs text-muted-foreground">
        <ScrollText className="size-3.5" />
        Prompt
      </Button>
    </DialogTrigger>
    <DialogContent className="studio-prompt-dialog bg-card backdrop-blur-none sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle className="studio-serif text-xl">Prompt sent to {meta.model}</DialogTitle>
        <DialogDescription>
          {meta.prompt.length} messages: the system prompt, the conversation history, then the question with{" "}
          {meta.retrieval?.hits.length ?? 0} chunks in <code>&lt;context&gt;</code>. This is the only way
          the LLM “knows” the documents.
        </DialogDescription>
      </DialogHeader>
      <ol className="grid max-h-[62vh] gap-3 overflow-y-auto pr-1">
        {meta.prompt.map((message, i) => (
          <li key={i} className="rounded-xl border border-border bg-background">
            <p className="border-b border-border px-3 py-1.5 font-mono text-xs text-primary">
              {message.role} · {message.content.length} characters
            </p>
            <pre className="overflow-x-auto whitespace-pre-wrap px-3 py-2 font-mono text-xs leading-5">
              {message.content}
            </pre>
          </li>
        ))}
      </ol>
    </DialogContent>
  </Dialog>
);
