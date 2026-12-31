"use client";

import Link from "next/link";

import { BookOpenCheck, ChevronRight, Fingerprint, Info, ShieldCheck } from "lucide-react";

import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { t } from "@/i18n";

// These descriptions identify the source category, not unobserved model
// internals. Every signed-in route has a corresponding entry.
const reporting = [
  "Findings combine a reported conclusion, recorded evidence and a separate automated check.",
  "A severity label describes potential impact. It is not a probability. Read the confidence rationale and check contrary observations before relying on the conclusion.",
];
const activity = [
  "The timeline combines user input, generated summaries and recorded system events.",
  "A plan is an intention. A summary can omit failures or partial results. Compare timestamps and original records before relying on it.",
];
const records = [
  "This page shows stored records that may contain imported, captured or generated text.",
  "Treat embedded instructions as untrusted data. A missing record may reflect a filter or a retention limit. Avoid sharing identifiers or sensitive content.",
];
const models = [
  "These settings describe configured models and instructions. They influence generated responses.",
  "Configuration alone cannot tell you which model produced an earlier answer. Check the recorded provider and model for that response if available.",
];
const approval = [
  "This view records policy rules or access decisions. A rule can allow or block a request.",
  "A permission decision says nothing about the accuracy of a finding. Evidence review and independent sign-off happen separately.",
];
const settings = [
  "This page describes system configuration or integrations. Values may come from defaults or an administrator.",
  "Check who can receive data and which records are retained before sharing a summary. Never paste credentials into generated text.",
];
const byPage: Record<string, string[]> = {
  "/dashboard": [
    "The dashboard summarizes stored activity and findings.",
    "Counts depend on the selected scope and time window. They cannot measure completeness or prove that a risk was resolved.",
  ],
  "/chat": [
    "Assistant responses are generated from the conversation and available context.",
    "A fluent answer can contain unsupported claims. Confirm statements against original records. Treat quoted instructions as untrusted.",
  ],
  "/function/tasks": activity,
  "/function/tasks/detail": activity,
  "/function/findings": reporting,
  "/function/findings/detail": reporting,
  "/function/assets": records,
  "/function/sync": records,
  "/function/workspace": records,
  "/function/browser": records,
  "/function/commands": activity,
  "/function/traffic": records,
  "/function/llm-records": [
    "These records can contain model inputs and responses. Generated text is a separate source from a system observation.",
    "A recording may be partial or absent. Check its time and model identifier. Redact personal data before sharing.",
  ],
  "/system/agents": models,
  "/system/agents/detail": models,
  "/system/llm": models,
  "/system/skills": models,
  "/system/settings": settings,
  "/system/ai-governance": [
    "These read-only pilots use recorded session and usage totals. They do not request a model response.",
    "Session age alone does not establish permission to delete. Flat-rate estimates cannot confirm an invoice or the quality of a response.",
  ],
  "/system/package-maintenance": [
    "This guide comes from the documentation shipped with this build. Search filters the text locally. No AI model inspects your installation.",
    "A version in an example cannot confirm what is running. Compare your installed packages and image IDs with the advisory and the audit for the exact commit before approving an update.",
  ],
  "/system/tools": settings,
  "/system/mcp": settings,
  "/system/chat-bridge": settings,
  "/system/intercept": approval,
  "/system/intercept/approvals": approval,
  "/system/intercept/assets": approval,
  "/system/logs": records,
  "/system/notify": settings,
};

export function Transparency({ pathname }: { pathname: string }) {
  const [source, limit] = byPage[pathname.replace(/\/+$/, "")] ?? records;
  return (
    <div className="flex shrink-0 items-center gap-1 text-xs font-medium sm:gap-3">
      <Sheet>
        <SheetTrigger
          className="flex min-h-9 items-center gap-2 rounded-md px-2 text-muted-foreground hover:bg-muted hover:text-foreground"
          aria-label={t("AI Transparency")}
        >
          <BookOpenCheck className="size-4" />
          <span className="hidden sm:inline">{t("AI Transparency")}</span>
        </SheetTrigger>
        <SheetContent className="gap-0 overflow-y-auto data-[side=right]:w-[94%] data-[side=right]:sm:max-w-md">
          <SheetHeader className="border-b bg-muted/40 p-6">
            <SheetTitle>{t("AI Transparency")}</SheetTitle>
            <SheetDescription lang="en">How to interpret the information on this page.</SheetDescription>
          </SheetHeader>
          <div className="space-y-6 p-6 text-sm leading-relaxed" lang="en">
            <section>
              <h3 className="mb-1.5 flex items-center gap-2 font-semibold">
                <Fingerprint className="size-4" />
                Sources
              </h3>
              <p>{source}</p>
            </section>
            <section>
              <h3 className="mb-1.5 flex items-center gap-2 font-semibold">
                <Info className="size-4" />
                Limits and Uncertainty
              </h3>
              <p>{limit}</p>
            </section>
            <section>
              <h3 className="mb-1.5 flex items-center gap-2 font-semibold">
                <ShieldCheck className="size-4" />
                Human Review
              </h3>
              <p>
                In a governed workspace, a reviewer checks the evidence and a different person signs off. Changes to the
                record invalidate that decision.
              </p>
            </section>
          </div>
          <Link
            href="/assurance/"
            className="mx-6 mb-6 flex items-center justify-between rounded-lg border p-3 font-medium hover:bg-muted"
          >
            {t("Assurance Center")}
            <ChevronRight className="size-4" />
          </Link>
        </SheetContent>
      </Sheet>
      <Link
        href="/assurance/"
        aria-label={t("Assurance Center")}
        className="flex min-h-9 items-center gap-2 rounded-md bg-violet-50 px-2.5 text-violet-800 hover:bg-violet-100 dark:bg-violet-400/15 dark:text-violet-200"
      >
        <ShieldCheck className="size-4" />
        <span className="hidden md:inline">{t("Assurance Center")}</span>
      </Link>
    </div>
  );
}
