import {
  ArrowRight,
  Bot,
  Code,
  Database,
  FileSpreadsheet,
  FileText,
  Globe,
  HardDrive,
  MessagesSquare,
} from "lucide-react";
import Link from "next/link";

import { GuestCta } from "~/app/_components/guest-cta";
import { GuestHeader } from "~/app/_components/guest-header";
import { Button } from "~/components/ui/button";
import { cn } from "~/lib/utils";

import { AnswerDemo } from "./answer-demo";

const sourcesData = [
  { label: "PDF and Word", icon: FileText },
  { label: "Excel", icon: FileSpreadsheet },
  { label: "Web pages", icon: Globe },
  { label: "MongoDB, PostgreSQL, MySQL", icon: Database },
  { label: "OneDrive and Google Drive", icon: HardDrive },
];

const modelsData = ["Claude", "Gemini", "Groq", "OpenRouter", "Ollama"];

const tileClassName =
  "grid content-start gap-4 rounded-3xl bg-surface-container-low p-6 sm:p-8";

const trialCta = (
  <GuestCta
    href="/trial"
    icon={MessagesSquare}
    size="lg"
    label="Try it now"
    caption="No account. Just ask."
    className="w-full max-w-xl"
  />
);

/** Landing page cho khách: giới thiệu studio, nút lớn dẫn tới chat thử. */
export const ExploreLanding = () => (
  <div className="explore-landing min-h-dvh overflow-x-clip bg-[radial-gradient(ellipse_70rem_40rem_at_85%_0%,var(--primary-container),transparent_70%)]">
    <GuestHeader className="border-transparent" />

    <main>
      <section
        aria-labelledby="explore-hero-title"
        className="explore-hero mx-auto grid w-full max-w-7xl items-center gap-12 px-4 pt-10 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:gap-16 lg:pt-16 lg:pb-28"
      >
        <div className="grid gap-6">
          <h1
            id="explore-hero-title"
            className="studio-display text-5xl leading-[1.05] font-extrabold text-balance sm:text-6xl xl:text-7xl"
          >
            Ask your documents. See the proof.
          </h1>
          <p className="max-w-xl text-lg leading-8 text-muted-foreground">
            H2 Studio turns your files, websites and databases into AI agents
            that show exactly where each answer came from.
          </p>
          <div className="mt-4">{trialCta}</div>
        </div>
        <AnswerDemo />
      </section>

      <section
        aria-labelledby="explore-studio-title"
        className="explore-studio mx-auto grid w-full max-w-7xl gap-8 px-4 pb-20 sm:px-8 lg:pb-28"
      >
        <h2
          id="explore-studio-title"
          className="studio-display max-w-2xl text-3xl font-bold text-balance sm:text-4xl"
        >
          Everything an agent needs, in one studio
        </h2>
        <div className="grid gap-4 lg:grid-cols-5">
          <article
            className={cn("explore-tile-sources lg:col-span-3", tileClassName)}
          >
            <h3 className="text-xl font-semibold">Bring what you already have</h3>
            <p className="max-w-lg leading-7 text-muted-foreground">
              Upload files, add web pages, or connect a database or drive.
              Agents can read your databases and drives but never change them.
            </p>
            <ul className="mt-2 flex flex-wrap gap-2">
              {sourcesData.map(({ label, icon: Icon }) => (
                <li
                  key={label}
                  className="flex items-center gap-2 rounded-xl bg-[var(--studio-card-surface)] px-3.5 py-2.5 text-sm font-medium shadow-elevation-1"
                >
                  <Icon className="size-4 text-primary" />
                  {label}
                </li>
              ))}
            </ul>
          </article>

          <article
            className={cn("explore-tile-agents lg:col-span-2", tileClassName)}
          >
            <h3 className="text-xl font-semibold">Build an agent your way</h3>
            <p className="leading-7 text-muted-foreground">
              Write its instructions, choose what it may read, and switch models
              whenever you like.
            </p>
            <p className="mt-2 flex items-start gap-3 font-medium">
              <Bot className="mt-1 size-5 shrink-0 text-primary" />
              <span className="leading-7">{modelsData.join(", ")}</span>
            </p>
          </article>

          <article
            className={cn("explore-tile-lab lg:col-span-2", tileClassName)}
          >
            <h3 className="text-xl font-semibold">Look under the hood</h3>
            <p className="leading-7 text-muted-foreground">
              Open the passages, scores and full prompt behind an answer. Use
              the Lab to see how splitting and meaning-based search work.
            </p>
          </article>

          <article
            className={cn("explore-tile-embed lg:col-span-3", tileClassName)}
          >
            <h3 className="text-xl font-semibold">Put it on your website</h3>
            <p className="max-w-lg leading-7 text-muted-foreground">
              One script tag adds the chat. You decide which sites may use it
              and how many questions each visitor can ask.
            </p>
            <p className="mt-2 flex items-center gap-3 overflow-x-auto rounded-xl bg-[var(--studio-code)] px-4 py-3 font-mono text-sm whitespace-nowrap">
              <Code className="size-4 shrink-0 text-primary" />
              {'<script src="…/widget.js" data-key="pk_…"></script>'}
            </p>
          </article>
        </div>
      </section>

      <section
        aria-labelledby="explore-challenge-title"
        className="explore-challenge border-y border-border/60"
      >
        <div className="mx-auto flex w-full max-w-7xl flex-wrap items-center justify-between gap-6 px-4 py-12 sm:px-8">
          <div className="grid max-w-2xl gap-2">
            <h2
              id="explore-challenge-title"
              className="studio-display text-2xl font-bold sm:text-3xl"
            >
              Can you find the answer before the AI does?
            </h2>
            <p className="leading-7 text-muted-foreground">
              Pick the passage you think holds the answer, then see how the AI
              ranked them all.
            </p>
          </div>
          <Button asChild size="lg" variant="outline" color="primary">
            <Link href="/explore/challenge">
              Play the challenge
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </section>

      <section
        aria-labelledby="explore-final-title"
        className="explore-final mx-auto grid w-full max-w-7xl justify-items-center gap-8 px-4 py-20 text-center sm:px-8 lg:py-28"
      >
        <h2
          id="explore-final-title"
          className="studio-display text-4xl font-extrabold text-balance sm:text-5xl"
        >
          Go on, ask it something
        </h2>
        {trialCta}
      </section>
    </main>
  </div>
);
