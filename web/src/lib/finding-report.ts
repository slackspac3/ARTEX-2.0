import { PRODUCT_NAME } from "@/config/brand";
import { t } from "@/i18n";
import type { Finding } from "@/lib/types";

export function evidenceCountLabel(count?: number): string {
  return typeof count === "number" && Number.isSafeInteger(count) && count >= 0
    ? t("Traffic Evidence: {count}", { count })
    : t("The number of linked records is unavailable.");
}

export function findingReportMarkdown(finding: Pick<Finding, "report" | "traffic_count" | "report_stale">): string {
  if (!finding.report?.trim()) return "";

  const count = finding.traffic_count;
  // This is a review aid, never an assertion of accuracy or human sign-off.
  // Retain the same qualification on the clipboard as on screen.
  const linked = typeof count === "number" && Number.isSafeInteger(count) && count > 0;
  const context = [PRODUCT_NAME, t("Evidence Review"), t("HTTP excerpts are part of the report text.")];
  if (count === 0) context.push(t("No Linked Traffic"));
  else if (linked) {
    context.push(t("See linked traffic for original captured messages."), evidenceCountLabel(count));
  } else {
    context.push(t("The number of linked records is unavailable."));
  }
  const explanation =
    linked && !finding.report_stale
      ? t(
          "A reviewer must check whether the records support the conclusion. The count alone cannot establish accuracy.",
        )
      : t("Treat this conclusion as unverified until a reviewer checks the source evidence.");

  if (finding.report_stale) {
    context.unshift(t("Traffic evidence has changed; the detailed report is pending an update."));
  }
  return `> ${context.join(" · ")}\n>\n> ${explanation}\n\n${finding.report}`;
}
