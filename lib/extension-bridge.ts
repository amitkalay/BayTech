"use client";

import type { FilledField } from "./application-plan";

// Talks to the BayTech Chrome extension (see /extension), whose content script on this page relays messages.
export type FillRequest = { url: string; fields: FilledField[]; resume: { name: string; type: string; base64: string } };
export type FillReply = { ok: true } | { ok: false; reason: string };
export type SubmitReply = { outcome: "submitted" | "not_sent" | "unconfirmed"; reason?: string };

function ask<T>(type: string, payload: unknown, timeoutMs: number): Promise<T | null> {
  return new Promise((resolve) => {
    const requestId = crypto.randomUUID();
    const finish = (value: T | null) => {
      window.removeEventListener("message", listen);
      clearTimeout(timer);
      resolve(value);
    };
    const listen = (event: MessageEvent) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const data = event.data as { source?: string; requestId?: string; reply?: T } | null;
      if (data?.source === "baytech-extension" && data.requestId === requestId) finish(data.reply ?? null);
    };
    const timer = setTimeout(() => finish(null), timeoutMs);
    window.addEventListener("message", listen);
    window.postMessage({ source: "baytech-page", requestId, type, payload }, window.location.origin);
  });
}

export async function extensionInstalled() {
  return Boolean(await ask<{ version: string }>("ping", null, 800));
}

/** Opens the employer's form in a new tab and fills it. Nothing is sent. */
export async function fillApplication(request: FillRequest): Promise<FillReply> {
  return await ask<FillReply>("fill", request, 90_000) ?? { ok: false, reason: "The form took too long to fill." };
}

/** Presses submit on the filled form and waits for the employer's confirmation. */
export async function submitApplication(): Promise<SubmitReply> {
  return await ask<SubmitReply>("submit", null, 240_000) ?? { outcome: "unconfirmed" };
}
