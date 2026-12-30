"use client";

import * as React from "react";

import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { t } from "@/i18n";
import { api } from "@/lib/api";
import { ApiError } from "@/lib/api-fetch";
import { auth, clearSession } from "@/lib/auth";
import { validPanelPassword } from "@/lib/panel-password";

export function ChangePasswordDialog({
  open,
  onOpenChange,
}: {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
}) {
  const [oldPassword, setOldPassword] = React.useState("");
  const [newPassword, setNewPassword] = React.useState("");
  const [confirmPassword, setConfirmPassword] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  // reset fields whenever the dialog closes
  React.useEffect(() => {
    if (!open) {
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
    }
  }, [open]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    if (!oldPassword || !newPassword) {
      toast.error(t("Fill in the current password and the new password"));
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error(t("The two new passwords do not match"));
      return;
    }
    if (!validPanelPassword(newPassword)) {
      toast.error(
        t(
          "Use at least 15 characters and at most 72 UTF-8 bytes. Control characters and all-whitespace passwords are invalid.",
        ),
      );
      return;
    }
    if (newPassword === oldPassword) {
      toast.error(t("Choose a password different from your current one."));
      return;
    }
    const token = auth.getToken();
    setSaving(true);
    api
      .changePassword(oldPassword, newPassword)
      .then(() => {
        toast.success(t("Password changed"));
        onOpenChange(false);
        if (auth.getToken() === token) clearSession();
      })
      .catch((err) => {
        const status = err instanceof ApiError ? err.status : 0;
        if (status === 403) toast.error(t("Check your current password."));
        else if (status === 429) toast.error(t("Too many attempts. Try again later."));
        else toast.error(t("Password change failed. Try again."));
      })
      .finally(() => setSaving(false));
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form method="post" onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{t("Change Password")}</DialogTitle>
            <DialogDescription>
              {t(
                "Use at least 15 characters and at most 72 UTF-8 bytes. Control characters and all-whitespace passwords are invalid.",
              )}{" "}
              {t("Changing the password signs everyone out, including you.")}
            </DialogDescription>
          </DialogHeader>
          <div className="flex flex-col gap-3 py-4">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cp-old">{t("Current Password")}</Label>
              <Input
                id="cp-old"
                required
                type="password"
                autoComplete="current-password"
                value={oldPassword}
                disabled={saving}
                onChange={(e) => setOldPassword(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cp-new">{t("New Password")}</Label>
              <Input
                id="cp-new"
                required
                type="password"
                autoComplete="new-password"
                value={newPassword}
                disabled={saving}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="cp-confirm">{t("Confirm New Password")}</Label>
              <Input
                id="cp-confirm"
                required
                type="password"
                autoComplete="new-password"
                value={confirmPassword}
                disabled={saving}
                onChange={(e) => setConfirmPassword(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              {t("Cancel")}
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? t("Changing…") : t("Change Password")}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
