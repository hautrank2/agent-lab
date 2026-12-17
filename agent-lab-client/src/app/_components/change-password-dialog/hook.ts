import { useState } from "react";
import type { FormEvent } from "react";

import { authChangePasswordApi } from "~/lib/agent-api";

import type {
  ChangePasswordFormModel,
  UseChangePasswordDialogProps,
} from "./type";

const emptyForm: ChangePasswordFormModel = {
  current_password: "",
  new_password: "",
  confirm_password: "",
};

/** Khớp kiểm tra của server (service/auth.py: validate_new_password). */
const passwordProblem = (form: ChangePasswordFormModel): string | null => {
  const next = form.new_password;
  if (
    next.length < 8 ||
    !/[A-Z]/.test(next) ||
    !/[a-z]/.test(next) ||
    !/\d/.test(next)
  ) {
    return "New password must be at least 8 characters and include an uppercase letter, a lowercase letter and a digit.";
  }
  if (next === form.current_password) {
    return "New password must differ from the current password.";
  }
  if (next !== form.confirm_password) {
    return "The new passwords do not match.";
  }
  return null;
};

export const useChangePasswordDialog = ({
  onOpenChange,
}: UseChangePasswordDialogProps) => {
  const [form, setForm] = useState<ChangePasswordFormModel>(emptyForm);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);

  return {
    form,
    setField: (field: keyof ChangePasswordFormModel, value: string) => {
      setForm((prev) => ({ ...prev, [field]: value }));
    },
    error,
    pending,
    done,
    changeOpen: (open: boolean) => {
      if (pending) return;
      if (!open) {
        setForm(emptyForm);
        setError(null);
        setDone(false);
      }
      onOpenChange(open);
    },
    submit: async (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const problem = passwordProblem(form);
      if (problem) {
        setError(problem);
        return;
      }
      setPending(true);
      setError(null);
      try {
        await authChangePasswordApi({
          current_password: form.current_password,
          new_password: form.new_password,
        });
        setForm(emptyForm);
        setDone(true);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Could not change the password",
        );
      } finally {
        setPending(false);
      }
    },
  };
};
