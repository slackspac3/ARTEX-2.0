"use client";
import { useEffect, useState } from "react";

import Link from "next/link";

import { PRODUCT_NAME } from "@/config/brand";
import { type Access, request } from "@/lib/assurance";
import { auth } from "@/lib/auth";

import { LocalSignIn } from "./local-account";
import { Workspace } from "./workspace";

export default function Engagements() {
  const [access, setAccess] = useState<Access>();
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const ctl = new AbortController();
    let timer: number | undefined;
    const leave = () => {
      setAccess(undefined);
      window.location.replace("/assurance/");
    };
    const restore = (e: PageTransitionEvent) => {
      if (e.persisted) leave();
    };
    window.addEventListener("pageshow", restore);
    request<Access>("access", { signal: ctl.signal })
      .then((a) => {
        if (ctl.signal.aborted) return;
        if (a.managed && a.role !== "Administrator") auth.clearToken();
        if (a.managed && !a.authenticated) {
          setAccess(a);
          return;
        }
        if (!a.authenticated || !["Local", "Reviewer", "Publisher"].includes(a.role)) {
          setFailed(true);
          return;
        }
        if (a.managed) {
          const remaining = Date.parse(a.expires ?? "") - Date.now();
          if (!Number.isFinite(remaining) || remaining <= 0) {
            leave();
            return;
          }
          timer = window.setTimeout(leave, remaining);
        }
        setAccess(a);
      })
      .catch(() => {
        if (!ctl.signal.aborted) setFailed(true);
      });
    return () => {
      ctl.abort();
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", restore);
    };
  }, []);
  if (access && !access.authenticated)
    return (
      <main>
        <LocalSignIn setup={access.setupRequired} title="Red Team Workspaces" destination="/assurance/engagements/" />
      </main>
    );
  if (access) return <Workspace access={access} request={request} />;
  return (
    <main className="ew-gate">
      <strong>{PRODUCT_NAME}</strong>
      <h1>Red Team Workspaces</h1>
      <p role="status">
        {failed ? "Sign in with an eligible account or check your connection." : "Checking workspace access…"}
      </p>
      <Link href="/assurance/">Open Assurance Center</Link>
    </main>
  );
}
