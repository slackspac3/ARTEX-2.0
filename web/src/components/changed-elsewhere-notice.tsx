"use client";

import { Button } from "@/components/ui/button";

export function ChangedElsewhereNotice({
  message,
  action,
  onAction,
  disabled,
}: {
  message: string;
  action: string;
  onAction: () => void;
  disabled: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-3 text-amber-800 text-sm dark:text-amber-300"
    >
      <span className="break-all">{message}</span>
      <Button type="button" variant="outline" size="sm" onClick={onAction} disabled={disabled}>
        {action}
      </Button>
    </div>
  );
}
