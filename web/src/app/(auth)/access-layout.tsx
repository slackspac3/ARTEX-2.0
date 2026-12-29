"use client";

import type { ReactNode } from "react";

import { LockKeyhole, TriangleAlert } from "lucide-react";

import { t } from "@/i18n";

// The lines follow the two loops of the ARTEX mark. Static SVG keeps this
// screen independent of third-party assets, canvas, and animation settings.
const strands = Array.from({ length: 72 }, (_, i) => {
  const k = i / 71;
  const x = 320 + 100 * k;
  const y = 115 + 270 * k;
  const waist = 118 - 112 * k;
  return {
    d: `M0 0 C${waist} ${-y * 0.74} ${x} ${-y} ${x} ${-80 + k * 160} S${180 - k * 10} ${y * 0.86} 0 0 C${-waist} ${-y * 0.74} ${-x} ${-y} ${-x} ${-80 + k * 160} S${-180 + k * 10} ${y * 0.86} 0 0`,
    opacity: 0.35 + 0.55 * k,
  };
});

function Wordmark() {
  return (
    <div className="flex items-center gap-2.5">
      <div className="relative h-6 w-12 overflow-hidden" aria-hidden="true">
        <img
          src="/logo.png"
          width={72}
          height={72}
          className="absolute -top-[18px] -start-[14px] max-w-none brightness-0 invert"
          alt=""
        />
      </div>
      <span className="font-semibold text-xl tracking-[0.16em]">ARTEX</span>
    </div>
  );
}

export function AccessLayout({ children }: { readonly children: ReactNode }) {
  const secure = window.location.protocol === "https:";
  return (
    <main className="grid min-h-dvh grid-rows-[auto_1fr] bg-background lg:grid-rows-1 lg:grid-cols-[46%_1fr]">
      <div
        className="relative isolate flex flex-col justify-between overflow-hidden bg-[#171136] p-6 text-white lg:p-[clamp(2rem,4.5vw,5rem)]"
        style={{
          backgroundImage:
            "radial-gradient(ellipse at 85% 42%,#462179,transparent 60%),radial-gradient(ellipse at 5% 75%,#222a71,transparent 60%)",
        }}
      >
        <Wordmark />
        <svg
          viewBox="-470 -446 1010 1010"
          className="pointer-events-none absolute start-0 top-1/2 -z-10 hidden h-[78%] w-full -translate-y-1/2 lg:block"
          aria-hidden="true"
        >
          <defs>
            <linearGradient id="ribbon" x1="0%" x2="100%" y1="100%" y2="0%">
              <stop stopColor="#709dff" />
              <stop offset=".34" stopColor="#a0c4ff" />
              <stop offset=".56" stopColor="#9771ff" />
              <stop offset="1" stopColor="#f7adff" />
            </linearGradient>
          </defs>
          <g transform="rotate(-24)" fill="none" stroke="url(#ribbon)" strokeWidth="1.45">
            {strands.map(({ d, opacity }) => (
              <path key={d} d={d} opacity={opacity} />
            ))}
          </g>
        </svg>
        <p className="hidden max-w-[35ch] text-[1.05rem] text-violet-100 leading-relaxed lg:block">
          {t("Only test systems you have permission to assess.")}
        </p>
      </div>
      <div className="flex items-center justify-center px-6 py-9 sm:px-10 lg:py-16">
        <div className="w-full max-w-[26rem] space-y-6 [&_input]:h-11 [&_input]:text-base [&_input]:sm:text-sm [&_input]:px-3.5 [&_label]:text-sm [&_button[type=submit]]:min-h-11 [&_button[type=submit]]:whitespace-normal [&_button[type=submit]]:bg-[#6234cd] [&_button[type=submit]]:text-white [&_button[type=submit]:hover]:bg-[#5126b7]">
          <div className="flex items-center gap-2 text-muted-foreground text-sm">
            {secure ? (
              <LockKeyhole className="size-4 shrink-0" aria-hidden="true" />
            ) : (
              <TriangleAlert className="size-4 shrink-0 text-amber-700 dark:text-amber-400" aria-hidden="true" />
            )}
            <bdi className="break-all">{window.location.origin}</bdi>
          </div>
          {!secure && (
            <p className="border-amber-500 border-s-2 ps-3 text-amber-900 text-sm dark:text-amber-200">
              {t("This connection uses HTTP. Use HTTPS before entering credentials over a network.")}
            </p>
          )}
          {children}
        </div>
      </div>
    </main>
  );
}
