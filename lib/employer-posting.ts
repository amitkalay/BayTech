import { convert } from "html-to-text";
import { ashbyCompensation, equityDisclosure, preferEquityRange } from "./compensation";
import type { Job } from "./jobs";
import type { PayRange } from "./job-view";

export type PostingEvidence = {
  description?: string;
  pay?: Job["pay"];
  equity?: Job["equity"];
  via?: "api" | "posting-page";
  withdrawn?: { source: string; observedAt: string };
};

type JsonObject = Record<string, unknown>;

function record(value: unknown): JsonObject {
  return value && typeof value === "object" && !Array.isArray(value) ? value as JsonObject : {};
}

function text(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

const htmlOptions = {
  wordwrap: false as const,
  selectors: [
    { selector: "a", options: { ignoreHref: true } },
    { selector: "img", format: "skip" },
    { selector: "h1", options: { uppercase: false } },
    { selector: "h2", options: { uppercase: false } },
    { selector: "h3", options: { uppercase: false } },
    { selector: "h4", options: { uppercase: false } },
    { selector: "h5", options: { uppercase: false } },
    { selector: "h6", options: { uppercase: false } },
  ],
};

function htmlText(value: unknown) {
  const raw = text(value);
  const html = /^&lt;[a-z]/i.test(raw) ? convert(raw, htmlOptions) : raw;
  return html ? convert(html, htmlOptions) : "";
}

function payRange(min: unknown, max: unknown, currency: unknown, unit: PayRange["unit"], label?: string): PayRange | undefined {
  if (typeof min !== "number" || typeof max !== "number" ||
      !Number.isFinite(min) || !Number.isFinite(max) || min <= 0 || max < min ||
      typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) return;
  return { min, max, currency, unit, label };
}

function publishedPayStatement(description: string) {
  // Keep the employer's currency and cadence as written. Text disclosures are
  // displayed as quotes and do not enter the annual USD salary filter.
  const money = String.raw`(?:USD\s*|CAD\s*|US\$|CA\$|[$€£])\s*(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d{1,2})?(?:\s*[kK])?`;
  const payLine = new RegExp(
    String.raw`\b(?:(?:annual|hourly|base|starting|expected|estimated|target)\s+){0,4}(?:salary|pay|compensation)(?:\s+(?:range|band))?\s*(?:(?:for|in) [^:$€£\n]{1,65}?\s*)?(?::|is|of|ranges? from|will be)?\s*${money}\s*(?:–|—|-|to)\s*${money}(?:\s*(?:USD|CAD|annually|per year|per hour|/year|/hour))?`,
    "i",
  );
  return description.match(payLine)?.[0].trim();
}

export function projectEmployerPosting(provider: string, raw: unknown, source: string, observedAt: string): PostingEvidence {
  const posting = record(raw);
  let description = "";
  let ranges: PayRange[] = [];
  let equity: Job["equity"];
  if (provider === "greenhouse") {
    description = htmlText(posting.content);
    ranges = list(posting.pay_input_ranges).flatMap((item) => {
      const tier = record(item);
      const label = text(tier.title);
      const timing = label + " " + htmlText(tier.blurb);
      const unit = /\bhourly\b|\bper hour\b|\/hour\b/i.test(timing) ? "hour" :
        /\bannual(?:ly)?\b|\bper year\b|\/year\b/i.test(timing) ? "year" : "unspecified";
      if (typeof tier.min_cents !== "number" || typeof tier.max_cents !== "number") return [];
      const range = payRange(tier.min_cents / 100, tier.max_cents / 100, tier.currency_type, unit, label || undefined);
      return range ? [range] : [];
    });
  } else if (provider === "lever") {
    const sections = list(posting.lists).map((item) => {
      const section = record(item);
      return [text(section.text), htmlText(section.content)].filter(Boolean).join("\n");
    });
    description = [text(posting.descriptionPlain) || htmlText(posting.description), ...sections,
      text(posting.additionalPlain) || htmlText(posting.additional),
      text(posting.salaryDescriptionPlain) || htmlText(posting.salaryDescription)].filter(Boolean).join("\n\n");
    const salary = record(posting.salaryRange);
    const unit = salary.interval === "per-year-salary" ? "year" : salary.interval === "per-hour" ? "hour" : "unspecified";
    const range = payRange(salary.min, salary.max, salary.currency, unit);
    if (range) ranges = [range];
  } else if (provider === "ashby") {
    description = text(posting.descriptionPlain) || htmlText(posting.descriptionHtml);
    const compensation = ashbyCompensation(posting.compensation, source, observedAt);
    ranges = compensation.pay?.ranges ?? [];
    equity = compensation.equity;
  }

  const statement = ranges.length ? undefined : publishedPayStatement(description);
  return {
    description: description || undefined,
    pay: ranges.length || statement ? { ranges, statement, source, observedAt } : undefined,
    equity: preferEquityRange(equity, equityDisclosure(description, source)),
  };
}

export function sourceParts(job: Job) {
  const match = /^(greenhouse|lever|ashby):([a-z0-9_-]{1,120}):([a-z0-9_-]{1,120})$/.exec(job.sourceId ?? "");
  if (!match) return null;
  const [, provider, board, id] = match;
  try {
    const url = new URL(job.applyUrl);
    const name = url.pathname.split("/")[1];
    const isOfficial = provider === "ashby" ? url.hostname === "jobs.ashbyhq.com" :
      provider === "lever" && ["jobs.lever.co", "jobs.eu.lever.co"].includes(url.hostname);
    if (isOfficial && name?.toLowerCase() === board) return { provider, board: name, id };
  } catch {
    // Use the validated board identifier when no employer URL is available.
  }
  return { provider, board, id };
}

async function fetchPublished(url: string) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    redirect: "error",
    signal: AbortSignal.timeout(6_000),
    next: { revalidate: 1800 },
  });
  if (!response.ok) return;
  return response.json();
}

export async function readAshbyBoard(board: string) {
  const data = record(await fetchPublished(`https://api.ashbyhq.com/posting-api/job-board/${board}?includeCompensation=true`));
  const jobs = new Map<string, unknown>();
  for (const raw of list(data.jobs)) {
    const posting = record(raw);
    const id = text(posting.jobUrl).match(/\/([a-f0-9-]{36})\/?(?:[?#]|$)/i)?.[1];
    if (id) jobs.set(id.toLowerCase(), posting);
  }
  return jobs;
}

export function projectPostingMarkup(html: string, job: Job, source: string, observedAt: string): PostingEvidence | undefined {
  const blocks = html.matchAll(/<script\b[^>]*\btype=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script\s*>/gi);
  for (const block of blocks) {
    let decoded: unknown;
    try { decoded = JSON.parse(block[1]); } catch { continue; }
    const nodes = Array.isArray(decoded) ? decoded : [decoded, ...list(record(decoded)["@graph"])];
    for (const node of nodes) {
      const posting = record(node);
      const types = [posting["@type"], ...list(posting["@type"])];
      if (!types.includes("JobPosting") || htmlText(posting.title) !== job.title) continue;
      const expiration = Date.parse(text(posting.validThrough));
      if (Number.isFinite(expiration) && expiration < Date.parse(observedAt)) continue;
      const id = sourceParts(job)?.id;
      const publishedUrl = text(posting.url);
      if (publishedUrl && id) {
        try {
          if (!new URL(publishedUrl, source).pathname.toLowerCase().split("/").includes(id)) continue;
        } catch { continue; }
      }

      const salary = record(posting.baseSalary);
      const value = record(salary.value);
      const unit = value.unitText === "HOUR" ? "hour" : value.unitText === "YEAR" ? "year" : "unspecified";
      const range = payRange(value.minValue ?? value.value, value.maxValue ?? value.value, salary.currency, unit, "Base salary");
      const description = htmlText(posting.description);
      const statement = range ? undefined : publishedPayStatement(description);
      if (!description) continue;
      return {
        description,
        via: "posting-page",
        pay: range || statement ? { ranges: range ? [range] : [], statement, source, observedAt } : undefined,
        equity: equityDisclosure(description, source),
      };
    }
  }
}

async function readPostingPage(job: Job, parts: NonNullable<ReturnType<typeof sourceParts>>, observedAt: string): Promise<PostingEvidence | undefined> {
  const { provider, board, id } = parts;
  const applicationUrl = new URL(job.applyUrl);
  const expectedHost = provider === "ashby" ? "jobs.ashbyhq.com" :
    applicationUrl.hostname === "jobs.eu.lever.co" ? "jobs.eu.lever.co" : "jobs.lever.co";
  const source = provider === "greenhouse" ? `https://job-boards.greenhouse.io/${board}/jobs/${id}` :
    `https://${expectedHost}/${board}/${id}`;
  const response = await fetch(source, {
    headers: { Accept: "text/html" },
    redirect: "error",
    signal: AbortSignal.timeout(6_000),
    next: { revalidate: 1800 },
  });
  if (response.status === 404 || response.status === 410) return { withdrawn: { source, observedAt } };
  if (!response.ok || !response.headers.get("content-type")?.includes("text/html")) return;
  const html = await response.text();
  if (html.length > 2_000_000) return;
  return projectPostingMarkup(html, job, source, observedAt);
}

async function readPostingApi(job: Job, parts: NonNullable<ReturnType<typeof sourceParts>>, ashbyBoard?: Map<string, unknown>) {
  const { provider, board, id } = parts;
  if (provider === "ashby") return (ashbyBoard ?? await readAshbyBoard(board)).get(id);
  if (provider === "greenhouse") {
    const raw = await fetchPublished(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}?pay_transparency=true`);
    return String(record(raw).id) === id ? raw : undefined;
  }
  const apiHost = new URL(job.applyUrl).hostname === "jobs.eu.lever.co" ? "api.eu.lever.co" : "api.lever.co";
  const raw = await fetchPublished(`https://${apiHost}/v0/postings/${board}/${id}`);
  return record(raw).id === id ? raw : undefined;
}

export async function readEmployerPosting(job: Job, ashbyBoard?: Map<string, unknown>): Promise<PostingEvidence | undefined> {
  const parts = sourceParts(job);
  if (!parts) return;
  const observedAt = new Date().toISOString();
  const raw = await readPostingApi(job, parts, ashbyBoard).catch(() => undefined);
  const primary = raw ? { ...projectEmployerPosting(parts.provider, raw, job.applyUrl, observedAt), via: "api" as const } : undefined;
  if (primary?.description && primary.pay) return primary;
  const fallback = await readPostingPage(job, parts, observedAt).catch(() => undefined);
  if (!fallback || (primary && fallback.withdrawn)) return primary;
  return { ...fallback, description: primary?.description ?? fallback.description, via: primary?.description ? "api" : fallback.via, pay: primary?.pay ?? fallback.pay, equity: preferEquityRange(primary?.equity, fallback.equity) };
}
