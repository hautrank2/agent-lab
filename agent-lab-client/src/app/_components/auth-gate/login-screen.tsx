import {
  ArrowRight,
  Bot,
  CircleAlert,
  Compass,
  Eye,
  EyeOff,
  FileText,
  Library,
  LockKeyhole,
  MessagesSquare,
  Quote,
  Sparkles,
  UserRound,
} from "lucide-react";

import { GuestCta } from "~/app/_components/guest-cta";
import { STUDIO_NAME, StudioLogo } from "~/app/_components/studio-logo";
import { ThemeToggle } from "~/app/_components/theme-toggle";
import { Button } from "~/components/ui/button";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import "~/styles/christmas.css";

import {
  ChristmasGarland,
  ChristmasTree,
  Constellation,
  GiftBox,
  PineSprig,
  SantaPeek,
  SnowCap,
  SnowDrift,
} from "./christmas-decor";
import { Snowfall } from "./snowfall";
import type { LoginScreenProps } from "./type";

const pipelineData = [
  { label: "01 · Upload", icon: FileText, badge: null },
  { label: "02 · Chunk", icon: Library, badge: "Chunk 92%" },
  { label: "03 · Retrieve", icon: Quote, badge: "Match 89%" },
  { label: "04 · Answer", icon: MessagesSquare, badge: null },
];

const featuresData = [
  { label: "Knowledge base", icon: Library },
  { label: "AI agents", icon: Bot },
  { label: "Cited answers", icon: Quote },
];

/** Lưới mờ trong ô xem trước, gợi màn hình giám sát. */
const tileGridClassName =
  "bg-[linear-gradient(to_right,color-mix(in_srgb,var(--primary)_10%,transparent)_1px,transparent_1px),linear-gradient(to_bottom,color-mix(in_srgb,var(--primary)_10%,transparent)_1px,transparent_1px)] bg-[size:18px_18px]";

/** Màn đăng nhập: giới thiệu studio bên trái, form bên phải, trang trí Noel. */
export const LoginScreen = ({
  form,
  setField,
  error,
  submitting,
  showPassword,
  toggleShowPassword,
  submit,
}: LoginScreenProps) => (
  <div className="studio-auth-login studio-xmas relative isolate min-h-dvh overflow-hidden bg-[radial-gradient(ellipse_at_top_left,var(--primary-container),transparent_55%),radial-gradient(ellipse_at_bottom_right,color-mix(in_srgb,var(--primary)_22%,transparent),transparent_60%)]">
    <Constellation className="absolute inset-0 -z-10 size-full" />
    <Snowfall className="absolute inset-0 -z-10" />

    <ChristmasGarland className="absolute top-0 left-0 w-[min(100%,62rem)]" />

    <div className="studio-auth-brand absolute top-4 right-4 z-20 rounded-2xl bg-[var(--studio-card-surface)] px-4 py-2 shadow-elevation-2 sm:top-5 sm:right-6">
      <StudioLogo caption="RAG Studio" className="[&>span>span]:text-base" />
    </div>

    {/* Cây và quà cắm trong ụ tuyết: vẽ ụ tuyết phía trước để che chân. */}
    <ChristmasTree className="absolute bottom-7 left-[44%] -z-10 hidden w-36 opacity-85 lg:block" />
    <GiftBox
      color="var(--xmas-red)"
      ribbon="var(--xmas-gold)"
      className="absolute bottom-6 left-[calc(44%-2.5rem)] -z-10 hidden w-12 lg:block"
    />
    <GiftBox
      color="var(--primary)"
      ribbon="var(--xmas-snow)"
      className="absolute bottom-7 left-[calc(44%+8.5rem)] -z-10 hidden w-10 lg:block"
    />
    <ChristmasTree className="absolute right-6 bottom-4 -z-10 hidden w-44 opacity-45 xl:block" />
    <SnowDrift className="absolute inset-x-0 -bottom-2 -z-10 h-16 w-full opacity-90 sm:h-20" />

    <main className="relative mx-auto grid min-h-dvh w-full max-w-7xl items-center gap-12 px-5 pt-32 pb-20 sm:px-8 lg:grid-cols-[minmax(0,1fr)_26rem] lg:gap-16 lg:pt-24">
      <section
        aria-labelledby="studio-auth-hero-title"
        className="studio-auth-hero hidden max-w-xl gap-7 lg:grid"
      >
        <p className="inline-flex w-fit items-center gap-2 rounded-full border border-primary/25 bg-primary-container/60 px-3 py-1 text-xs font-semibold text-on-primary-container">
          <Sparkles className="size-3.5" />
          AI-powered knowledge platform
        </p>

        <div className="grid gap-4">
          <h1
            id="studio-auth-hero-title"
            className="studio-display text-5xl font-extrabold uppercase xl:text-6xl"
          >
            {STUDIO_NAME.split(" ")[0]}{" "}
            <span className="bg-gradient-to-r from-primary to-[#4f46e5] bg-clip-text text-transparent">
              {STUDIO_NAME.split(" ").slice(1).join(" ")}
            </span>
          </h1>
          <p className="max-w-lg text-lg leading-8 text-muted-foreground">
            A smart studio to build knowledge bases, connect your data and run
            AI agents that answer with sources.
          </p>
        </div>

        <div className="studio-auth-preview relative mt-2 max-w-md rounded-3xl bg-[var(--studio-card-surface)] p-3 shadow-elevation-2">
          <SnowCap className="absolute -top-4 -right-2 -left-2 w-auto" />
          <p className="flex items-center gap-2 px-1 pt-2 pb-3 text-xs font-bold tracking-wide uppercase">
            <span className="size-2 animate-pulse rounded-full bg-[var(--xmas-red)]" />
            Live pipeline
          </p>
          <div className="grid grid-cols-2 gap-2">
            {pipelineData.map(({ label, icon: Icon, badge }) => (
              <div
                key={label}
                className={cn(
                  "studio-auth-preview-tile relative grid h-28 place-items-center overflow-hidden rounded-2xl bg-surface-container-high",
                  tileGridClassName,
                )}
              >
                {badge ? (
                  <span className="relative grid h-12 w-20 place-items-center rounded-lg border-2 border-primary bg-primary/10 shadow-[0_0_18px_color-mix(in_srgb,var(--primary)_45%,transparent)]">
                    <span className="absolute -top-2.5 left-1 rounded bg-primary px-1 text-[9px] font-bold text-primary-foreground">
                      {badge}
                    </span>
                    <Icon className="size-4 text-primary" />
                  </span>
                ) : (
                  <Icon className="size-6 text-muted-foreground/50" />
                )}
                <span className="absolute bottom-2 left-2.5 text-[10px] font-bold tracking-wide uppercase text-muted-foreground">
                  {label}
                </span>
              </div>
            ))}
          </div>
        </div>

        <ul className="studio-auth-features flex flex-wrap gap-2">
          {featuresData.map(({ label, icon: Icon }) => (
            <li
              key={label}
              className="inline-flex items-center gap-2 rounded-full border border-border bg-[var(--studio-card-surface)]/70 px-3.5 py-1.5 text-sm font-medium"
            >
              <Icon className="size-4 text-primary" />
              {label}
            </li>
          ))}
        </ul>
      </section>

      <section
        aria-labelledby="studio-auth-title"
        className="studio-auth-card relative mx-auto w-full max-w-md lg:max-w-none"
      >
        <SantaPeek className="absolute -top-[4.6rem] left-6 z-30 w-24" />
        <PineSprig className="absolute -top-11 right-4 z-30 w-28" />
        <SnowCap className="absolute -top-4 -right-2 -left-2 z-20 w-auto" />
        <ThemeToggle className="absolute top-7 right-5 z-10 border-border" />

        <form
          aria-busy={submitting}
          onSubmit={(event) => {
            void submit(event);
          }}
          className="grid gap-5 rounded-3xl border border-border/60 bg-[var(--studio-card-surface)] px-6 pt-12 pb-7 shadow-elevation-3 sm:px-8"
        >
          <div className="grid gap-1.5 text-center">
            <h2
              id="studio-auth-title"
              className="studio-display text-2xl font-bold"
            >
              Welcome back
            </h2>
            <p className="text-sm text-muted-foreground">
              Sign in to continue to {STUDIO_NAME}
            </p>
          </div>

          <label className="grid gap-2 text-sm font-semibold">
            Username
            <span className="relative">
              <UserRound className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="username"
                autoComplete="username"
                autoFocus
                required
                placeholder="Enter your username"
                value={form.username}
                disabled={submitting}
                onChange={(event) => setField("username", event.target.value)}
                className="h-11 rounded-xl pl-10"
              />
            </span>
          </label>

          <label className="grid gap-2 text-sm font-semibold">
            Password
            <span className="relative">
              <LockKeyhole className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete="current-password"
                required
                placeholder="Enter your password"
                value={form.password}
                disabled={submitting}
                onChange={(event) => setField("password", event.target.value)}
                className="h-11 rounded-xl pr-11 pl-10"
              />
              <button
                type="button"
                onClick={toggleShowPassword}
                aria-label={showPassword ? "Hide password" : "Show password"}
                aria-pressed={showPassword}
                title={showPassword ? "Hide password" : "Show password"}
                className="studio-auth-password-toggle absolute top-1/2 right-1.5 grid size-8 -translate-y-1/2 place-items-center rounded-lg text-muted-foreground transition-colors hover:bg-foreground/5 hover:text-foreground focus-visible:outline-2 focus-visible:outline-primary"
              >
                {showPassword ? (
                  <EyeOff className="size-4" />
                ) : (
                  <Eye className="size-4" />
                )}
              </button>
            </span>
          </label>

          {error && (
            <p
              role="alert"
              className="flex items-center gap-2 rounded-xl border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm text-destructive"
            >
              <CircleAlert className="size-4 shrink-0" />
              {error}
            </p>
          )}

          <Button
            type="submit"
            disabled={submitting}
            className="h-11 rounded-xl text-sm font-semibold"
          >
            {submitting && <Spinner />}
            Sign in
            {!submitting && <ArrowRight />}
          </Button>

          <div className="studio-auth-guest grid gap-4">
            <p className="flex items-center gap-3 text-xs text-muted-foreground before:h-px before:flex-1 before:bg-border after:h-px after:flex-1 after:bg-border">
              or
            </p>
            <GuestCta
              href="/explore"
              icon={Compass}
              label="Come in as a guest"
              caption="No account needed"
            />
          </div>

          <p className="border-t border-border pt-5 text-center text-xs text-muted-foreground">
            Need an account or forgot your password? Ask your studio
            administrator.
          </p>
        </form>
      </section>
    </main>

    <p className="absolute bottom-4 left-5 text-xs text-muted-foreground sm:left-8">
      © {new Date().getFullYear()} {STUDIO_NAME}. All rights reserved.
    </p>
  </div>
);
