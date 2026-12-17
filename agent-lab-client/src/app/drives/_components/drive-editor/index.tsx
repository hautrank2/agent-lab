"use client";

import { CircleAlert, LogIn, Plus, Trash2, X } from "lucide-react";
import { PageHeading } from "~/app/_components/page-heading";
import { ReadOnlyNotice } from "~/components/shared/owner-scope";
import { Button } from "~/components/ui/button";
import { cardVariants } from "~/components/ui/card";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";
import { cn } from "~/lib/utils";
import type {
  AgentDriveAccountType,
  AgentDriveLinkModel,
  AgentDriveProviderType,
} from "~/types";
import { useDriveEditor } from "./hook";
import type { DriveEditorProps } from "./type";

const providersData: {
  value: AgentDriveProviderType;
  label: string;
  signInLabel: string;
  namePlaceholder: string;
  linkPlaceholder: string;
}[] = [
  {
    value: "onedrive",
    label: "OneDrive",
    signInLabel: "Sign in with Microsoft",
    namePlaceholder: "My OneDrive",
    linkPlaceholder: "https://1drv.ms/…",
  },
  {
    value: "google",
    label: "Google Drive",
    signInLabel: "Sign in with Google",
    namePlaceholder: "My Google Drive",
    linkPlaceholder: "https://docs.google.com/document/d/…",
  },
];

const accountsData: { value: AgentDriveAccountType; label: string }[] = [
  { value: "personal", label: "Personal" },
  { value: "work", label: "Work or school" },
];

const errorClassName = "flex gap-2 text-sm text-destructive";

export const DriveEditor = (props: DriveEditorProps) => {
  const {
    drive,
    draft,
    loading,
    loadError,
    saving,
    saveError,
    dirty,
    update,
    save,
    remove,
    signIn,
    signingIn,
    signInError,
    startSignIn,
    checkUrl,
    setCheckUrl,
    checking,
    checkResult,
    checkError,
    check,
  } = useDriveEditor(props);

  const provider =
    providersData.find(({ value }) => value === draft.provider) ??
    providersData[0];

  const updateLink = (index: number, changes: Partial<AgentDriveLinkModel>) =>
    update({
      links: draft.links.map((link, i) =>
        i === index ? { ...link, ...changes } : link,
      ),
    });

  return (
    <>
      <PageHeading
        title={drive ? drive.name : props.driveId ? "Drive" : "Add drive"}
        description="A OneDrive or Google Drive account the agent can read from links. Save it first, then sign in."
        back={{ href: "/drives", label: "Drives" }}
      >
        {drive?.is_mine && (
          <Button
            variant="outline"
            className="hover:text-destructive"
            onClick={remove}
          >
            <Trash2 />
            Delete
          </Button>
        )}
      </PageHeading>
      {drive && !drive.is_mine && <ReadOnlyNotice what="drive" />}

      {loadError && (
        <p className={errorClassName}>
          <CircleAlert className="mt-0.5 size-4 shrink-0" />
          {loadError}
        </p>
      )}
      {loading && (
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Spinner /> Loading…
        </p>
      )}

      {drive && (
        <section
          className={cn(cardVariants(), "studio-drive-sign-in grid gap-3 p-5")}
        >
          <h2 className="studio-display text-lg font-semibold">Sign-in</h2>
          <p
            className={cn(
              "text-sm",
              drive.connected ? "text-emerald-600" : "text-amber-600",
            )}
          >
            {drive.connected
              ? `Signed in${drive.owner ? ` as ${drive.owner}` : ""}`
              : "Not signed in"}
          </p>
          {signIn ? (
            <div
              className="grid gap-2 rounded-lg border border-border p-4 text-sm"
              aria-live="polite"
            >
              {signIn.user_code ? (
                <>
                  <p>
                    Open{" "}
                    <a
                      href={signIn.verification_uri}
                      target="_blank"
                      rel="noreferrer"
                      className="text-primary underline"
                    >
                      {signIn.verification_uri}
                    </a>{" "}
                    and enter this code:
                  </p>
                  <p className="font-mono text-2xl font-semibold tracking-widest">
                    {signIn.user_code}
                  </p>
                </>
              ) : (
                <>
                  <p>Finish signing in on the Google tab that just opened.</p>
                  <Button asChild variant="outline" className="w-fit">
                    <a
                      href={signIn.verification_uri}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <LogIn />
                      Open it again
                    </a>
                  </Button>
                  <p className="text-xs text-muted-foreground">
                    Use a browser on the same machine as the server — Google
                    sends you back to it.
                  </p>
                </>
              )}
              <p className="flex items-center gap-2 text-xs text-muted-foreground">
                <Spinner /> Waiting for you to finish signing in…
              </p>
            </div>
          ) : (
            <Button
              type="button"
              className="w-fit"
              onClick={() => void startSignIn()}
              disabled={signingIn || dirty}
            >
              {signingIn ? <Spinner /> : <LogIn />}
              {drive.connected ? "Sign in again" : provider.signInLabel}
            </Button>
          )}
          {dirty && (
            <p className="text-xs text-muted-foreground">
              Save your changes before signing in.
            </p>
          )}
          {signInError && (
            <p className={errorClassName}>
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              {signInError}
            </p>
          )}
        </section>
      )}

      {drive?.connected && (
        <section
          className={cn(cardVariants(), "studio-drive-check grid gap-3 p-5")}
        >
          <h2 className="studio-display text-lg font-semibold">Try a link</h2>
          <form
            className="flex flex-wrap gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void check();
            }}
          >
            <Input
              value={checkUrl}
              onChange={(e) => setCheckUrl(e.target.value)}
              placeholder={provider.linkPlaceholder}
              aria-label={`${provider.label} link to try`}
              className="min-w-0 flex-1 font-mono text-xs"
            />
            <Button
              type="submit"
              variant="outline"
              disabled={checking || !checkUrl.trim()}
            >
              {checking && <Spinner />}
              Open
            </Button>
          </form>
          {checkResult && (
            <p className="text-sm text-emerald-600">
              {checkResult.is_folder
                ? `Folder “${checkResult.name}” · ${checkResult.n_items} items`
                : `File “${checkResult.name}” · ${checkResult.n_characters} characters`}
            </p>
          )}
          {checkError && (
            <p className={errorClassName}>
              <CircleAlert className="mt-0.5 size-4 shrink-0" />
              {checkError}
            </p>
          )}
        </section>
      )}

      {!loading && !loadError && (
        <form
          className="studio-drive-form grid gap-5"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          <section
            className={cn(cardVariants(), "studio-form-section grid gap-4 p-5")}
          >
            <h2 className="studio-display text-lg font-semibold">Account</h2>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Name</span>
              <Input
                value={draft.name}
                onChange={(e) => update({ name: e.target.value })}
                placeholder={provider.namePlaceholder}
                maxLength={80}
                required
              />
            </label>
            <label className="grid gap-1.5 text-sm">
              <span className="font-medium">Description for the agent</span>
              <Input
                value={draft.description}
                onChange={(e) => update({ description: e.target.value })}
                placeholder="Personal notes and policy documents"
                maxLength={500}
              />
            </label>
            <fieldset
              className="studio-drive-provider flex flex-wrap gap-4 text-sm"
              disabled={Boolean(drive)}
            >
              <legend className="mb-1.5 font-medium">Service</legend>
              {providersData.map(({ value, label }) => (
                <label key={value} className="flex items-center gap-2">
                  <input
                    type="radio"
                    name="provider"
                    checked={draft.provider === value}
                    onChange={() => update({ provider: value })}
                    className="accent-primary"
                  />
                  {label}
                </label>
              ))}
            </fieldset>
            {draft.provider === "google" ? (
              <p className="text-xs text-muted-foreground">
                Uses <code className="font-mono">GOOGLE_CLIENT_ID</code> and{" "}
                <code className="font-mono">GOOGLE_CLIENT_SECRET</code> from the
                server .env.
              </p>
            ) : (
              <>
              <fieldset className="studio-drive-account flex flex-wrap gap-4 text-sm">
                <legend className="mb-1.5 font-medium">Microsoft account</legend>
                {accountsData.map(({ value, label }) => (
                  <label key={value} className="flex items-center gap-2">
                    <input
                      type="radio"
                      name="account"
                      checked={draft.account === value}
                      onChange={() => update({ account: value })}
                      className="accent-primary"
                    />
                    {label}
                  </label>
                ))}
              </fieldset>
              <label className="grid gap-1.5 text-sm">
                <span className="font-medium">Application (client) ID</span>
                <Input
                  value={draft.client_id}
                  onChange={(e) => update({ client_id: e.target.value })}
                  placeholder="Empty = ONEDRIVE_CLIENT_ID from the server .env"
                  className="font-mono text-xs"
                  autoComplete="off"
                />
              </label>
              {draft.account === "work" && (
                <label className="grid gap-1.5 text-sm">
                  <span className="font-medium">Directory (tenant) ID</span>
                  <Input
                    value={draft.tenant_id}
                    onChange={(e) => update({ tenant_id: e.target.value })}
                    className="font-mono text-xs"
                    autoComplete="off"
                  />
                </label>
              )}
              </>
            )}
          </section>

          <section
            className={cn(cardVariants(), "studio-form-section grid gap-3 p-5")}
          >
            <div className="grid gap-0.5">
              <h2 className="studio-display text-lg font-semibold">
                Saved links
              </h2>
              <p className="text-sm text-muted-foreground">
                Files or folders agents can always open. Links typed in a chat
                work too.
              </p>
            </div>
            <ul className="studio-drive-links grid gap-2">
              {draft.links.map((link, index) => (
                <li key={index} className="flex flex-wrap gap-2">
                  <Input
                    value={link.url}
                    onChange={(e) => updateLink(index, { url: e.target.value })}
                    placeholder={provider.linkPlaceholder}
                    aria-label={`Link ${index + 1}`}
                    className="min-w-0 flex-[2] font-mono text-xs"
                  />
                  <Input
                    value={link.note}
                    onChange={(e) =>
                      updateLink(index, { note: e.target.value })
                    }
                    placeholder="What is in it"
                    aria-label={`Note for link ${index + 1}`}
                    maxLength={300}
                    className="min-w-0 flex-1"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    aria-label={`Remove link ${index + 1}`}
                    onClick={() =>
                      update({
                        links: draft.links.filter((_, i) => i !== index),
                      })
                    }
                  >
                    <X />
                  </Button>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-fit"
              disabled={draft.links.length >= 20}
              onClick={() =>
                update({ links: [...draft.links, { url: "", note: "" }] })
              }
            >
              <Plus />
              Add link
            </Button>
          </section>

          <div className="studio-form-actions flex flex-wrap items-center gap-3">
            <Button
              type="submit"
              disabled={
                saving || !draft.name.trim() || Boolean(drive && !dirty)
              }
            >
              {saving && <Spinner />}
              {drive ? "Save changes" : "Create drive"}
            </Button>
            {saveError && (
              <span className={errorClassName}>
                <CircleAlert className="mt-0.5 size-4 shrink-0" />
                {saveError}
              </span>
            )}
          </div>
        </form>
      )}
    </>
  );
};
