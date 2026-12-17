"use client";

import { Button } from "~/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "~/components/ui/dialog";
import { Input } from "~/components/ui/input";
import { Spinner } from "~/components/ui/spinner";

import { useChangePasswordDialog } from "./hook";
import type { ChangePasswordDialogProps, ChangePasswordFormModel } from "./type";

const fields: {
  name: keyof ChangePasswordFormModel;
  label: string;
  autoComplete: string;
}[] = [
  {
    name: "current_password",
    label: "Current password",
    autoComplete: "current-password",
  },
  { name: "new_password", label: "New password", autoComplete: "new-password" },
  {
    name: "confirm_password",
    label: "Confirm new password",
    autoComplete: "new-password",
  },
];

export const ChangePasswordDialog = (props: ChangePasswordDialogProps) => {
  const { open } = props;
  const { form, setField, error, pending, done, changeOpen, submit } =
    useChangePasswordDialog(props);

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogContent className="studio-change-password">
        {done ? (
          <div className="grid gap-4">
            <DialogHeader>
              <DialogTitle>Password changed</DialogTitle>
              <DialogDescription>
                Your password was updated. Other devices signed in to this
                account were signed out.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" onClick={() => changeOpen(false)}>
                Done
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <form
            className="grid gap-4"
            aria-busy={pending}
            onSubmit={(event) => {
              void submit(event);
            }}
          >
            <DialogHeader>
              <DialogTitle>Change password</DialogTitle>
              <DialogDescription>
                At least 8 characters, with an uppercase letter, a lowercase
                letter and a digit.
              </DialogDescription>
            </DialogHeader>

            {fields.map((field) => (
              <label
                key={field.name}
                className="grid gap-2 text-sm font-medium"
              >
                {field.label}
                <Input
                  type="password"
                  name={field.name}
                  autoComplete={field.autoComplete}
                  required
                  value={form[field.name]}
                  disabled={pending}
                  onChange={(event) => setField(field.name, event.target.value)}
                />
              </label>
            ))}

            {error && (
              <p role="alert" className="text-sm text-destructive">
                {error}
              </p>
            )}

            <DialogFooter>
              <Button
                type="button"
                variant="ghost"
                disabled={pending}
                onClick={() => changeOpen(false)}
              >
                Cancel
              </Button>
              <Button type="submit" disabled={pending}>
                {pending && <Spinner />}
                Change password
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
};
