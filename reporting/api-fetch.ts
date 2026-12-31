// The reporting test fixture has no panel token or panel router.
export function apiFetch(path: string, init?: RequestInit) {
  return fetch(`/api${path}`, { ...init, cache: "no-store", credentials: "same-origin", redirect: "error" });
}
