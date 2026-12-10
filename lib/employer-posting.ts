import { convert } from "html-to-text";
import { ashbyCompensation, equityDisclosure } from "./compensation";
import type { Job } from "./jobs";
import type { PayRange } from "./job-view";

export type PostingEvidence = {
  description?: string;
  pay?: Job["pay"];
  equity?: Job["equity"];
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

  return {
    description: description || undefined,
    pay: ranges.length ? { ranges, source, observedAt } : undefined,
    equity: equity ?? equityDisclosure(description, source),
  };
}

export function sourceParts(job: Job) {
  const match = /^(greenhouse|lever|ashby):([a-z0-9_-]{1,120}):([a-z0-9_-]{1,120})$/.exec(job.sourceId ?? "");
  return match ? { provider: match[1], board: match[2], id: match[3] } : null;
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

export async function readEmployerPosting(job: Job, ashbyBoard?: Map<string, unknown>): Promise<PostingEvidence | undefined> {
  const parts = sourceParts(job);
  if (!parts) return;
  const { provider, board, id } = parts;
  let raw: unknown;
  if (provider === "ashby") {
    raw = (ashbyBoard ?? await readAshbyBoard(board)).get(id);
  } else if (provider === "greenhouse") {
    raw = await fetchPublished(`https://boards-api.greenhouse.io/v1/boards/${board}/jobs/${id}?pay_transparency=true`);
    if (String(record(raw).id) !== id) return;
  } else {
    const hostname = new URL(job.applyUrl).hostname;
    const apiHost = hostname === "jobs.eu.lever.co" ? "api.eu.lever.co" : "api.lever.co";
    raw = await fetchPublished(`https://${apiHost}/v0/postings/${board}/${id}`);
    if (record(raw).id !== id) return;
  }
  return raw ? projectEmployerPosting(provider, raw, job.applyUrl, new Date().toISOString()) : undefined;
}
