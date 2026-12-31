import { createElement } from "react";

import { renderToStaticMarkup } from "react-dom/server";

import { TodoStatus } from "@/components/todo-popover";

import assert from "node:assert/strict";
import test from "node:test";

test("each todo exposes a text status and a decorative icon", () => {
  for (const [status, label] of [
    ["completed", "Completed"],
    ["in_progress", "In Progress"],
    ["pending", "Pending"],
    ["unrecognised", "Unknown Status"],
  ]) {
    const html = renderToStaticMarkup(createElement(TodoStatus, { status }));
    assert.match(html, /<span[^>]+aria-hidden="true">[^<]+<\/span>/);
    assert.ok(html.includes(`<span class="sr-only">${label}: </span>`));
  }
});
