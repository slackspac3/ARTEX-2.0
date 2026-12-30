"use client";

import { useId, useState } from "react";

import { BookOpenCheck, Search } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { Markdown } from "@/components/markdown";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Topic = { title: string; body: string };

function CommandBlock({ text }: { text: string }) {
  const label = useId();
  const [language, ...lines] = text.trim().split("\n");
  const commands = lines.slice(0, -1).join("\n");
  return (
    <figure aria-labelledby={label} className="min-w-0 overflow-hidden rounded-lg border">
      <div className="flex items-center justify-between gap-2 border-b bg-muted/50 px-3 py-1.5">
        <span id={label} className="font-medium text-sm">
          {language === "```powershell" ? "PowerShell" : "POSIX Shell"}
        </span>
        <CopyButton text={commands} label="Copy Commands" size="sm" />
      </div>
      <pre className="whitespace-pre-wrap break-all bg-muted/20 p-4 font-mono text-[13px] leading-6" dir="ltr">
        <code>{commands}</code>
      </pre>
    </figure>
  );
}

export function MaintenanceGuide({ introduction, sections }: { introduction: string; sections: Topic[] }) {
  const [query, setQuery] = useState("");
  const [selection, setSelection] = useState(sections[0]?.title);
  const needle = query.trim().toLowerCase();
  const matches = sections.filter(({ title, body }) => `${title}\n${body}`.toLowerCase().includes(needle));
  const active = matches.find((topic) => topic.title === selection) ?? matches[0];
  return (
    <article lang="en" dir="ltr" className="mx-auto max-w-6xl space-y-6 pb-10 text-start">
      <header className="space-y-3 border-b pb-5">
        <h1 className="flex items-center gap-3 font-semibold text-2xl tracking-tight">
          <BookOpenCheck aria-hidden="true" className="size-6 shrink-0 text-primary" />
          Package Maintenance
        </h1>
        <p className="max-w-3xl text-muted-foreground text-sm leading-6">{introduction}</p>
      </header>
      <div className="grid min-w-0 items-start gap-6 lg:grid-cols-[16rem_minmax(0,1fr)] lg:gap-10">
        <nav aria-label="Maintenance Topics" className="min-w-0 space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute start-3 top-2.5 size-4 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              className="ps-9"
              type="search"
              aria-label="Search Maintenance Topics"
              placeholder="Search Guides and Commands"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="flex max-h-52 flex-col overflow-y-auto lg:max-h-none">
            {matches.map(({ title }) => (
              <button
                key={title}
                type="button"
                aria-current={active?.title === title ? "true" : undefined}
                className={cn(
                  "border-s-2 px-3 py-2.5 text-start text-sm leading-5 focus-visible:outline-2 focus-visible:-outline-offset-2",
                  active?.title === title
                    ? "border-primary bg-primary/10 font-semibold text-foreground"
                    : "border-border text-muted-foreground hover:bg-muted hover:text-foreground",
                )}
                onClick={() => setSelection(title)}
              >
                {title}
              </button>
            ))}
          </div>
          <div role="status" className="text-muted-foreground text-sm">
            {needle && (matches.length ? `${matches.length} of ${sections.length} topics` : null)}
          </div>
        </nav>
        {active ? (
          <section
            key={active.title}
            aria-labelledby="topic-heading"
            className="min-w-0 space-y-5 [&_p]:leading-6 [&_td]:text-sm [&_th]:text-sm"
          >
            <h2 id="topic-heading" className="font-semibold text-xl tracking-tight">
              {active.title}
            </h2>
            {active.body
              .split(/^(```(?:sh|powershell)\n[\s\S]*?^```$)/m)
              .filter((part) => part.trim())
              .map((part) =>
                part.startsWith("```") ? (
                  <CommandBlock key={part} text={part} />
                ) : (
                  <Markdown key={part} text={part} semanticHeadings />
                ),
              )}
          </section>
        ) : (
          <div className="space-y-4">
            <h2 className="font-semibold text-lg">No Matching Topics</h2>
            <Button type="button" variant="outline" onClick={() => setQuery("")}>
              Clear Search
            </Button>
          </div>
        )}
      </div>
    </article>
  );
}
