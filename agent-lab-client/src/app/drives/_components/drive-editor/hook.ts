import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  driveCheckApi,
  driveCreateApi,
  driveDeleteApi,
  driveGetApi,
  driveSignInApi,
  driveSignInPollApi,
  driveUpdateApi,
} from "~/lib/agent-api";
import type {
  AgentDriveCheckModel,
  AgentDriveModel,
  AgentDriveSignInModel,
} from "~/types";
import type { DriveDraftModel, UseDriveEditorProps } from "./type";

const errorText = (err: unknown) =>
  err instanceof Error ? err.message : "Unknown error";

const emptyDraft: DriveDraftModel = {
  name: "",
  description: "",
  provider: "onedrive",
  account: "personal",
  client_id: "",
  tenant_id: "",
  links: [],
};

const toDraft = (drive: AgentDriveModel): DriveDraftModel => ({
  name: drive.name,
  description: drive.description,
  provider: drive.provider,
  account: drive.account,
  client_id: drive.client_id,
  tenant_id: drive.tenant_id,
  links: drive.links,
});

export const useDriveEditor = ({ driveId }: UseDriveEditorProps) => {
  const router = useRouter();
  const [drive, setDrive] = useState<AgentDriveModel | null>(null);
  const [draft, setDraft] = useState<DriveDraftModel>(emptyDraft);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [signIn, setSignIn] = useState<AgentDriveSignInModel | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [signInError, setSignInError] = useState<string | null>(null);
  const [checkUrl, setCheckUrl] = useState("");
  const [checking, setChecking] = useState(false);
  const [checkResult, setCheckResult] = useState<AgentDriveCheckModel | null>(
    null,
  );
  const [checkError, setCheckError] = useState<string | null>(null);

  useEffect(() => {
    if (!driveId) return;
    const controller = new AbortController();
    driveGetApi(driveId, controller.signal)
      .then((loaded) => {
        setDrive(loaded);
        setDraft(toDraft(loaded));
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) setLoadError(errorText(err));
      });
    return () => controller.abort();
  }, [driveId]);

  // Đang chờ người dùng đăng nhập ở trang Microsoft / Google: hỏi server theo `interval`.
  useEffect(() => {
    if (!signIn || !driveId) return;
    let timer: number;
    let cancelled = false;
    const poll = async () => {
      try {
        const status = await driveSignInPollApi(driveId);
        if (cancelled) return;
        if (status.pending) {
          timer = window.setTimeout(poll, signIn.interval * 1000);
          return;
        }
        setDrive(status.drive);
        setSignIn(null);
      } catch (err) {
        if (cancelled) return;
        setSignInError(errorText(err));
        setSignIn(null);
      }
    };
    timer = window.setTimeout(poll, signIn.interval * 1000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [signIn, driveId]);

  const update = (changes: Partial<DriveDraftModel>) => {
    setDraft((prev) => ({ ...prev, ...changes }));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    setSaveError(null);
    const body = {
      ...draft,
      links: draft.links.filter((link) => link.url.trim()),
    };
    try {
      if (!driveId) {
        const created = await driveCreateApi(body);
        router.replace(`/drives/${created.id}`);
        return;
      }
      const saved = await driveUpdateApi(driveId, body);
      setDrive(saved);
      setDraft(toDraft(saved));
      setDirty(false);
    } catch (err) {
      setSaveError(errorText(err));
    } finally {
      setSaving(false);
    }
  };

  const startSignIn = async () => {
    if (!driveId) return;
    setSigningIn(true);
    setSignInError(null);
    // Google: mở tab ngay trong lúc còn là thao tác bấm — mở sau `await` sẽ bị chặn popup.
    const tab =
      drive?.provider === "google" ? window.open("", "_blank") : null;
    try {
      const started = await driveSignInApi(driveId);
      if (tab) {
        tab.opener = null;
        tab.location.href = started.verification_uri;
      }
      setSignIn(started);
    } catch (err) {
      tab?.close();
      setSignInError(errorText(err));
    } finally {
      setSigningIn(false);
    }
  };

  const check = async () => {
    if (!driveId) return;
    setChecking(true);
    setCheckError(null);
    setCheckResult(null);
    try {
      setCheckResult(await driveCheckApi(driveId, checkUrl.trim()));
    } catch (err) {
      setCheckError(errorText(err));
    } finally {
      setChecking(false);
    }
  };

  const remove = async () => {
    if (!drive) return;
    const ok = window.confirm(
      `Delete drive "${drive.name}"? It is removed from ${drive.n_agents} agent(s). Files in the account are not touched.`,
    );
    if (!ok) return;
    try {
      await driveDeleteApi(drive.id);
      router.push("/drives");
    } catch (err) {
      setSaveError(errorText(err));
    }
  };

  return {
    drive,
    draft,
    loading: Boolean(driveId) && !drive && !loadError,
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
  };
};
