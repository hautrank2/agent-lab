"use client";

import {
  ArrowRight,
  CircleAlert,
  FileText,
  PencilLine,
  Search,
} from "lucide-react";
import Link from "next/link";

import { AnswerText } from "~/app/_components/answer-text";
import { GuestHeader } from "~/app/_components/guest-header";
import { RangeField } from "~/app/_components/range-field";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { customSampleId, useGuestPlayground } from "./hook";
import { PassageCard } from "./passage-card";

const panelClassName = cn(cardVariants(), "grid gap-4 p-5");

/** Trang khách: chọn tài liệu → đoán đoạn chứa câu trả lời → so với AI. */
export const GuestPlayground = () => {
  const {
    playground,
    loadError,
    retryLoad,
    sample,
    sampleId,
    selectSample,
    customText,
    changeCustomText,
    size,
    changeSize,
    overlap,
    changeOverlap,
    chunks,
    splitting,
    splitError,
    question,
    changeQuestion,
    guess,
    toggleGuess,
    round,
    busy,
    hitOf,
    heatOf,
    verdict,
    score,
    canAsk,
    ask,
  } = useGuestPlayground();
  const revealed = Boolean(round?.retrieval);

  return (
    <div className="guest-explore min-h-dvh">
      <GuestHeader />

      <main className="mx-auto grid w-full max-w-7xl gap-8 px-4 py-8 sm:px-8 lg:py-10">
        <section className="guest-explore-intro grid max-w-2xl gap-3">
          <h1 className="studio-display text-3xl font-bold text-balance sm:text-4xl">
            Can you find the answer before the AI does?
          </h1>
          <p className="leading-7 text-muted-foreground">
            Ask a question, pick the passage you think answers it, then see
            which ones the AI chose. No account needed, and nothing you type is
            saved in the studio.
          </p>
        </section>

        {!playground && (
          <div className="guest-explore-loading grid min-h-60 place-items-center">
            {loadError ? (
              <div role="alert" className="grid justify-items-center gap-3">
                <p className="flex items-center gap-2 text-sm text-destructive">
                  <CircleAlert className="size-4 shrink-0" />
                  {loadError}
                </p>
                <Button size="sm" variant="secondary" onClick={retryLoad}>
                  Try again
                </Button>
              </div>
            ) : (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Loading documents…
              </p>
            )}
          </div>
        )}

        {playground && (
          <div className="grid items-start gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
            <div className="guest-explore-controls grid min-w-0 gap-6">
              <section
                aria-labelledby="guest-document-title"
                className={cn("guest-document-panel", panelClassName)}
              >
                <h2 id="guest-document-title" className="font-semibold">
                  Document
                </h2>
                <div className="grid gap-2">
                  {[
                    ...playground.samples.map((item) => ({
                      id: item.id,
                      title: item.title,
                      description: item.description,
                      icon: FileText,
                    })),
                    {
                      id: customSampleId,
                      title: "Use your own text",
                      description: `Paste up to ${playground.max_text_chars} characters`,
                      icon: PencilLine,
                    },
                  ].map(({ id, title, description, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      data-sample-id={id}
                      aria-pressed={sampleId === id}
                      onClick={() => selectSample(id)}
                      className={cn(
                        "guest-document-option flex cursor-pointer items-start gap-3 rounded-xl border border-border px-3 py-2.5 text-left transition-colors hover:border-primary focus-visible:outline-2 focus-visible:outline-primary",
                        sampleId === id &&
                          "border-primary bg-primary-container text-on-primary-container",
                      )}
                    >
                      <Icon className="mt-0.5 size-4 shrink-0" />
                      <span className="grid gap-0.5">
                        <span className="text-sm font-medium">{title}</span>
                        <span className="text-xs opacity-80">
                          {description}
                        </span>
                      </span>
                    </button>
                  ))}
                </div>
                {sampleId === customSampleId && (
                  <label className="grid gap-1.5 text-sm">
                    <span className="flex justify-between gap-2">
                      <span className="font-medium">Your text</span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {customText.length} / {playground.max_text_chars}
                      </span>
                    </span>
                    <textarea
                      rows={8}
                      maxLength={playground.max_text_chars}
                      value={customText}
                      placeholder="Paste an article, notes, a recipe…"
                      onChange={(event) => changeCustomText(event.target.value)}
                      className="guest-custom-text w-full resize-y rounded-xl border border-input bg-transparent px-3 py-2 text-base leading-6 outline-none focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/20 md:text-sm"
                    />
                    <span className="text-xs text-muted-foreground">
                      Your text is sent to external AI services to be searched
                      and answered. Leave out anything private.
                    </span>
                  </label>
                )}
                <details className="guest-split-settings text-sm">
                  <summary className="w-fit cursor-pointer font-medium text-primary">
                    Change how it is split
                  </summary>
                  <div className="grid gap-4 pt-4">
                    <RangeField
                      label="Passage length"
                      value={size}
                      min={200}
                      max={800}
                      step={50}
                      onChange={changeSize}
                      format={(value) => `${value} characters`}
                      hint="Short passages are precise. Long ones keep more context."
                    />
                    <RangeField
                      label="Overlap"
                      value={overlap}
                      min={0}
                      max={100}
                      step={20}
                      onChange={changeOverlap}
                      format={(value) => `${value} characters`}
                      hint="Repeats the end of one passage at the start of the next."
                    />
                  </div>
                </details>
              </section>

              <section
                aria-labelledby="guest-question-title"
                className={cn("guest-question-panel", panelClassName)}
              >
                <div className="flex items-baseline justify-between gap-3">
                  <h2 id="guest-question-title" className="font-semibold">
                    Question
                  </h2>
                  {score.total > 0 && (
                    <p className="guest-score text-xs text-muted-foreground tabular-nums">
                      Matched the AI {score.right} of {score.total}
                    </p>
                  )}
                </div>
                <form
                  className="grid gap-3"
                  aria-busy={busy}
                  onSubmit={(event) => {
                    void ask(event);
                  }}
                >
                  <Input
                    aria-labelledby="guest-question-title"
                    placeholder="Ask about this document"
                    maxLength={playground.max_question_chars}
                    value={question}
                    onChange={(event) => changeQuestion(event.target.value)}
                    className="h-11 rounded-xl"
                  />
                  {sample && (
                    <ul className="guest-question-suggestions flex flex-wrap gap-2">
                      {sample.questions.map((item) => (
                        <li key={item}>
                          <button
                            type="button"
                            onClick={() => changeQuestion(item)}
                            className="cursor-pointer rounded-full border border-border px-3 py-1.5 text-left text-xs transition-colors hover:border-primary hover:text-primary focus-visible:outline-2 focus-visible:outline-primary"
                          >
                            {item}
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  <Button type="submit" disabled={!canAsk} className="h-11">
                    {busy ? <Spinner /> : <Search />}
                    {guess === null ? "Ask the AI" : "Check my pick"}
                  </Button>
                </form>
              </section>
            </div>

            <div className="guest-explore-board grid min-w-0 gap-6">
              {round && (
                <section
                  aria-labelledby="guest-answer-title"
                  aria-live="polite"
                  className={cn("guest-answer-panel", panelClassName)}
                >
                  <h2 id="guest-answer-title" className="font-semibold">
                    {verdict?.title ?? "The AI's answer"}
                  </h2>
                  {verdict && (
                    <p
                      data-tone={verdict.tone}
                      className="guest-verdict text-sm text-muted-foreground"
                    >
                      {verdict.detail}
                    </p>
                  )}
                  {round.answer && (
                    <AnswerText
                      text={round.answer}
                      anchorPrefix="guest-source"
                    />
                  )}
                  {busy && (
                    <p className="flex items-center gap-2 text-sm text-muted-foreground">
                      <Spinner />
                      {round.status === "searching"
                        ? "Comparing your question with every passage…"
                        : "Writing the answer…"}
                    </p>
                  )}
                  {round.error && (
                    <p
                      role="alert"
                      className="flex items-center gap-2 text-sm text-destructive"
                    >
                      <CircleAlert className="size-4 shrink-0" />
                      {round.error}
                    </p>
                  )}
                </section>
              )}

              <section
                aria-labelledby="guest-passages-title"
                aria-busy={splitting}
                className="guest-passages grid gap-4"
              >
                <div className="grid gap-1">
                  <h2
                    id="guest-passages-title"
                    className="flex items-center gap-2 font-semibold"
                  >
                    {revealed
                      ? "What the AI saw"
                      : "Which passage has the answer?"}
                    {splitting && <Spinner />}
                  </h2>
                  <p className="text-sm text-muted-foreground">
                    {revealed
                      ? `The stronger the tint, the closer a passage is to the question in meaning. The AI read only the top ${Math.min(playground.n_context, chunks.length)} to write its answer.`
                      : chunks.length > 0
                        ? `The document is split into ${chunks.length} passages. Choose a question, then select one.`
                        : "Your passages will appear here once you add some text."}
                  </p>
                </div>
                {splitError && (
                  <p
                    role="alert"
                    className="flex items-center gap-2 text-sm text-destructive"
                  >
                    <CircleAlert className="size-4 shrink-0" />
                    {splitError}
                  </p>
                )}
                <div className="grid gap-3 sm:grid-cols-2">
                  {chunks.map((chunk) => (
                    <PassageCard
                      key={chunk.index}
                      chunk={chunk}
                      hit={hitOf(chunk.index)}
                      heat={heatOf(chunk.index)}
                      guessed={guess === chunk.index}
                      disabled={busy || revealed || splitting}
                      onGuess={() => toggleGuess(chunk.index)}
                    />
                  ))}
                </div>
              </section>

              {round?.status === "done" && (
                <aside className="guest-next-step flex flex-wrap items-center justify-between gap-4 rounded-2xl bg-primary-container p-5 text-on-primary-container">
                  <p className="max-w-lg text-sm leading-6">
                    Want a real conversation? The trial chat answers the same
                    way and remembers what you asked.
                  </p>
                  <Button asChild>
                    <Link href="/trial">
                      Open the trial chat
                      <ArrowRight />
                    </Link>
                  </Button>
                </aside>
              )}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};
