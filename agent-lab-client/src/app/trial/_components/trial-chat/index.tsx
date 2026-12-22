"use client";

import { CircleAlert, SquarePen } from "lucide-react";

import { AgentAvatar } from "~/app/_components/agent-avatar";
import { GuestHeader } from "~/app/_components/guest-header";
import { Composer } from "~/app/qa/_components/qa-app/composer";
import { Button } from "~/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "~/components/ui/select";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";

import { useTrialChat } from "./hook";
import { TrialMessage } from "./trial-message";

/** Chat thử cho khách: giống Q&A nhưng không có lịch sử, không lưu gì. */
export const TrialChat = () => {
  const {
    loadError,
    retryLoad,
    assistants,
    assistant,
    chooseAssistant,
    messages,
    input,
    setInput,
    maxQuestionChars,
    tooLong,
    sending,
    send,
    stop,
    newChat,
    threadRef,
    trackScroll,
    handleKeyDown,
  } = useTrialChat();
  const empty = messages.length === 0;

  const composer = assistant && (
    <Composer
      value={input}
      onChange={setInput}
      onKeyDown={handleKeyDown}
      onSend={() => {
        void send();
      }}
      onStop={stop}
      sending={sending}
      disabled={false}
      placeholder={
        assistant.id === "studio"
          ? "Ask me anything…"
          : `Ask about ${assistant.title}…`
      }
      modelSelect={
        <span
          role={tooLong ? "alert" : undefined}
          className={cn(
            "truncate px-2 text-xs text-muted-foreground",
            tooLong && "text-destructive",
          )}
        >
          {tooLong
            ? `Too long: ${input.trim().length} of ${maxQuestionChars} characters`
            : "Not saved"}
        </span>
      }
    />
  );

  return (
    <div className="trial-chat flex h-dvh flex-col overflow-hidden">
      <GuestHeader>
        {!empty && (
          <Button
            size="sm"
            variant="ghost"
            onClick={newChat}
            aria-label="New chat"
            title="New chat"
          >
            <SquarePen />
            <span className="max-sm:hidden">New chat</span>
          </Button>
        )}
      </GuestHeader>

      <main
        ref={threadRef}
        onScroll={trackScroll}
        className="trial-thread min-h-0 flex-1 overflow-y-auto"
      >
        <div
          className={cn(
            "mx-auto grid w-full max-w-3xl gap-8 px-4 sm:px-6",
            empty ? "min-h-full content-center py-10" : "py-8",
          )}
        >
          {!assistant &&
            (loadError ? (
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
              <p className="flex items-center justify-center gap-2 text-sm text-muted-foreground">
                <Spinner /> Waking up the assistants…
              </p>
            ))}

          {empty && assistant && (
            <div className="trial-welcome grid min-w-0 gap-8">
              <div className="grid justify-items-center gap-3 text-center">
                <AgentAvatar
                  name={assistant.title}
                  icon={assistant.icon}
                  color={assistant.color}
                  size="lg"
                />
                <h1 className="studio-display text-3xl font-semibold sm:text-4xl">
                  {assistant.id === "studio"
                    ? "What would you like to know?"
                    : assistant.title}
                </h1>
                <div className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1 text-sm text-muted-foreground">
                  <span id="trial-assistant-label">You are talking to</span>
                  <Select value={assistant.id} onValueChange={chooseAssistant}>
                    <SelectTrigger
                      aria-labelledby="trial-assistant-label"
                      className="trial-assistant-select h-9 w-auto rounded-full border-border px-3 font-medium text-foreground shadow-none"
                    >
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {assistants.map((item) => (
                        <SelectItem key={item.id} value={item.id}>
                          <span className="flex items-center gap-2">
                            <AgentAvatar
                              name={item.title}
                              icon={item.icon}
                              color={item.color}
                              size="sm"
                            />
                            {item.title}
                          </span>
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <p className="max-w-lg text-sm leading-6 text-muted-foreground">
                  {assistant.description}
                </p>
              </div>
              {composer}
              <ul className="trial-suggestions flex flex-wrap justify-center gap-2">
                {assistant.questions.map((question) => (
                  <li key={question}>
                    <button
                      type="button"
                      onClick={() => {
                        void send(question);
                      }}
                      className="cursor-pointer rounded-full border border-border bg-card px-3.5 py-1.5 text-left text-sm text-foreground/80 transition-colors hover:border-primary/50 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
                    >
                      {question}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {assistant &&
            messages.map((message) => (
              <TrialMessage
                key={message.id}
                message={message}
                assistant={assistant}
              />
            ))}
        </div>
      </main>

      {assistant && (
        <footer className="trial-dock shrink-0 px-4 pt-3 pb-4 sm:px-6">
          <div className="mx-auto grid w-full max-w-3xl gap-2">
            {!empty && composer}
            <p className="text-center text-[11px] leading-4 text-muted-foreground">
              Messages are sent to external AI services, so leave out anything
              private. AI can make mistakes.
            </p>
          </div>
        </footer>
      )}
    </div>
  );
};
